'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { buildDemoRoute } from '@/lib/liveDemoRoute';
import type { LivePoint } from '@/lib/liveMotion';

const MapLibreRoute = dynamic(() => import('@/components/map/MapLibreRoute'), { ssr: false });

const LOST_AFTER_MS = 10000; // the real page waits 60 s; shortened so a short video can show it
const NETWORK_MS = 600;      // stands in for phone -> server -> browser

/**
 * B239 demo of the live dot with SIMULATED data: a hand-made sample trip is replayed point by point (one point every 3 s,
 * like the phone in the background). No API call, nobody's real position.
 */
export default function LiveDotDemoPage() {
  const [points, setPoints] = useState<LivePoint[]>([]);
  const [run, setRun] = useState(0);

  useEffect(() => {
    const samples = buildDemoRoute({ startT: Date.now(), runSeconds: [16, 14, 12], stopSeconds: 10, lostSeconds: 14 });
    setPoints([]);
    const timers = samples.map(sample => setTimeout(() => setPoints(previous => [...previous, sample.point]), sample.at + NETWORK_MS));
    return () => timers.forEach(clearTimeout);
  }, [run]);

  return (
    <div style={{ position: 'relative', height: '100dvh', width: '100%' }}>
      <MapLibreRoute key={run} livePoints={points} liveLostMs={LOST_AFTER_MS} />
      <div style={{ position: 'absolute', top: 64, left: '50%', transform: 'translateX(-50%)', zIndex: 20, display: 'flex', gap: 8, alignItems: 'center' }}>
        <div style={{ background: '#fef3c7', color: '#92400e', border: '1px solid #f59e0b', borderRadius: 12, padding: '8px 12px', fontWeight: 700, fontSize: 14 }}>
          Dữ liệu giả lập. Tuyến mẫu tự soạn, không phải vị trí của ai. Bản demo báo mất tín hiệu sau 10 giây, bản thật là 60 giây.
        </div>
        <button type="button" onClick={() => setRun(value => value + 1)} style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: 12, padding: '8px 12px', fontWeight: 600, fontSize: 14 }}>
          Phát lại
        </button>
      </div>
    </div>
  );
}
