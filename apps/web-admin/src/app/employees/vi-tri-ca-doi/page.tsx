'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { authFetch, getUserInfo } from '@/lib/auth';
import { getTodayDateStringGMT7 } from '@/lib/dateUtils';
import { isGpsDisplayWindow } from '@/lib/shiftPrivacy';
import { useRealtimeTracking, type LocationData } from '@/hooks/useRealtimeTracking';
import { addLivePoint, dayMetrics, gpsNow, newDayTrack, takeHistoryBudget, type DayTrack } from '@/lib/liveMetrics';
import type { LiveState } from '@/lib/liveMotion';
import { TeamMetricsPanel, type TeamPerson } from '@/components/map/TeamMetricsPanel';
import '@/components/calm/hr/calm-hr.css';

const MapLibreDashboard = dynamic(() => import('@/components/map/MapLibreDashboard'), { ssr: false });
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

const MAX_PEOPLE = 50;        // as many as the dashboard asks the phones about (watch_dashboard)
const FIGURES_EVERY_MS = 5000;
const HISTORY_AT_ONCE = 4;
const HISTORY_KEY = 'b239-team-history';

/**
 * B239 team position with REAL people: the same map and figures as the approved demo, fed by the dashboard's live feed
 * (useRealtimeTracking: same rights, a person leaves the map when the shift ends) and by each person's recorded points
 * of today (GET /admin/employees/:id/route, the endpoint of the employee page, asked once per person per page load).
 */
export default function TeamLivePage() {
  // ACCOUNTANT has no dashboard (DECISIONS-2026-11-03 §2), so no team map either
  const router = useRouter();
  useEffect(() => { if (getUserInfo()?.role === 'ACCOUNTANT') router.replace('/accounting'); }, [router]);

  const { markers, isInitialLoading, error } = useRealtimeTracking();
  const [wall, setWall] = useState(() => Date.now());
  const [people, setPeople] = useState<TeamPerson[]>([]);
  const [states, setStates] = useState<Record<string, LiveState>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [historySkipped, setHistorySkipped] = useState(false);
  const tracks = useRef(new Map<string, DayTrack>());
  const asked = useRef(new Set<string>());
  const day = useRef('');

  // Same privacy rule as the dashboard: outside the GPS display hours nobody is shown.
  const inGpsWindow = isGpsDisplayWindow(wall);
  const live = useMemo<Record<string, LocationData>>(
    () => (inGpsWindow ? Object.fromEntries(Object.entries(markers).slice(0, MAX_PEOPLE)) : {}),
    [markers, inGpsWindow],
  );
  const liveRef = useRef(live);

  const figures = useCallback(() => {
    const now = Date.now();
    setWall(now);
    setPeople(Object.values(liveRef.current).map((marker) => {
      const track = tracks.current.get(marker.userId);
      return {
        id: marker.userId, name: marker.userName || marker.userId, place: marker.department,
        day: dayMetrics(track?.points ?? []), now: gpsNow(track?.arrival ?? null, now),
      };
    }));
  }, []);

  useEffect(() => {
    const timer = setInterval(figures, FIGURES_EVERY_MS);
    return () => clearInterval(timer);
  }, [figures]);

  useEffect(() => {
    liveRef.current = live;
    const now = Date.now(), date = getTodayDateStringGMT7();
    // A page left open past midnight starts the new day empty.
    if (day.current !== date) { day.current = date; tracks.current.clear(); asked.current.clear(); }
    const fresh: string[] = [];
    for (const marker of Object.values(live)) {
      let track = tracks.current.get(marker.userId);
      if (!track) tracks.current.set(marker.userId, track = newDayTrack());
      addLivePoint(track, { lat: marker.latitude, lng: marker.longitude, t: Date.parse(marker.deviceTime), accuracy: marker.accuracy, speed: marker.speed, heading: marker.heading }, now);
      // Once per person per page load: not again when the tab comes back, the socket reconnects or the list is reordered.
      if (!asked.current.has(marker.userId)) { asked.current.add(marker.userId); fresh.push(marker.userId); }
    }
    if (!fresh.length) return;
    // Today's recorded points of the people who just appeared, within this page's own allowance of API requests.
    let granted = fresh.length;
    try {
      const taken = takeHistoryBudget(localStorage.getItem(HISTORY_KEY), fresh.length, now);
      granted = taken.granted;
      localStorage.setItem(HISTORY_KEY, taken.save);
    } catch {
      // storage is blocked: the asks go out uncounted
    }
    const queue = fresh.slice(0, granted);
    const load = async () => {
      for (let id = queue.shift(); id; id = queue.shift()) {
        try {
          const res = await authFetch(`${API_URL}/api/v1/admin/employees/${encodeURIComponent(id)}/route?date=${date}`);
          if (!res.ok) continue; // no right to this person's route, or no data: the live points still count
          const recorded: [number, number, number, number | null, number | null][] = (await res.json()).points || [];
          const track = tracks.current.get(id);
          // dayMetrics sorts by time and skips a point it already has, so the two lists may overlap
          if (track && day.current === date) track.points = [...recorded.map(([lat, lng, t, speed, accuracy]) => ({ lat, lng, t, speed, accuracy })), ...track.points];
        } catch {
          // offline: the live points still count
        }
      }
    };
    void (async () => {
      figures();
      if (granted < fresh.length) setHistorySkipped(true);
      await Promise.all(Array.from({ length: HISTORY_AT_ONCE }, load));
      figures();
    })();
  }, [live, figures]);

  // The state of each person is the one their dot on the map shows, never worked out a second time.
  const onLiveState = useCallback((id: string, state: LiveState) => setStates((previous) => (previous[id] === state ? previous : { ...previous, [id]: state })), []);
  const shownPeople = useMemo(() => people.map((person) => ({ ...person, state: states[person.id] })), [people, states]);

  const shown = Object.keys(live).length;
  const tracked = inGpsWindow ? Object.keys(markers).length : 0;

  return (
    <div className="hr-page" style={{ padding: 16, gap: 12 }}>
      <div>
        <h1 className="hr-title">Vị trí cả đội</h1>
        <p className="hr-note">Người đang trong ca và đang được định vị. Số liệu tính từ điểm GPS hôm nay.</p>
      </div>
      {!inGpsWindow ? (
        <div className="hr-banner" role="status"><span className="hr-banner-text">Định vị đang tạm dừng để bảo vệ quyền riêng tư.</span></div>
      ) : error ? (
        <div className="hr-banner hr-banner--warn" role="alert"><span className="hr-banner-text">Chưa tải được vị trí. Trang sẽ tự thử lại.</span></div>
      ) : !isInitialLoading && shown === 0 ? (
        <div className="hr-banner" role="status"><span className="hr-banner-text">Chưa có ai đang được định vị.</span></div>
      ) : null}
      <div className="grid grid-cols-1 gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_400px] lg:grid-rows-[minmax(0,1fr)]">
        {/* The colour legend of the dashboard map is hidden here: the panel beside the map names the three states. */}
        <div className="hr-card relative h-[55dvh] overflow-hidden lg:h-full lg:min-h-[420px] [&_.calm-map-legend]:hidden">
          <MapLibreDashboard
            markers={live}
            isInitialLoading={isInitialLoading}
            selectedEmployeeId={selectedId}
            onSelectEmployee={setSelectedId}
            selectedZoom={14}
            onLiveState={onLiveState}
          />
        </div>
        <div className="hr-stack lg:min-h-0 lg:overflow-y-auto">
          {tracked > MAX_PEOPLE && (
            <p className="hr-note" role="status">Đang có {tracked} người được định vị. Trang này chỉ hiện {MAX_PEOPLE} người đầu.</p>
          )}
          {historySkipped && (
            <p className="hr-note" role="status">Trang vừa được mở lại nhiều lần. Số liệu của một số người chỉ tính từ lúc mở trang.</p>
          )}
          <TeamMetricsPanel people={shownPeople} now={wall} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
      </div>
    </div>
  );
}
