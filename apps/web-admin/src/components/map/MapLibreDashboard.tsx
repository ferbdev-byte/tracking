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
  getDistanceMeters,
  isValidLatitude,
  isValidLongitude,
  LngLatTuple,
} from '../../lib/geoUtils';
import { Building2, Maximize2, MapPin, AlertTriangle } from 'lucide-react';
import OfficeMarker from './OfficeMarker';
import type { StyleSpecification } from 'maplibre-gl';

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

// ─── Global Animation Registry for Unmount/Tween Cancellation ───────────────
const globalRafMap = new globalThis.Map<string, number>();

/**
 * Marker Animator Subcomponent:
 * Sits inside <MapMarker> to gain direct access to the MapLibre Marker instance via useMarkerContext.
 * Performs rAF + Lerp position updates directly via marker.setLngLat without causing React re-renders.
 */
function MarkerPositionAnimator({
  userId,
  targetLng,
  targetLat,
  isOffline,
}: {
  userId: string;
  targetLng: number;
  targetLat: number;
  isOffline: boolean;
}) {
  const { marker } = useMarkerContext();
  const currentPosRef = useRef<[number, number]>([targetLng, targetLat]);
  const isAnimatingRef = useRef(false);

  useEffect(() => {
    if (!marker) return;

    // 1. Cancel any in-flight tween for this userId
    const existingRaf = globalRafMap.get(userId);
    if (existingRaf) {
      cancelAnimationFrame(existingRaf);
      globalRafMap.delete(userId);
    }

    // 2. Reduced motion or Offline: Snap directly, no animation
    if (isReducedMotion() || isOffline) {
      marker.setLngLat([targetLng, targetLat]);
      currentPosRef.current = [targetLng, targetLat];
      isAnimatingRef.current = false;
      return;
    }

    const [currLng, currLat] = currentPosRef.current;
    const distMeters = getDistanceMeters(currLat, currLng, targetLat, targetLng);

    // 3. Huge distance (>1000m): Teleport immediately
    if (distMeters > 1000) {
      marker.setLngLat([targetLng, targetLat]);
      currentPosRef.current = [targetLng, targetLat];
      isAnimatingRef.current = false;
      return;
    }

    // 4. Tiny distance (<= 0.5m): Snap and stop
    if (distMeters <= 0.5) {
      marker.setLngLat([targetLng, targetLat]);
      currentPosRef.current = [targetLng, targetLat];
      isAnimatingRef.current = false;
      return;
    }

    // 5. rAF + Lerp smooth tweening
    isAnimatingRef.current = true;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const delta = now - lastTime;
      lastTime = now;

      const [cLng, cLat] = currentPosRef.current;
      const d = getDistanceMeters(cLat, cLng, targetLat, targetLng);

      if (d > 0.5) {
        const lerpFactor = Math.min(delta * 0.003, 1);
        const nextLng = cLng + (targetLng - cLng) * lerpFactor;
        const nextLat = cLat + (targetLat - cLat) * lerpFactor;

        marker.setLngLat([nextLng, nextLat]);
        currentPosRef.current = [nextLng, nextLat];

        const raf = requestAnimationFrame(tick);
        globalRafMap.set(userId, raf);
      } else {
        // Snap to exact target and finish
        marker.setLngLat([targetLng, targetLat]);
        currentPosRef.current = [targetLng, targetLat];
        isAnimatingRef.current = false;
        globalRafMap.delete(userId);
      }
    };

    const initialRaf = requestAnimationFrame(tick);
    globalRafMap.set(userId, initialRaf);

    return () => {
      const r = globalRafMap.get(userId);
      if (r) {
        cancelAnimationFrame(r);
        globalRafMap.delete(userId);
      }
    };
  }, [marker, targetLng, targetLat, userId, isOffline]);

  // Cleanup when marker unmounts
  useEffect(() => {
    return () => {
      const r = globalRafMap.get(userId);
      if (r) {
        cancelAnimationFrame(r);
        globalRafMap.delete(userId);
      }
    };
  }, [userId]);

  return null;
}

/**
 * Animated MapLibre Employee Marker (Memoized by userId and state):
 * Renders pulse ring, avatar badge, and interactive popup.
 */
const AnimatedMapLibreEmployeeMarker = memo(function AnimatedMapLibreEmployeeMarker({
  marker,
  isSelected,
}: {
  marker: LocationData;
  isSelected?: boolean;
}) {
  const initialPos = useMemo<LngLatTuple>(
    () => [marker.longitude, marker.latitude],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const initialText = useMemo(() => {
    return (marker.userName || marker.userId).substring(0, 2).toUpperCase();
  }, [marker.userName, marker.userId]);

  const borderColor = useMemo(() => {
    return getStatusBorderColor(marker.trackingStatus, marker.isLocationStale);
  }, [marker.trackingStatus, marker.isLocationStale]);

  const isLive = marker.trackingStatus === 'LIVE';
  const isStale = marker.isLocationStale || marker.trackingStatus === 'GPS_STALE_HEARTBEAT_RECENT' || marker.trackingStatus === 'BACKGROUND';
  const isOffline = !isLive && !isStale;

  return (
    <MapMarker longitude={initialPos[0]} latitude={initialPos[1]}>
      {/* Position Tween Controller (setLngLat directly without React re-render) */}
      <MarkerPositionAnimator
        userId={marker.userId}
        targetLng={marker.longitude}
        targetLat={marker.latitude}
        isOffline={isOffline}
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
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {marker.department}
                </div>
              )}
            </div>
          </div>

          {/* Status Badge */}
          <div
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider mb-2.5"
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
          <div className="border-t border-slate-100 dark:border-slate-800 pt-2 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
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
            <div className="text-center font-mono text-[10px] text-slate-400 mt-1">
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
}: {
  markers: Record<string, LocationData>;
  selectedId?: string | null;
}) {
  const { map, isLoaded } = useMap();

  useEffect(() => {
    if (!isLoaded || !map || !selectedId) return;
    const m = markers[selectedId];
    if (m && isValidLatitude(m.latitude) && isValidLongitude(m.longitude)) {
      const reduced = isReducedMotion();
      map.flyTo({
        center: [m.longitude, m.latitude],
        zoom: Math.max(map.getZoom(), 16),
        duration: reduced ? 0 : 1000,
      });
    }
  }, [selectedId, markers, isLoaded, map]);

  return null;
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
      padding: { top: 50, bottom: 50, left: 50, right: 50 },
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
  const MODES: { key: MapMode; icon: string; label: string }[] = [
    { key: 'satellite', icon: '🛰', label: 'Vệ tinh' },
    { key: 'hybrid', icon: '🗺', label: 'Hybrid' },
    { key: 'streets', icon: '🚗', label: 'Phố' },
  ];

  return (
    <div className="flex bg-[rgba(8,15,32,0.88)] border border-white/15 rounded-xl overflow-hidden backdrop-blur-md shadow-lg select-none">
      {MODES.map(({ key, icon, label }, idx) => {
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
            <span className="text-sm">{icon}</span>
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
        padding: { top: 50, bottom: 50, left: 50, right: 50 },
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
          <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-0.5">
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
              <span className="text-[11px] font-medium text-slate-200">{label}</span>
            </div>
          ))}
          {markerCount > 0 && (
            <div className="flex items-center gap-1.5 border-t border-white/10 pt-1.5 mt-0.5">
              <MapPin size={11} className="text-blue-400 flex-shrink-0" />
              <span className="text-[11px] font-bold text-blue-300">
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
        <FlyToSelectedController markers={markers} selectedId={selectedEmployeeId} />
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
              <span className="text-slate-500 dark:text-slate-400 text-[11px]">Rạch Giá, An Giang</span>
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
                <span className="text-slate-500 dark:text-slate-400 text-[11px] block mt-0.5">
                  {new Date(chk.deviceTime).toLocaleTimeString('vi-VN')}
                </span>
              </div>
            </MarkerPopup>
          </MapMarker>
        ))}

        {/* Employee Markers (Realtime GPS with rAF+Lerp animation) */}
        {markerArray.map((marker) => (
          <AnimatedMapLibreEmployeeMarker
            key={marker.userId}
            marker={marker}
            isSelected={marker.userId === selectedEmployeeId}
          />
        ))}
      </Map>
    </div>
  );
});

export default MapLibreDashboard;
