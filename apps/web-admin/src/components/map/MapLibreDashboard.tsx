'use client';

import React, { useState, useEffect, useRef, useMemo, memo, useCallback } from 'react';
import {
  Map,
  useMap,
  MapMarker,
  MarkerContent,
  MarkerPopup,
  MapGeoJSON,
  useMarkerContext,
} from '../ui/map';
import { getCompanyLocation } from '../../config/mapConfig';
import {
  toLngLat,
  calculateLngLatBounds,
  geofencesToGeoJson,
  isValidLatitude,
  isValidLongitude,
  LngLatTuple,
} from '../../lib/geoUtils';
import { createLiveMotion, LOST_MS, teamDotStatus, type LiveMotion, type LiveState } from '../../lib/liveMotion';
import { Building2, Maximize2, MapPin, AlertTriangle, Layers, Satellite, Map as MapIcon } from '@/icons';
import OfficeMarker from './OfficeMarker';
import type { GeoJSONSource, Marker as MapLibreMarker, StyleSpecification } from 'maplibre-gl';

function isReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function checkWebGLSupport(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

// ─── Interfaces ─────────────────────────────────────────────────────────────
export interface LocationData {
  userId: string;
  latitude: number;
  longitude: number;
  deviceTime: string;
  userName?: string;
  status?: string;
  accuracy?: number | null;
  speed?: number | null;
  heading?: number | null;
  trackingStatus?: string;
  trackingStatusLabel?: string;
  isLocationStale?: boolean;
  department?: string | null;
  allowTrackingWithoutShift?: boolean;
}

export interface MapLibreDashboardProps {
  markers: Record<string, LocationData>;
  checkins?: any[];
  isInitialLoading?: boolean;
  selectedEmployeeId?: string | null;
  geofences?: any[];
  onSwitchToLeaflet?: () => void;
  /** Called when a person's dot is clicked. */
  onSelectEmployee?: (userId: string) => void;
  /** Zoom reached when the map flies to the selected person (default 16). */
  selectedZoom?: number;
  /** Called when what a person's dot says changes (moving, standing, lost), so figures beside the map say the same. */
  onLiveState?: (userId: string, state: LiveState) => void;
  /** Demo pages only: silence after which a dot is shown as lost, and how many times faster than real time points are replayed. */
  liveLostMs?: number;
  liveTimeScale?: number;
}

type MapMode = 'satellite' | 'hybrid' | 'streets';

// ─── Tile URLs & Satellite/Hybrid Style Specifications ───────────────────────
const SATELLITE_TILE_URL =
  process.env.NEXT_PUBLIC_MAPLIBRE_SATELLITE_TILES ||
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

const LABELS_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';

const SATELLITE_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'esri-satellite': {
      type: 'raster',
      tiles: [SATELLITE_TILE_URL],
      tileSize: 256,
      maxzoom: 18, // Esri chỉ có ảnh thật tới z18 ở Rạch Giá; z19 trả ô "Map data not yet available"
      attribution:
        'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    },
  },
  layers: [
    {
      id: 'esri-satellite-layer',
      type: 'raster',
      source: 'esri-satellite',
      minzoom: 0,
      maxzoom: 22,
    },
  ],
};

const HYBRID_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'esri-satellite': {
      type: 'raster',
      tiles: [SATELLITE_TILE_URL],
      tileSize: 256,
      maxzoom: 18, // Esri chỉ có ảnh thật tới z18 ở Rạch Giá; z19 trả ô "Map data not yet available"
      attribution:
        'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    },
    'esri-labels': {
      type: 'raster',
      tiles: [LABELS_TILE_URL],
      tileSize: 256,
      maxzoom: 18, // Esri chỉ có ảnh thật tới z18 ở Rạch Giá; z19 trả ô "Map data not yet available"
    },
  },
  layers: [
    {
      id: 'esri-satellite-layer',
      type: 'raster',
      source: 'esri-satellite',
      minzoom: 0,
      maxzoom: 22,
    },
    {
      id: 'esri-labels-layer',
      type: 'raster',
      source: 'esri-labels',
      minzoom: 0,
      maxzoom: 22,
    },
  ],
};

// ─── Format Time Helper ─────────────────────────────────────────────────────
function formatLastKnownTime(timeStr?: string | null): string {
  if (!timeStr) return 'Chưa có dữ liệu';
  const date = new Date(timeStr);
  if (isNaN(date.getTime())) return 'Chưa có dữ liệu';

  const now = new Date();
  const isSameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const pad = (n: number) => String(n).padStart(2, '0');
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());

  if (isSameDay) {
    return `Vị trí cuối lúc ${hours}:${minutes}`;
  }
  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = date.getFullYear();
  return `Vị trí cuối lúc ${day}/${month}/${year} ${hours}:${minutes}`;
}

// ─── Status Border Color Helper ─────────────────────────────────────────────
function getStatusBorderColor(trackingStatus?: string, isStale?: boolean): string {
  if (trackingStatus === 'LIVE') return '#22c55e'; // green-500
  if (trackingStatus === 'BACKGROUND') return '#eab308'; // yellow-500
  if (isStale || trackingStatus === 'GPS_STALE_HEARTBEAT_RECENT') return '#f59e0b'; // amber-500
  return '#94a3b8'; // slate-400
}

// Markers by employee: the cluster layer hides a dot that is inside a bubble, and the map flies to where a dot is drawn.
const teamMarkers = new globalThis.Map<string, MapLibreMarker>();
const STATUS_COLOR = { moving: '#15803d', standing: '#b45309', lost: '#64748b' };

/**
 * Marker animator: sits inside <MapMarker> and moves it with the live-dot engine (lib/liveMotion), the same one the
 * employee page uses: drawn one beat late, smooth, pinned while standing, never teleported.
 * Position, heading and the status words go straight to the DOM; React does not re-render.
 */
function MarkerPositionAnimator({
  data,
  isSelected,
  lostMs = LOST_MS,
  timeScale = 1,
  onLiveState,
}: {
  data: LocationData;
  isSelected?: boolean;
  lostMs?: number;
  timeScale?: number;
  onLiveState?: (userId: string, state: LiveState) => void;
}) {
  const { marker } = useMarkerContext();
  const { map } = useMap();
  const motionRef = useRef<LiveMotion | null>(null);
  const followRef = useRef(false);
  const { userId, latitude, longitude, deviceTime, accuracy, speed, heading, trackingStatus, trackingStatusLabel } = data;
  // Read by the frame loop below, which is not restarted when these change.
  const latest = useRef({ status: trackingStatus, label: trackingStatusLabel, onLiveState });
  useEffect(() => { latest.current = { status: trackingStatus, label: trackingStatusLabel, onLiveState }; });

  // Every new position from the server is one point for the engine.
  useEffect(() => {
    if (!marker) return;
    const t = Date.parse(deviceTime);
    if (!Number.isFinite(t)) {
      motionRef.current = null;
      marker.setLngLat([longitude, latitude]);
      return;
    }
    if (isReducedMotion()) marker.setLngLat([longitude, latitude]);
    const now = performance.now(), age = Date.now() - t;
    // A last-known position loaded with the page is as old as it says, so an old one shows as lost at once.
    const wall = !motionRef.current && age > lostMs ? now - age : now;
    (motionRef.current ??= createLiveMotion(lostMs, timeScale)).push({ lat: latitude, lng: longitude, t, accuracy, speed, heading }, wall);
  }, [marker, latitude, longitude, deviceTime, accuracy, speed, heading, lostMs, timeScale]);

  useEffect(() => {
    if (!marker || !map) return;
    const element = marker.getElement(), reduced = isReducedMotion();
    teamMarkers.set(userId, marker);
    let raf = 0, words = '', told: LiveState | null = null, beak: HTMLElement | null = null, status: HTMLElement | null = null;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const frame = motionRef.current?.frame(performance.now()) ?? null;
      if (frame && !reduced) marker.setLngLat([frame.lng, frame.lat]);
      beak ??= element.querySelector<HTMLElement>('[data-live-beak]');
      status ??= element.querySelector<HTMLElement>('[data-live-status]');
      // The only place the words under a dot are written, with or without an engine.
      const { state, text } = teamDotStatus(frame, latest.current);
      if (beak) {
        if (frame) beak.style.transform = `rotate(${frame.heading - map.getBearing()}deg)`;
        beak.style.opacity = state === 'moving' ? '1' : '0';
      }
      const next = `${state}|${text}`;
      if (status && next !== words) { words = next; status.textContent = text; status.style.color = STATUS_COLOR[state]; }
      if (state !== told) latest.current.onLiveState?.(userId, told = state);
      if (!frame) return;
      // The selected person stays in the middle; easing towards the dot hands over from the fly-to without a jump.
      if (followRef.current && !reduced && !map.isZooming() && !map.isRotating()) {
        const center = map.getCenter(), dLng = frame.lng - center.lng, dLat = frame.lat - center.lat;
        if (Math.abs(dLng) + Math.abs(dLat) > 1e-7) map.jumpTo({ center: [center.lng + dLng * 0.15, center.lat + dLat * 0.15] });
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      teamMarkers.delete(userId);
    };
  }, [marker, map, userId]);

  // Following stops when the viewer drags the map away.
  useEffect(() => {
    followRef.current = !!isSelected;
    if (!isSelected || !map) return;
    const release = () => { followRef.current = false; };
    map.on('dragstart', release);
    return () => { map.off('dragstart', release); };
  }, [isSelected, map]);

  return null;
}

/**
 * Animated MapLibre Employee Marker (Memoized by userId and state):
 * Renders pulse ring, avatar badge, heading beak, name and status label, and interactive popup.
 */
const AnimatedMapLibreEmployeeMarker = memo(function AnimatedMapLibreEmployeeMarker({
  marker,
  isSelected,
  onSelect,
  lostMs,
  timeScale,
  onLiveState,
}: {
  marker: LocationData;
  isSelected?: boolean;
  onSelect?: (userId: string) => void;
  lostMs?: number;
  timeScale?: number;
  onLiveState?: (userId: string, state: LiveState) => void;
}) {
  const initialPos = useMemo<LngLatTuple>(
    () => [marker.longitude, marker.latitude],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const initialText = useMemo(() => {
    return (marker.userName || marker.userId).substring(0, 2).toUpperCase();
  }, [marker.userName, marker.userId]);

  // The label stays narrow: a long full name shows its last two words (given name with middle name).
  const fullName = marker.userName || marker.userId;
  const shortName = fullName.length <= 14 ? fullName : fullName.trim().split(/\s+/).slice(-2).join(' ');

  const borderColor = useMemo(() => {
    return getStatusBorderColor(marker.trackingStatus, marker.isLocationStale);
  }, [marker.trackingStatus, marker.isLocationStale]);

  const isLive = marker.trackingStatus === 'LIVE';
  const isStale = marker.isLocationStale || marker.trackingStatus === 'GPS_STALE_HEARTBEAT_RECENT' || marker.trackingStatus === 'BACKGROUND';

  return (
    <MapMarker longitude={initialPos[0]} latitude={initialPos[1]} onClick={() => onSelect?.(marker.userId)}>
      {/* Position controller (setLngLat directly without React re-render) */}
      <MarkerPositionAnimator
        data={marker}
        isSelected={isSelected}
        lostMs={lostMs}
        timeScale={timeScale}
        onLiveState={onLiveState}
      />

      <MarkerContent>
        <div
          className={`relative w-9 h-9 transition-transform duration-300 ${
            isSelected ? 'scale-125 z-50' : 'hover:scale-110'
          }`}
        >
          {/* Selected Halo Ring */}
          {isSelected && (
            <div className="absolute -inset-2.5 rounded-full border-[3px] border-blue-500 animate-pulse shadow-[0_0_15px_rgba(59,130,246,0.6)] z-0" />
          )}

          {/* Radar Pulse Ring for LIVE / STALE */}
          {isLive && (
            <div className="absolute -inset-1 rounded-full bg-green-500 animate-ping opacity-40 z-0" />
          )}
          {isStale && (
            <div className="absolute -inset-1 rounded-full bg-amber-400 animate-pulse opacity-40 z-0" />
          )}

          {/* Heading beak: turned by the animator, shown only while moving */}
          <div data-live-beak aria-hidden="true" className="absolute -inset-2 z-[5] opacity-0 transition-opacity duration-300 pointer-events-none">
            <div
              className="absolute left-1/2 top-0 -translate-x-1/2 w-0 h-0 border-l-[6px] border-r-[6px] border-b-[9px] border-l-transparent border-r-transparent"
              style={{ borderBottomColor: isSelected ? '#3b82f6' : borderColor }}
            />
          </div>

          {/* Name, place and status under the dot; the animator writes the status words */}
          <div data-live-label className="absolute left-1/2 top-full z-20 mt-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-slate-200 bg-white/95 px-2 py-0.5 text-center shadow-md pointer-events-none dark:border-slate-700 dark:bg-slate-900/95">
            <div className="text-[11px] font-bold leading-4 text-slate-800 dark:text-slate-100">
              {shortName}{marker.department ? ` · ${marker.department}` : ''}
            </div>
            <div data-live-status className="text-[11px] font-semibold leading-4" />
          </div>

          {/* Main Avatar Badge */}
          <div
            className={`absolute inset-0 z-10 bg-white dark:bg-slate-900 rounded-full border-[3px] flex items-center justify-center font-bold text-[13px] shadow-md ${
              isSelected ? 'text-blue-600' : 'text-slate-700 dark:text-slate-200'
            }`}
            style={{ borderColor: isSelected ? '#3b82f6' : borderColor }}
          >
            {initialText}
          </div>
        </div>
      </MarkerContent>

      <MarkerPopup closeButton maxWidth="280px">
        <div className="p-2 font-sans min-w-[200px] text-xs">
          {/* Header row */}
          <div className="flex items-center gap-2 mb-2">
            <div
              className="w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center font-bold text-white text-xs shadow-xs"
              style={{
                background: isLive ? 'linear-gradient(135deg,#1e40af,#3b82f6)' : 'rgba(100,116,139,0.8)',
                border: `2px solid ${borderColor}`,
              }}
            >
              {initialText}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                {marker.userName || marker.userId}
              </div>
              {marker.department && (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {marker.department}
                </div>
              )}
            </div>
          </div>

          {/* Status Badge */}
          <div
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold mb-2.5"
            style={{
              background: isLive
                ? 'rgba(34,197,94,0.15)'
                : isStale
                ? 'rgba(245,158,11,0.15)'
                : 'rgba(148,163,184,0.15)',
              color: isLive ? '#16a34a' : isStale ? '#d97706' : '#64748b',
              border: `1px solid ${borderColor}55`,
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: borderColor }}
            />
            {marker.trackingStatusLabel || (isLive ? 'Trực tuyến' : isStale ? 'Vị trí cũ' : 'Mất kết nối')}
          </div>

          {/* Details */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Thời gian:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {formatLastKnownTime(marker.deviceTime)}
              </span>
            </div>
            {marker.accuracy != null && (
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Độ chính xác:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  ±{Math.round(marker.accuracy)}m
                </span>
              </div>
            )}
            <div className="text-center font-mono text-xs text-slate-400 mt-1">
              {marker.latitude.toFixed(5)}, {marker.longitude.toFixed(5)}
            </div>
          </div>
        </div>
      </MarkerPopup>
    </MapMarker>
  );
});

// ─── Map Subcontrollers ─────────────────────────────────────────────────────

function FlyToSelectedController({
  markers,
  selectedId,
  zoom = 16,
}: {
  markers: Record<string, LocationData>;
  selectedId?: string | null;
  zoom?: number;
}) {
  const { map, isLoaded } = useMap();
  const selected = selectedId ? markers[selectedId] : undefined;
  const known = !!selected && isValidLatitude(selected.latitude) && isValidLongitude(selected.longitude);
  const selectedRef = useRef(selected);
  useEffect(() => { selectedRef.current = selected; });

  // One flight per selection, to where the dot is drawn; after that the dot keeps the map centred (MarkerPositionAnimator).
  useEffect(() => {
    const m = selectedRef.current;
    if (!isLoaded || !map || !selectedId || !known || !m) return;
    const drawn = teamMarkers.get(selectedId)?.getLngLat();
    map.flyTo({
      center: drawn ? [drawn.lng, drawn.lat] : [m.longitude, m.latitude],
      zoom: Math.max(map.getZoom(), zoom),
      duration: isReducedMotion() ? 0 : 1000,
    });
  }, [selectedId, known, zoom, isLoaded, map]);

  return null;
}

// Fitted dots and their labels stay clear of the buttons on top, of the map credit line at the bottom and of the legend box
// at the bottom left, when it is shown.
const fitPadding = () => ({ top: 100, bottom: 100, right: 90, left: 90 + (document.querySelector<HTMLElement>('.calm-map-legend')?.offsetWidth ?? 0) });

const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const TEAM_CLUSTER = 'fieldpulse-team-cluster';
type TeamBubble = { id: number; lng: number; lat: number; count: number };

/**
 * Near dots merge into one bubble with a head count when the map is zoomed out, and split again when zoomed in.
 * MapLibre's own GeoJSON clustering decides who merges; the dot of a person inside a bubble is hidden.
 */
function TeamClusterLayer({ markers, selectedId }: { markers: LocationData[]; selectedId?: string | null }) {
  const { map, isLoaded } = useMap();
  const [bubbles, setBubbles] = useState<TeamBubble[]>([]);
  const selectedRef = useRef(selectedId);
  useEffect(() => { selectedRef.current = selectedId; });
  const data = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: markers.map((m) => ({
      type: 'Feature' as const,
      properties: { userId: m.userId },
      geometry: { type: 'Point' as const, coordinates: [m.longitude, m.latitude] },
    })),
  }), [markers]);

  useEffect(() => {
    if (!isLoaded || !map) return;
    map.addSource(TEAM_CLUSTER, { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, cluster: true, clusterRadius: 50, clusterMaxZoom: 13 });
    // MapLibre only loads a source that a layer uses. The bubbles are drawn as markers, so no map font is needed.
    map.addLayer({ id: TEAM_CLUSTER, type: 'circle', source: TEAM_CLUSTER, paint: { 'circle-radius': 1, 'circle-opacity': 0 } });
    const read = () => {
      if (!map.getSource(TEAM_CLUSTER) || !map.isSourceLoaded(TEAM_CLUSTER)) return;
      const alone = new Set<string>(), found = new globalThis.Map<number, TeamBubble>();
      for (const feature of map.querySourceFeatures(TEAM_CLUSTER)) {
        const properties = feature.properties, [lng, lat] = (feature.geometry as GeoJSON.Point).coordinates;
        if (properties?.cluster) found.set(properties.cluster_id, { id: properties.cluster_id, lng, lat, count: properties.point_count });
        else if (properties?.userId) alone.add(properties.userId);
      }
      const view = map.getBounds();
      teamMarkers.forEach((marker, userId) => {
        // Only tiles in view are known; a dot outside the view is left as it is.
        marker.getElement().style.visibility = alone.has(userId) || !view.contains(marker.getLngLat()) ? '' : 'hidden';
      });
      // A label may not sit on another dot, on a bubble, under the legend box or on a label already placed: it moves above
      // its dot, and is hidden only when there is no room there either. The picked person goes first.
      const shown = [...teamMarkers].filter(([, marker]) => marker.getElement().style.visibility !== 'hidden');
      shown.sort(([a], [b]) => Number(b === selectedRef.current) - Number(a === selectedRef.current));
      const dots = shown.map(([, marker]) => marker.getElement().getBoundingClientRect());
      const taken = [...map.getContainer().querySelectorAll('[data-team-bubble]'), ...document.querySelectorAll('.calm-map-legend')].map((box) => box.getBoundingClientRect());
      shown.forEach(([, marker], index) => {
        const label = marker.getElement().querySelector<HTMLElement>('[data-live-label]');
        if (!label) return;
        const room = () => {
          const box = label.getBoundingClientRect();
          return taken.some((other) => overlaps(box, other)) || dots.some((dot, other) => other !== index && overlaps(box, dot)) ? null : box;
        };
        label.style.top = label.style.bottom = label.style.margin = ''; // under the dot, as styled
        let box = room();
        if (!box) {
          label.style.top = 'auto'; label.style.bottom = '100%'; label.style.margin = '0 0 12px';
          box = room();
        }
        label.style.visibility = box ? '' : 'hidden';
        if (box) taken.push(box);
      });
      const next = [...found.values()].sort((a, b) => a.lng - b.lng);
      setBubbles((previous) => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next));
    };
    const onSource = (event: { sourceId?: string }) => { if (event.sourceId === TEAM_CLUSTER) read(); };
    map.on('sourcedata', onSource);
    map.on('idle', read);
    return () => {
      map.off('sourcedata', onSource);
      map.off('idle', read);
      teamMarkers.forEach((marker) => { marker.getElement().style.visibility = ''; });
      try {
        if (map.getLayer(TEAM_CLUSTER)) map.removeLayer(TEAM_CLUSTER);
        if (map.getSource(TEAM_CLUSTER)) map.removeSource(TEAM_CLUSTER);
      } catch {
        // the style is already gone
      }
    };
  }, [isLoaded, map]);

  useEffect(() => {
    if (!isLoaded || !map) return;
    (map.getSource(TEAM_CLUSTER) as GeoJSONSource | undefined)?.setData(data);
  }, [isLoaded, map, data]);

  const zoomInto = async (bubble: TeamBubble) => {
    if (!map) return;
    const source = map.getSource(TEAM_CLUSTER) as GeoJSONSource | undefined;
    // A bubble's id goes stale when new positions arrive; then two zoom steps do.
    const zoom = (await source?.getClusterExpansionZoom(bubble.id).catch(() => null)) ?? map.getZoom() + 2;
    map.easeTo({ center: [bubble.lng, bubble.lat], zoom });
  };

  return (
    <>
      {bubbles.map((bubble, index) => (
        <MapMarker key={index} longitude={bubble.lng} latitude={bubble.lat} onClick={() => zoomInto(bubble)}>
          <MarkerContent>
            <div
              role="button"
              data-team-bubble
              aria-label={`${bubble.count} người ở gần nhau, bấm để phóng to`}
              className="flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-white bg-blue-600 text-sm font-bold text-white shadow-lg"
            >
              {bubble.count}
            </div>
          </MarkerContent>
        </MapMarker>
      ))}
    </>
  );
}

function InitialFitBoundsController({
  markers,
  isInitialLoading,
}: {
  markers: Record<string, LocationData>;
  isInitialLoading?: boolean;
}) {
  const { map, isLoaded } = useMap();
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!isLoaded || !map || isInitialLoading || done) return;

    const arr = Object.values(markers).filter(
      (m) =>
        m &&
        isValidLatitude(m.latitude) &&
        isValidLongitude(m.longitude) &&
        (Math.abs(m.latitude) >= 1e-6 || Math.abs(m.longitude) >= 1e-6)
    );

    if (arr.length === 0) return;

    const companyLatLng = getCompanyLocation();
    const allCoords: LngLatTuple[] = [
      toLngLat(companyLatLng) || [105.1032723, 9.9786998],
      ...arr.map((m) => [m.longitude, m.latitude] as LngLatTuple),
    ];

    const bounds = calculateLngLatBounds(allCoords);
    if (!bounds) return;

    const reduced = isReducedMotion();
    map.fitBounds(bounds, {
      padding: fitPadding(),
      maxZoom: 16,
      duration: reduced ? 0 : 800,
    });
    setDone(true);
  }, [markers, map, isLoaded, done, isInitialLoading]);

  return null;
}

// ─── Geofences Read-only Layer ──────────────────────────────────────────────
const DashboardGeofencesLayer = memo(function DashboardGeofencesLayer({
  geofences,
}: {
  geofences?: any[];
}) {
  const geoJsonData = useMemo(() => {
    return geofencesToGeoJson(geofences);
  }, [geofences]);

  if (!geoJsonData || geoJsonData.features.length === 0) {
    return null;
  }

  return (
    <MapGeoJSON
      id="fieldpulse-dashboard-geofences"
      data={geoJsonData}
      fillPaint={{
        'fill-color': '#3b82f6',
        'fill-opacity': 0.1,
      }}
      linePaint={{
        'line-color': '#3b82f6',
        'line-width': 2,
        'line-dasharray': [4, 4],
      }}
    />
  );
});

// ─── Segmented Layer Switcher ───────────────────────────────────────────────
function LayerSegmentedToggle({
  mode,
  onModeChange,
}: {
  mode: MapMode;
  onModeChange: (m: MapMode) => void;
}) {
  const MODES: { key: MapMode; icon: React.ElementType; label: string }[] = [
    { key: 'satellite', icon: Satellite, label: 'Vệ tinh' },
    { key: 'hybrid', icon: Layers, label: 'Hybrid' },
    { key: 'streets', icon: MapIcon, label: 'Phố' },
  ];

  return (
    <div className="flex bg-[rgba(8,15,32,0.88)] border border-white/15 rounded-xl overflow-hidden backdrop-blur-md shadow-lg select-none">
      {MODES.map(({ key, icon: Icon, label }, idx) => {
        const isActive = mode === key;
        return (
          <button
            key={key}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onModeChange(key);
            }}
            title={`Chế độ ${label}`}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold transition-all border-none outline-none cursor-pointer ${
              idx > 0 ? 'border-l border-white/10' : ''
            } ${
              isActive
                ? 'bg-blue-600/85 text-white'
                : 'bg-transparent text-slate-300 hover:bg-white/10'
            }`}
          >
            <Icon size={15} aria-hidden="true" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ─── Dashboard Map Controls Overlay ─────────────────────────────────────────
function DashboardMapOverlayControls({
  markers,
  mode,
  onModeChange,
  markerCount,
}: {
  markers: Record<string, LocationData>;
  mode: MapMode;
  onModeChange: (m: MapMode) => void;
  markerCount: number;
}) {
  const { map } = useMap();
  const companyLatLng = getCompanyLocation();
  const companyLngLat = useMemo<LngLatTuple>(() => toLngLat(companyLatLng) || [105.1032723, 9.9786998], [companyLatLng]);

  const goHome = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!map) return;
      const reduced = isReducedMotion();
      map.flyTo({
        center: companyLngLat,
        zoom: 16,
        duration: reduced ? 0 : 800,
      });
    },
    [map, companyLngLat]
  );

  const fitAll = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!map) return;
      const valid = Object.values(markers).filter(
        (m) => m && isValidLatitude(m.latitude) && isValidLongitude(m.longitude)
      );
      if (!valid.length) return;

      const allCoords: LngLatTuple[] = [
        companyLngLat,
        ...valid.map((m) => [m.longitude, m.latitude] as LngLatTuple),
      ];

      const bounds = calculateLngLatBounds(allCoords);
      if (!bounds) return;

      const reduced = isReducedMotion();
      map.fitBounds(bounds, {
        padding: fitPadding(),
        maxZoom: 16,
        duration: reduced ? 0 : 800,
      });
    },
    [map, markers, companyLngLat]
  );

  return (
    <div className="absolute inset-0 pointer-events-none z-10 flex flex-col justify-between p-4 md:p-5">
      {/* ── TOP SECTION ── */}
      <div className="flex justify-between items-start gap-2 relative w-full">
        {/* Top-Left: Segmented Mode Switcher */}
        <div className="pointer-events-auto">
          <LayerSegmentedToggle mode={mode} onModeChange={onModeChange} />
        </div>

        {/* Top-Right: Quick Navigation */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {/* Primary: Về Công ty */}
          <button
            type="button"
            onClick={goHome}
            title="Đưa bản đồ về vị trí công ty"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0a1226]/90 hover:bg-[#1e40af]/90 border border-white/15 text-white text-xs font-bold shadow-lg backdrop-blur-md transition-all active:scale-95"
          >
            <Building2 size={15} strokeWidth={2.5} />
            <span className="hidden sm:inline">Về Công ty</span>
          </button>

          {/* Secondary: Fit all */}
          {markerCount > 0 && (
            <button
              type="button"
              onClick={fitAll}
              title="Hiển thị tất cả nhân viên"
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0a1226]/80 hover:bg-[#1e293b]/90 border border-white/10 text-slate-200 text-xs font-medium shadow-md backdrop-blur-md transition-all active:scale-95"
            >
              <Maximize2 size={13} />
              <span className="hidden sm:inline">Fit tất cả</span>
            </button>
          )}
        </div>
      </div>

      {/* ── BOTTOM SECTION ── */}
      <div className="flex justify-between items-end gap-4 pb-2">
        {/* Bottom-Left: Legend */}
        <div className="pointer-events-auto bg-[rgba(8,15,32,0.88)] border border-white/10 rounded-xl backdrop-blur-md p-3 flex flex-col gap-1.5 shadow-lg select-none calm-map-legend">
          <p className="text-xs font-extrabold text-slate-400 mb-0.5">
            Trạng thái
          </p>
          {[
            { color: '#22c55e', label: 'GPS cập nhật gần đây' },
            { color: '#f59e0b', label: 'Điểm cũ / chờ cập nhật' },
            { color: '#ef4444', label: 'Văn phòng' },
            { color: '#94a3b8', label: 'Chưa có cập nhật' },
          ].map(({ color, label }) => (
            <div key={label} className="flex items-center gap-2">
              <div
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ background: color, boxShadow: `0 0 6px ${color}99` }}
              />
              <span className="text-xs font-medium text-slate-200">{label}</span>
            </div>
          ))}
          {markerCount > 0 && (
            <div className="flex items-center gap-1.5 border-t border-white/10 pt-1.5 mt-0.5">
              <MapPin size={11} className="text-blue-400 flex-shrink-0" />
              <span className="text-xs font-bold text-blue-300">
                {markerCount} nhân viên
              </span>
            </div>
          )}
        </div>

        {/* Bottom-Right: Zoom Controls */}
        <div className="pointer-events-auto flex flex-col gap-1 rounded-xl overflow-hidden border border-white/10 shadow-xl bg-[#162032]/95 backdrop-blur-md">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              map?.zoomIn();
            }}
            className="w-9 h-9 flex items-center justify-center text-slate-200 hover:text-white hover:bg-blue-600/20 active:bg-blue-600/40 text-lg font-bold transition-colors"
            title="Phóng to"
            aria-label="Phóng to"
          >
            +
          </button>
          <div className="w-full h-[1px] bg-white/10" />
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              map?.zoomOut();
            }}
            className="w-9 h-9 flex items-center justify-center text-slate-200 hover:text-white hover:bg-blue-600/20 active:bg-blue-600/40 text-lg font-bold transition-colors"
            title="Thu nhỏ"
            aria-label="Thu nhỏ"
          >
            -
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main MapLibre Dashboard Component ──────────────────────────────────────
const MapLibreDashboard = memo(function MapLibreDashboard({
  markers = {},
  checkins = [],
  isInitialLoading = false,
  selectedEmployeeId = null,
  geofences = [],
  onSwitchToLeaflet,
  onSelectEmployee,
  selectedZoom,
  liveLostMs,
  liveTimeScale,
  onLiveState,
}: MapLibreDashboardProps) {
  const [isWebGLAvailable, setIsWebGLAvailable] = useState<boolean>(true);
  const [mapMode, setMapMode] = useState<MapMode>('satellite');

  useEffect(() => {
    setIsWebGLAvailable(checkWebGLSupport());
  }, []);

  const companyLatLng = getCompanyLocation();
  const companyLngLat = useMemo<LngLatTuple>(
    () => toLngLat(companyLatLng) || [105.1032723, 9.9786998],
    [companyLatLng]
  );

  const markerArray = useMemo(() => {
    return Object.values(markers).filter(
      (m) =>
        m &&
        isValidLatitude(m.latitude) &&
        isValidLongitude(m.longitude) &&
        (Math.abs(m.latitude) >= 1e-6 || Math.abs(m.longitude) >= 1e-6)
    );
  }, [markers]);

  const validCheckins = useMemo(() => {
    return (checkins || []).filter(
      (chk) =>
        chk &&
        isValidLatitude(chk.latitude) &&
        isValidLongitude(chk.longitude) &&
        (Math.abs(chk.latitude) >= 1e-6 || Math.abs(chk.longitude) >= 1e-6)
    );
  }, [checkins]);

  // Compute active map style based on selected mode
  const currentStyles = useMemo(() => {
    if (mapMode === 'satellite') {
      return { light: SATELLITE_STYLE, dark: SATELLITE_STYLE };
    }
    if (mapMode === 'hybrid') {
      return { light: HYBRID_STYLE, dark: HYBRID_STYLE };
    }
    // 'streets': Default CartoDB styles
    return undefined;
  }, [mapMode]);

  if (!isWebGLAvailable) {
    return (
      <div className="relative h-full w-full flex items-center justify-center bg-slate-50 dark:bg-slate-900 p-6 text-center">
        <div className="max-w-md p-6 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700">
          <div className="w-12 h-12 bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 rounded-xl flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-2">
            Trình duyệt không hỗ trợ WebGL
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            MapLibre GL cần phần cứng WebGL để hiển thị đồ họa mượt mà. Vui lòng chuyển sang bản đồ Leaflet tiêu chuẩn.
          </p>
          {onSwitchToLeaflet && (
            <button
              type="button"
              onClick={onSwitchToLeaflet}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all"
            >
              Chuyển về Leaflet
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <Map
        center={companyLngLat}
        zoom={16}
        styles={currentStyles}
        className="h-full w-full"
      >
        {/* Controllers */}
        <InitialFitBoundsController markers={markers} isInitialLoading={isInitialLoading} />
        <FlyToSelectedController markers={markers} selectedId={selectedEmployeeId} zoom={selectedZoom} />
        <TeamClusterLayer markers={markerArray} selectedId={selectedEmployeeId} />
        <DashboardMapOverlayControls
          markers={markers}
          mode={mapMode}
          onModeChange={setMapMode}
          markerCount={markerArray.length}
        />

        {/* Read-only Geofences Layer */}
        <DashboardGeofencesLayer geofences={geofences} />

        {/* Company HQ Marker */}
        <MapMarker longitude={companyLngLat[0]} latitude={companyLngLat[1]}>
          <MarkerContent>
            <OfficeMarker size={46} />
          </MarkerContent>
          <MarkerPopup closeButton>
            <div className="p-2 text-center font-sans text-xs">
              <b className="text-red-600 dark:text-red-400 font-bold block mb-1">📍 Văn phòng</b>
              <span className="text-slate-500 dark:text-slate-400 text-xs">Rạch Giá, An Giang</span>
            </div>
          </MarkerPopup>
        </MapMarker>

        {/* Checkin Markers */}
        {validCheckins.map((chk, idx) => (
          <MapMarker
            key={`checkin-${chk.id || idx}`}
            longitude={chk.longitude}
            latitude={chk.latitude}
          >
            <MarkerContent>
              <div className="relative w-6 h-6 flex items-center justify-center">
                <div className="w-5 h-5 bg-blue-600 rounded-full border-2 border-white shadow-md flex items-center justify-center">
                  <div className="w-1.5 h-1.5 bg-white rounded-full" />
                </div>
              </div>
            </MarkerContent>
            <MarkerPopup closeButton>
              <div className="p-2 text-center font-sans text-xs">
                <b className="text-blue-600 dark:text-blue-400 font-bold block mb-1">📍 Check-in</b>
                <span className="font-bold text-slate-800 dark:text-slate-100 block">
                  {chk.userName || chk.userId}
                </span>
                <span className="text-slate-500 dark:text-slate-400 text-xs block mt-0.5">
                  {new Date(chk.deviceTime).toLocaleTimeString('vi-VN')}
                </span>
              </div>
            </MarkerPopup>
          </MapMarker>
        ))}

        {/* Employee markers (realtime GPS, moved by the live-dot engine; dots only, no lines) */}
        {markerArray.map((marker) => (
          <AnimatedMapLibreEmployeeMarker
            key={marker.userId}
            marker={marker}
            isSelected={marker.userId === selectedEmployeeId}
            onSelect={onSelectEmployee}
            lostMs={liveLostMs}
            timeScale={liveTimeScale}
            onLiveState={onLiveState}
          />
        ))}
      </Map>
    </div>
  );
});

export default MapLibreDashboard;
