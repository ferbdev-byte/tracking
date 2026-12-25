'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { buildDemoTeam, type DemoPerson } from '@/lib/demo10/team';
import { dayMetrics, type DayStop } from '@/lib/liveMetrics';
import { LOST_MS, type LivePoint } from '@/lib/liveMotion';
import type { LocationData } from '@/components/map/MapLibreDashboard';
import { TeamMetricsPanel, type TeamPerson } from '@/components/map/TeamMetricsPanel';
import '@/components/calm/hr/calm-hr.css';

const MapLibreDashboard = dynamic(() => import('@/components/map/MapLibreDashboard'), { ssr: false });

const SPEED = 20;            // the 35-minute scenario plays in under two minutes
const TICK_MS = 100;
const FIGURES_EVERY_MS = 10000; // of trip time: the figures refresh twice a second on screen

/**
 * B239 team demo with SIMULATED data: ten made-up people ride real roads in eight southern provinces at the same time.
 * The real dashboard map and the real figures panel are fed by a replay in the browser. No API call, nobody's real position.
 */
export default function TeamDemoPage() {
  const [run, setRun] = useState(0);
  const [markers, setMarkers] = useState<Record<string, LocationData>>({});
  const [people, setPeople] = useState<TeamPerson[]>([]);
  const [now, setNow] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const teamRef = useRef<DemoPerson[]>([]);

  useEffect(() => {
    const startT = Date.now(), startWall = performance.now();
    const team = buildDemoTeam(startT);
    teamRef.current = team;
    const sent = team.map(() => 0), points: LivePoint[][] = team.map(() => []);
    const lastAt = team.map(() => 0), silent = team.map(() => false);
    let figuresAt = -FIGURES_EVERY_MS;
    setMarkers({});
    setSelectedId(null);
    const timer = setInterval(() => {
      const trip = (performance.now() - startWall) * SPEED; // ms into the scenario
      const fresh: Record<string, LocationData> = {}, gone: string[] = [];
      team.forEach((person, index) => {
        while (sent[index] < person.samples.length && person.samples[sent[index]].at <= trip) {
          const { point, at } = person.samples[sent[index]++];
          points[index].push(point);
          lastAt[index] = at; silent[index] = false;
          fresh[person.id] = {
            userId: person.id, userName: person.name, department: person.province, trackingStatus: 'LIVE',
            latitude: point.lat, longitude: point.lng, deviceTime: new Date(point.t).toISOString(),
            accuracy: point.accuracy, speed: point.speed, heading: point.heading,
          };
        }
        // No server here: once positions stop coming the person is no longer LIVE, as the real status would say.
        if (!silent[index] && sent[index] > 0 && trip - lastAt[index] > LOST_MS) { silent[index] = true; gone.push(person.id); }
      });
      if (Object.keys(fresh).length || gone.length) setMarkers((previous) => {
        const next = { ...previous, ...fresh };
        for (const id of gone) if (next[id]) next[id] = { ...next[id], trackingStatus: 'OFFLINE' };
        return next;
      });
      if (trip - figuresAt >= FIGURES_EVERY_MS) {
        figuresAt = trip;
        setNow(startT + trip);
        setPeople(team.map((person, index) => ({ id: person.id, name: person.name, place: person.province, day: dayMetrics(points[index]) })));
      }
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [run]);

  // The scenario knows the road each stop is on; real data would show coordinates.
  const placeOf = useCallback(
    (personId: string, stop: DayStop) =>
      teamRef.current.find((person) => person.id === personId)?.truth.stops.find((real) => Math.abs(real.from - stop.from) < 60000)?.place,
    [],
  );

  return (
    <div className="hr-page" style={{ padding: 16, gap: 12 }}>
      <div className="hr-row hr-row--between">
        <h1 className="hr-title">Vị trí cả đội</h1>
        <button type="button" className="calm-btn calm-btn--sm" onClick={() => setRun((value) => value + 1)}>Phát lại</button>
      </div>
      <div className="hr-banner hr-banner--warn" role="note">
        <span className="hr-banner-text">
          <strong>Dữ liệu giả lập</strong>, không phải vị trí của ai. Mười người mẫu chạy trên đường thật ở 8 tỉnh miền Nam. Phát nhanh gấp {SPEED} lần.
          {' '}Tuyến đường: © OpenStreetMap contributors.
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_400px] lg:grid-rows-[minmax(0,1fr)]">
        {/* The colour legend of the dashboard map is hidden here: the panel beside the map names the three states. */}
        <div className="hr-card relative h-[55dvh] overflow-hidden lg:h-full lg:min-h-[420px] [&_.calm-map-legend]:hidden">
          <MapLibreDashboard
            key={run}
            markers={markers}
            selectedEmployeeId={selectedId}
            onSelectEmployee={setSelectedId}
            selectedZoom={14}
            liveTimeScale={SPEED}
          />
        </div>
        <div className="lg:min-h-0 lg:overflow-y-auto">
          <TeamMetricsPanel people={people} now={now} selectedId={selectedId} onSelect={setSelectedId} placeOf={placeOf} />
        </div>
      </div>
    </div>
  );
}
