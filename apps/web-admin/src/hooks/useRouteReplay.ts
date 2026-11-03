'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { advanceRouteTime, normalizeRoute, RoutePoint, routeIndexAt, ROUTE_GAP_MS } from '../lib/routeTimeline';

export function useRouteReplay(input: RoutePoint[], routeKey: string, seekRequest?: { time?: number } | null) {
  const points = useMemo(() => normalizeRoute(input), [input]);
  const [cursor, setCursor] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4 | 8>(1);
  const pointsRef = useRef(points); pointsRef.current = points;
  const first = points[0]?.[2] || 0, last = points[points.length - 1]?.[2] || 0;
  const time = points.length ? Math.max(first, Math.min(last, cursor || first)) : 0;
  useEffect(() => { setCursor(0); setIsPlaying(false); }, [routeKey]);
  useEffect(() => { if (!points.length) setIsPlaying(false); }, [points.length]);
  useEffect(() => { if (seekRequest?.time !== undefined) { setCursor(seekRequest.time); setIsPlaying(false); } }, [seekRequest]);
  useEffect(() => {
    if (!isPlaying) return;
    let frame = 0, previous = performance.now(), accumulated = 0;
    const tick = (now: number) => {
      const delta = Math.min(250, now - previous); previous = now;
      if (document.visibilityState !== 'hidden') accumulated += delta;
      if (accumulated >= 100) {
        const elapsed = accumulated * 60 * speed; accumulated = 0;
        setCursor(value => {
          const route = pointsRef.current;
          if (!route.length) return 0;
          return advanceRouteTime(route, Math.max(value, route[0][2]), elapsed);
        });
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isPlaying, speed, routeKey]);
  useEffect(() => { if (isPlaying && time >= last) setIsPlaying(false); }, [time, last, isPlaying]);
  const seek = (value: number) => { setCursor(value); setIsPlaying(false); };
  const currentIndex = routeIndexAt(points, time), next = points[currentIndex + 1];
  const isGap = !!next && next[2] - points[currentIndex][2] >= ROUTE_GAP_MS && time > points[currentIndex][2] && time < next[2];
  return { points, time, currentIndex, isGap, isPlaying, speed, setSpeed, seek,
    toggle: () => { if (points.length < 2) return; if (time >= last) setCursor(first); setIsPlaying(value => !value); },
    reset: () => { setCursor(first); setIsPlaying(false); } };
}
