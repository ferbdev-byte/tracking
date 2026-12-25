'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Chip, type ChipTone } from '../calm/Chip';
import '../calm/hr/calm-hr.css';
import { liveStateOf, LOST_MS } from '../../lib/liveMotion';
import { gpsNow, shownState, type DayMetrics, type DayState, type DayStop } from '../../lib/liveMetrics';

/**
 * B239 figures beside the team map: the whole team (who is moving, standing, lost; distance today; a sortable table)
 * and one person's day (distance, time split, stops, speeds, how fresh the data is).
 * Everything is worked out from raw GPS points by lib/liveMetrics, with the same standing rule as the live dot.
 */
export type TeamPerson = {
  id: string; name: string; place?: string | null; day: DayMetrics;
  /** This person's "now" on their own phone's clock (gpsNow). Without it the panel's `now` is used. */
  now?: number;
  /** What this person's dot on the map says right now. With it the panel never works the state out a second time. */
  state?: DayState | null;
};

const STATE: Record<DayState, { label: string; tone: ChipTone; color: string }> = {
  moving: { label: 'Đang đi', tone: 'ok', color: 'var(--calm-success-text)' },
  standing: { label: 'Dừng', tone: 'warn', color: 'var(--calm-warning-text)' },
  lost: { label: 'Mất tín hiệu', tone: 'mute', color: 'var(--calm-ink-subtle)' },
};
const STATES: DayState[] = ['moving', 'standing', 'lost'];

const km = (value: number) => value.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const clock = (ms: number, seconds = false) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) });
function duration(ms: number): string {
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return 'dưới 1 phút';
  return minutes < 60 ? `${minutes} phút` : `${Math.floor(minutes / 60)} giờ ${minutes % 60} phút`;
}

type SortKey = 'km' | 'movingMs' | 'stops';
const SORTS: { key: SortKey; label: string }[] = [
  { key: 'km', label: 'Km' },
  { key: 'movingMs', label: 'Thời gian đi' },
  { key: 'stops', label: 'Lần dừng' },
];
const sortValue = (day: DayMetrics, key: SortKey) => (key === 'stops' ? day.stops.length : day[key]);
const CELL: React.CSSProperties = { padding: '10px 8px' };

export interface TeamMetricsPanelProps {
  people: TeamPerson[];
  /** The moment the figures are for, on the same clock as the GPS points. */
  now: number;
  lostMs?: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** A place name already known for a stop. Without it the stop shows its coordinates. */
  placeOf?: (personId: string, stop: DayStop) => string | undefined;
}

export function TeamMetricsPanel({ people, now, lostMs = LOST_MS, selectedId, onSelect, placeOf }: TeamMetricsPanelProps) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'km', desc: true });
  const selected = people.find((person) => person.id === selectedId);
  const rows = useMemo(
    () => [...people].sort((a, b) => (sortValue(a.day, sort.key) - sortValue(b.day, sort.key)) * (sort.desc ? -1 : 1) || a.name.localeCompare(b.name, 'vi')),
    [people, sort],
  );
  const count = (state: DayState) => people.filter((person) => shownState(person, now, lostMs) === state).length;

  if (selected) {
    return <PersonDayCard person={selected} now={now} lostMs={lostMs} placeOf={placeOf ? (stop) => placeOf(selected.id, stop) : undefined} onBack={() => onSelect(null)} />;
  }

  return (
    <section className="hr-stack" aria-label="Chỉ số cả đội hôm nay">
      <h2 className="hr-h2">Cả đội hôm nay</h2>
      <div className="hr-tiles">
        {STATES.map((state) => (
          <div key={state} className="hr-tile" style={{ cursor: 'default' }}>
            <span className="hr-tile-label">{STATE[state].label}</span>
            <span className="hr-mono hr-tile-value" style={{ color: STATE[state].color }}>{count(state)}</span>
            <span className="hr-tile-unit">người</span>
          </div>
        ))}
        <div className="hr-tile" style={{ cursor: 'default' }}>
          <span className="hr-tile-label">Tổng quãng đường</span>
          <span className="hr-mono hr-tile-value">{km(people.reduce((sum, person) => sum + person.day.km, 0))}</span>
          <span className="hr-tile-unit">km</span>
        </div>
      </div>

      <div className="hr-card hr-table-wrap">
        <table className="hr-table">
          <caption className="hr-sr-only">Từng người hôm nay. Bấm tên cột để sắp xếp, bấm tên người để xem chi tiết.</caption>
          <thead>
            <tr>
              <th scope="col" style={CELL}>Nhân viên</th>
              {SORTS.map(({ key, label }) => {
                const active = sort.key === key;
                return (
                  <th key={key} scope="col" className="hr-num" style={CELL} aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
                    <button type="button" className="hr-rowbtn" onClick={() => setSort({ key, desc: active ? !sort.desc : true })}>
                      {label} <span aria-hidden="true">{active ? (sort.desc ? '↓' : '↑') : '↕'}</span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((person) => {
              const state = shownState(person, now, lostMs);
              return (
                <tr key={person.id}>
                  <td style={CELL}>
                    <button type="button" className="hr-rowbtn" onClick={() => onSelect(person.id)}>
                      <span className="hr-rowbtn-title">{person.name}</span>
                      <span className="hr-note">{person.place ? `${person.place} · ` : ''}</span>
                      {state && <Chip tone={STATE[state].tone}>{STATE[state].label}</Chip>}
                    </button>
                  </td>
                  <td className="hr-num hr-mono" style={CELL}>{km(person.day.km)}</td>
                  <td className="hr-num hr-mono hr-nowrap" style={CELL}>{duration(person.day.movingMs)}</td>
                  <td className="hr-num hr-mono" style={CELL}>{person.day.stops.length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="hr-note">Quãng đường không tính lúc đứng yên. Lần dừng là đứng yên từ 3 phút trở lên.</p>
    </section>
  );
}

export function PersonDayCard({ person, now, lostMs = LOST_MS, placeOf, onBack, live = true }: {
  person: TeamPerson;
  now: number;
  lostMs?: number;
  placeOf?: (stop: DayStop) => string | undefined;
  onBack?: () => void;
  /** false for a past day: there is no "right now" state and no data delay to show. */
  live?: boolean;
}) {
  const { day } = person;
  const state = shownState(person, now, lostMs);
  const total = day.movingMs + day.standingMs + day.lostMs;
  const split: [DayState, number][] = [['moving', day.movingMs], ['standing', day.standingMs], ['lost', day.lostMs]];
  // Time since the newest point, not a measured delay: the way from the phone to this screen is not in it.
  const ago = day.lastT === null ? null : Math.max(0, (person.now ?? now) - day.lastT);

  return (
    <section className="hr-stack" aria-label={`Chỉ số hôm nay của ${person.name}`}>
      {onBack && (
        <div>
          <button type="button" className="calm-btn calm-btn--sm" onClick={onBack}>← Cả đội</button>
        </div>
      )}
      <div className="hr-row hr-row--between">
        <div>
          <h2 className="hr-h2">{person.name}</h2>
          {person.place && <p className="hr-note">{person.place}</p>}
        </div>
        {live && state && <Chip tone={STATE[state].tone}>{STATE[state].label}</Chip>}
      </div>
      {live && (
        <p className="hr-note">
          {day.lastT === null || ago === null ? 'Chưa có vị trí hôm nay.' : `Cập nhật lúc ${clock(day.lastT, true)}, ${ago < 60000 ? `${Math.round(ago / 1000)} giây` : duration(ago)} trước.`}
        </p>
      )}

      <div className="hr-tiles">
        <div className="hr-tile" style={{ cursor: 'default' }}>
          <span className="hr-tile-label">Quãng đường</span>
          <span className="hr-mono hr-tile-value">{km(day.km)}</span><span className="hr-tile-unit">km</span>
        </div>
        <div className="hr-tile" style={{ cursor: 'default' }}>
          <span className="hr-tile-label">Tốc độ trung bình khi đi</span>
          <span className="hr-mono hr-tile-value">{Math.round(day.avgMovingKmh)}</span><span className="hr-tile-unit">km/h</span>
        </div>
        <div className="hr-tile" style={{ cursor: 'default' }}>
          <span className="hr-tile-label">Tốc độ cao nhất</span>
          <span className="hr-mono hr-tile-value">{day.maxKmh}</span><span className="hr-tile-unit">km/h</span>
        </div>
        <div className="hr-tile" style={{ cursor: 'default' }}>
          <span className="hr-tile-label">Lần dừng trên 3 phút</span>
          <span className="hr-mono hr-tile-value">{day.stops.length}</span><span className="hr-tile-unit">lần</span>
        </div>
      </div>

      <div className="hr-card hr-card--pad">
        <h3 className="hr-h3">Thời gian trong ngày</h3>
        {total > 0 && day.firstT !== null && day.lastT !== null ? (
          <>
            <div
              role="img"
              aria-label={split.map(([key, ms]) => `${STATE[key].label} ${duration(ms)}`).join(', ')}
              style={{ display: 'flex', height: 14, borderRadius: 7, overflow: 'hidden', background: 'var(--calm-surface-sunken)' }}
            >
              {day.spans.map((span) => (
                <span key={span.from} title={`${STATE[span.state].label} ${clock(span.from)} đến ${clock(span.to)}`} style={{ flex: `${span.to - span.from} 0 0`, background: STATE[span.state].color }} />
              ))}
            </div>
            <div className="hr-row hr-row--between hr-note"><span>{clock(day.firstT)}</span><span>{clock(day.lastT)}</span></div>
            <div className="hr-row">
              {split.map(([key, ms]) => (
                <span key={key} className="hr-nowrap">
                  <span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: STATE[key].color, marginRight: 6 }} />
                  {STATE[key].label} <strong className="hr-mono">{duration(ms)}</strong>
                </span>
              ))}
            </div>
          </>
        ) : (
          <p className="hr-note">Chưa đủ vị trí để tính.</p>
        )}
      </div>

      <div className="hr-card hr-card--pad">
        <h3 className="hr-h3">Điểm dừng</h3>
        {day.stops.length === 0 ? (
          <p className="hr-note">Chưa có lần dừng nào từ 3 phút trở lên.</p>
        ) : (
          <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {day.stops.map((stop) => (
              <li key={stop.from} className="hr-row" style={{ gap: 8, alignItems: 'baseline' }}>
                <strong className="hr-mono">{clock(stop.from)}</strong>
                <span className="hr-nowrap">{duration(stop.ms)}</span>
                <span className="hr-note" style={{ flex: '1 1 160px' }}>{placeOf?.(stop) ?? `${stop.lat.toFixed(5)}, ${stop.lng.toFixed(5)}`}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

/**
 * The day card of a person watched live. Its state is the live dot's own (`status`), so the card and the dot cannot disagree.
 * Without a dot (the other map engine) the state is worked out on the phone's clock (gpsNow), counted from when the newest
 * point arrived. The card reads the clock again by itself, so it ages without a new point.
 */
export function LivePersonDayCard({ person, arrival, status }: {
  person: TeamPerson;
  arrival: { t: number; wall: number } | null;
  status?: { lost: boolean; standingSince: number | null; speedKmh: number } | null;
}) {
  const [wall, setWall] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setWall(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  return <PersonDayCard person={status ? { ...person, state: liveStateOf(status) } : person} now={gpsNow(arrival, wall)} />;
}

export default TeamMetricsPanel;
