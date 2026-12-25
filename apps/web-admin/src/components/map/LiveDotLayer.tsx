'use client';

import { useEffect, useRef } from 'react';
import type { GeoJSONSource } from 'maplibre-gl';
import { useMap } from '@/components/ui/map';
import { createLiveMotion, LiveMotion, LivePoint } from '@/lib/liveMotion';

/** What the info chip next to the map needs; sent only when one of these values changes, not every frame. */
export type LiveStatus = { speedKmh: number; standingSince: number | null; lost: boolean; lastT: number; shownT: number };

const DOT_SOURCE = 'fieldpulse-live-dot', ACCURACY_LAYER = 'fieldpulse-live-accuracy';
const BLUE = '#2563eb', GREY = '#64748b';

function ring(lat: number, lng: number, radiusM: number): [number, number][] {
  const points: [number, number][] = [], dLat = radiusM / 111320, dLng = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * 2 * Math.PI; points.push([lng + dLng * Math.sin(a), lat + dLat * Math.cos(a)]); }
  return points;
}

// The beak points north; the marker is rotated to the heading. Standing or lost: a plain dot, no beak.
const DOT_HTML = `<svg width="34" height="34" viewBox="0 0 34 34" style="display:block;overflow:visible">
  <path data-beak d="M17 1 L24 12 L10 12 Z" fill="${BLUE}"/>
  <circle data-body cx="17" cy="17" r="9" fill="${BLUE}" stroke="#fff" stroke-width="3"/></svg>`;

/**
 * B239: the live dot of one employee. Lives inside <Map>. Points go into the motion engine; every animation frame the engine
 * says where the dot is, and this layer moves the marker, the accuracy circle and (when asked) the camera. No trail is drawn.
 */
export default function LiveDotLayer({ points, follow, onStatus, onUserDrag, lostMs }: {
  points: LivePoint[];
  lostMs?: number;
  follow: boolean;
  onStatus: (status: LiveStatus) => void;
  onUserDrag: () => void;
}) {
  const { map, mapLib, isLoaded } = useMap();
  const motion = useRef<LiveMotion | null>(null);
  if (!motion.current) motion.current = createLiveMotion(lostMs);
  const latest = useRef({ follow, onStatus, onUserDrag });
  latest.current = { follow, onStatus, onUserDrag };

  // The engine ignores points it already has (by device time), so the whole list can be offered again on every change.
  useEffect(() => {
    const now = performance.now();
    for (const point of points) motion.current!.push(point, now);
  }, [points]);

  useEffect(() => {
    if (!isLoaded || !map || !mapLib) return;
    const element = document.createElement('div');
    element.innerHTML = DOT_HTML;
    element.setAttribute('aria-label', 'Vị trí trực tiếp');
    const beak = element.querySelector('[data-beak]') as SVGElement, body = element.querySelector('[data-body]') as SVGElement;
    const marker = new mapLib.Marker({ element, rotationAlignment: 'map', pitchAlignment: 'map' });
    const empty = { type: 'FeatureCollection' as const, features: [] };
    map.addSource(DOT_SOURCE, { type: 'geojson', data: empty });
    map.addLayer({ id: ACCURACY_LAYER, type: 'fill', source: DOT_SOURCE, paint: { 'fill-color': BLUE, 'fill-opacity': 0.12 } });

    let request = 0, onMap = false, statusKey = '', dotKey = '', wasFollowing = false;
    const tick = () => {
      request = requestAnimationFrame(tick);
      const frame = motion.current!.frame(performance.now());
      if (!frame) return;
      const at: [number, number] = [frame.lng, frame.lat];
      marker.setLngLat(at).setRotation(frame.heading);
      if (!onMap) { marker.addTo(map); onMap = true; }
      const plain = frame.lost || frame.standingSince !== null;
      beak.style.display = plain ? 'none' : '';
      body.setAttribute('fill', frame.lost ? GREY : BLUE);

      const nextDotKey = `${frame.lng},${frame.lat},${frame.accuracy}`;
      if (nextDotKey !== dotKey) {
        dotKey = nextDotKey;
        (map.getSource(DOT_SOURCE) as GeoJSONSource | undefined)?.setData({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring(frame.lat, frame.lng, frame.accuracy)] } });
      }

      const { follow: following, onStatus: report } = latest.current;
      if (following && !map.isZooming() && !map.isRotating()) {
        // First frame of following: come in to street level once; after that only the centre moves.
        map.jumpTo(wasFollowing ? { center: at } : { center: at, zoom: Math.max(map.getZoom(), 16) });
        wasFollowing = true; // only once the jump is really made: a frame skipped during a zoom must not use up the come-in
      } else if (!following) wasFollowing = false;
      const nextStatusKey = `${frame.speedKmh}|${frame.standingSince}|${frame.lost}|${frame.lastT}|${frame.shownT}`;
      if (nextStatusKey !== statusKey) {
        statusKey = nextStatusKey;
        element.dataset.shownT = String(frame.shownT); // lets a browser check time the dot reaching a point
        report({ speedKmh: frame.speedKmh, standingSince: frame.standingSince, lost: frame.lost, lastT: frame.lastT, shownT: frame.shownT });
      }
    };
    request = requestAnimationFrame(tick);
    const dragged = () => latest.current.onUserDrag();
    map.on('dragstart', dragged);
    return () => {
      cancelAnimationFrame(request);
      map.off('dragstart', dragged);
      marker.remove();
      try {
        if (map.getLayer(ACCURACY_LAYER)) map.removeLayer(ACCURACY_LAYER);
        if (map.getSource(DOT_SOURCE)) map.removeSource(DOT_SOURCE);
      } catch { /* the map is already gone */ }
    };
  }, [isLoaded, map, mapLib]);

  return null;
}
