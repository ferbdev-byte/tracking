'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Map,
  MapRoute,
  MapMarker,
  MarkerContent,
  MarkerPopup,
  MapControls,
  MapGeoJSON,
  useMap,
} from '@/components/ui/map';
import {
  toLngLat,
  isValidLatitude,
  isValidLongitude,
  calculateLngLatBounds,
  geofencesToGeoJson,
  LngLatTuple,
} from '@/lib/geoUtils';
import { isReducedMotion } from '@/lib/motion';
import { getCompanyLocation } from '@/config/mapConfig';
import { useRouteReplay } from '../../hooks/useRouteReplay';
import { normalizeRoute, splitRoute } from '../../lib/routeTimeline';
import RouteReplayControl from '../RouteReplayControl';
import { Camera, AlertTriangle, RefreshCw } from '@/icons';
import OfficeMarker from './OfficeMarker';
import LiveDotLayer, { LiveStatus } from './LiveDotLayer';
import { showRecordedLine } from '@/lib/liveMotion';
import type { LivePoint } from '@/lib/liveMotion';

export interface LocationRecord {
  id?: string;
  latitude: number;
  longitude: number;
  deviceTime: string;
  speed?: number;
  accuracy?: number;
  batteryLevel?: number;
}

export interface CheckinRecord {
  id: string;
  latitude: number;
  longitude: number;
  deviceTime: string;
  accuracy?: number;
  imageUrl?: string;
  address?: string;
}

export interface MapLibreRouteProps {
  locations?: LocationRecord[];
  checkins?: CheckinRecord[];
  focusedPoint?: { lat: number; lng: number; time?: number } | null;
  routeKey?: string;
  onFitRouteRequest?: number;
  routePoints?: [number, number, number, number | null, number | null][]; // [lat, lng, timeMs, speed, accuracy]
  routeLoading?: boolean;
  routeError?: string | null;
  routeMeta?: { total: number; returned: number; truncated: boolean } | null;
  selectedDate?: string;
  geofences?: any[];
  className?: string;
  onSwitchToLeaflet?: () => void;
  /** B239: points arriving right now for the person on this page. The dot glides between them; leave empty for a past day. */
  livePoints?: LivePoint[];
  /** Demo page only: show "lost signal" sooner than the real 60 s. */
  liveLostMs?: number;
}

const timeLabel = (ms: number) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

const EMPTY_GEOFENCES: any[] = [];
const EMPTY_ROUTE_POINTS: [number, number, number, number | null, number | null][] = [];

/**
 * Hook to detect the real app theme by listening to document.documentElement class
 * and checking localStorage('fp_theme').
 */
function useAppTheme(): 'light' | 'dark' {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    if (document.documentElement.classList.contains('dark')) return 'dark';
    try {
      if (localStorage.getItem('fp_theme') === 'dark') return 'dark';
    } catch {}
    return 'light';
  });

  useEffect(() => {
    const checkTheme = () => {
      const isDark = document.documentElement.classList.contains('dark');
      setTheme(isDark ? 'dark' : 'light');
    };

    checkTheme();

    const observer = new MutationObserver(() => {
      checkTheme();
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => observer.disconnect();
  }, []);

  return theme;
}

/**
 * Check whether WebGL is supported by the client browser
 */
function checkWebGLSupport(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

/**
 * MapViewController: Sub-component inside <Map> to handle fitBounds and focusedPoint.
 */
function MapViewController({
  bounds,
  focusedPoint,
  fitTrigger,
  live,
}: {
  bounds: [[number, number], [number, number]] | null;
  focusedPoint: { lat: number; lng: number } | null;
  fitTrigger?: number;
  live?: boolean; // B239: the camera is with the live dot, so the first automatic fit to the day's route is skipped
}) {
  const { map, isLoaded } = useMap();
  const fitted = useRef<number | null>(null);

  useEffect(() => {
    if (!isLoaded || !map || !focusedPoint) return;
    if (isValidLatitude(focusedPoint.lat) && isValidLongitude(focusedPoint.lng)) {
      const reduced = isReducedMotion();
      map.flyTo({
        center: [focusedPoint.lng, focusedPoint.lat],
        zoom: 16,
        duration: reduced ? 0 : 900,
      });
    }
  }, [focusedPoint, isLoaded, map]);

  useEffect(() => {
    if (!isLoaded || !map || !bounds || fitted.current === fitTrigger) return;
    if (fitted.current === null && (focusedPoint || live)) { fitted.current = fitTrigger ?? 0; return; }
    fitted.current = fitTrigger ?? 0;

    const reduced = isReducedMotion();
    const [[minLng, minLat], [maxLng, maxLat]] = bounds;

    if (minLng === maxLng && minLat === maxLat) {
      map.flyTo({
        center: [minLng, minLat],
        zoom: 15,
        duration: reduced ? 0 : 800,
      });
      return;
    }

    map.fitBounds(
      [
        [minLng, minLat],
        [maxLng, maxLat],
      ],
      {
        padding: { top: 50, bottom: 180, left: 50, right: 50 },
        maxZoom: 16,
        duration: reduced ? 0 : 800,
      }
    );
  }, [bounds, fitTrigger, isLoaded, map, live]);

  return null;
}

/**
 * Static Markers Layer (Memoized): Company, Point A, Point B, Check-in markers, Live GPS marker.
 * Prevents re-rendering static icons during high-frequency replay loop.
 */
const StaticMarkersLayer = memo(function StaticMarkersLayer({
  companyLngLat,
  startPoint,
  endPoint,
  checkins,
  latestLocation,
  hasRoutePoints,
}: {
  companyLngLat: LngLatTuple | null;
  startPoint: { coords: LngLatTuple; time?: string } | null;
  endPoint: { coords: LngLatTuple; time?: string } | null;
  checkins: CheckinRecord[];
  latestLocation: LngLatTuple | null;
  hasRoutePoints: boolean;
}) {
  return (
    <>
      {/* 1. Company Marker */}
      {companyLngLat && (
        <MapMarker longitude={companyLngLat[0]} latitude={companyLngLat[1]}>
          <MarkerContent>
            <OfficeMarker size={38} />
          </MarkerContent>
          <MarkerPopup closeButton>
            <div className="text-xs font-sans">
              <b className="text-red-600 dark:text-red-400 font-bold block mb-0.5">
                Trụ sở công ty
              </b>
              <span className="text-slate-500 dark:text-slate-400">Rạch Giá, An Giang</span>
            </div>
          </MarkerPopup>
        </MapMarker>
      )}

      {/* 2. Start Marker (A) */}
      {startPoint && (
        <MapMarker longitude={startPoint.coords[0]} latitude={startPoint.coords[1]}>
          <MarkerContent>
            <div className="relative w-8 h-8 flex items-center justify-center">
              <div className="w-7 h-7 bg-emerald-600 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white font-black text-xs">
                A
              </div>
            </div>
          </MarkerContent>
          <MarkerPopup closeButton>
            <div className="text-xs font-sans">
              <b className="text-emerald-700 dark:text-emerald-400 font-bold block mb-0.5">
                Điểm xuất phát (A)
              </b>
              {startPoint.time && (
                <span className="text-slate-600 dark:text-slate-300">
                  Thời gian: {startPoint.time}
                </span>
              )}
            </div>
          </MarkerPopup>
        </MapMarker>
      )}

      {/* 3. End Marker (B) */}
      {endPoint && (
        <MapMarker longitude={endPoint.coords[0]} latitude={endPoint.coords[1]}>
          <MarkerContent>
            <div className="relative w-8 h-8 flex items-center justify-center">
              <div className="w-7 h-7 bg-rose-600 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white font-black text-xs">
                B
              </div>
            </div>
          </MarkerContent>
          <MarkerPopup closeButton>
            <div className="text-xs font-sans">
              <b className="text-rose-700 dark:text-rose-400 font-bold block mb-0.5">
                Điểm kết thúc (B)
              </b>
              {endPoint.time && (
                <span className="text-slate-600 dark:text-slate-300">
                  Thời gian: {endPoint.time}
                </span>
              )}
            </div>
          </MarkerPopup>
        </MapMarker>
      )}

      {/* 4. Checkin Markers */}
      {checkins.map((chk, idx) => {
        const pt = toLngLat([chk.latitude, chk.longitude]);
        if (!pt) return null;
        return (
          <MapMarker key={`checkin-${chk.id || idx}`} longitude={pt[0]} latitude={pt[1]}>
            <MarkerContent>
              <div className="relative w-6 h-6 flex items-center justify-center">
                <div className="w-5 h-5 bg-blue-600 rounded-full border-2 border-white shadow-md flex items-center justify-center text-white">
                  <Camera className="w-2.5 h-2.5" />
                </div>
              </div>
            </MarkerContent>
            <MarkerPopup closeButton>
              <div className="text-xs font-sans">
                <b className="text-blue-600 dark:text-blue-400 font-bold block mb-0.5">
                  Check-in
                </b>
                <span className="text-slate-600 dark:text-slate-300 block">
                  {new Date(chk.deviceTime).toLocaleTimeString('vi-VN')}
                </span>
                {chk.address && (
                  <span className="text-slate-500 text-xs block mt-0.5">
                    {chk.address}
                  </span>
                )}
              </div>
            </MarkerPopup>
          </MapMarker>
        );
      })}

      {/* 5. Live Latest GPS Marker (when no replay routePoints available) */}
      {!hasRoutePoints && latestLocation && (
        <MapMarker longitude={latestLocation[0]} latitude={latestLocation[1]}>
          <MarkerContent>
            <div className="relative w-8 h-8 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-2 border-green-500 animate-ping opacity-50" />
              <div className="absolute inset-0 z-10 bg-white rounded-full border-[3px] border-green-500 flex items-center justify-center shadow-md">
                <div className="w-2.5 h-2.5 bg-green-500 rounded-full" />
              </div>
            </div>
          </MarkerContent>
          <MarkerPopup closeButton>
            <div className="text-xs font-sans text-center">
              <b className="text-green-700 dark:text-green-400 font-bold block mb-0.5">
                Vị trí mới nhất
              </b>
              <span className="text-slate-500 dark:text-slate-400 text-xs">
                Tín hiệu GPS trực tiếp
              </span>
            </div>
          </MarkerPopup>
        </MapMarker>
      )}
    </>
  );
});

/**
 * Geofences Layer (Memoized): Renders read-only geofence boundaries via MapGeoJSON.
 */
const GeofencesLayer = memo(function GeofencesLayer({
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
      id="fieldpulse-geofences-layer"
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

export default function MapLibreRoute({
  locations = [],
  checkins = [],
  focusedPoint = null,
  onFitRouteRequest = 0,
  routePoints = EMPTY_ROUTE_POINTS,
  routeLoading = false,
  routeError = null,
  routeMeta = null,
  selectedDate,
  routeKey,
  geofences = EMPTY_GEOFENCES,
  className = '',
  onSwitchToLeaflet,
  livePoints,
  liveLostMs,
}: MapLibreRouteProps) {
  const isLive = !!livePoints && livePoints.length > 0;
  const [liveStatus, setLiveStatus] = useState<LiveStatus | null>(null);
  const [followLive, setFollowLive] = useState(true);
  const stopFollowing = useCallback(() => setFollowLive(false), []);
  // Live view shows only the dot. Using the review dock or picking a timeline point turns on the review of the day's
  // recorded line and lets go of the dot; "Về trực tiếp" hides the line and follows the dot again.
  const [reviewing, setReviewing] = useState(false);
  const review = useCallback(() => { setReviewing(true); setFollowLive(false); }, []);
  const recordedLine = showRecordedLine(isLive, reviewing);
  useEffect(() => { if (focusedPoint) review(); }, [focusedPoint, review]);
  const appTheme = useAppTheme();
  const [isWebGLAvailable, setIsWebGLAvailable] = useState<boolean>(true);

  // Check WebGL support on mount
  useEffect(() => {
    setIsWebGLAvailable(checkWebGLSupport());
  }, []);

  // Company location fallback [lat, lng] -> [lng, lat]
  const companyLatLng = useMemo(() => getCompanyLocation(), []);
  const companyLngLat = useMemo(
    () => toLngLat([companyLatLng[0], companyLatLng[1]]),
    [companyLatLng]
  );

  // Style URL from environment variable if provided
  const customStyles = useMemo(() => {
    const styleUrl = process.env.NEXT_PUBLIC_MAPLIBRE_STYLE_URL;
    if (!styleUrl) return undefined;
    return { light: styleUrl, dark: styleUrl };
  }, []);

  // Filter routePoints strictly ONCE so every vertex in routeCoordinates matches filteredRoutePoints[k]
  const filteredRoutePoints = useMemo(() => {
    if (!routePoints || routePoints.length === 0) return EMPTY_ROUTE_POINTS;
    return routePoints.filter(
      (p): p is [number, number, number, number | null, number | null] =>
        Boolean(
          p &&
            Array.isArray(p) &&
            p.length >= 3 &&
            Number.isFinite(p[0]) &&
            Number.isFinite(p[1]) &&
            isValidLatitude(p[0]) &&
            isValidLongitude(p[1])
        )
    );
  }, [routePoints]);

  // Process route coordinates: strictly [lng, lat]
  const routeCoordinates = useMemo<LngLatTuple[]>(() => {
    if (filteredRoutePoints.length > 0) {
      return filteredRoutePoints.map((p) => [p[1], p[0]] as LngLatTuple);
    }

    if (locations && locations.length > 0) {
      const sorted = [...locations].sort(
        (a, b) => new Date(a.deviceTime).getTime() - new Date(b.deviceTime).getTime()
      );
      const coords: LngLatTuple[] = [];
      for (const l of sorted) {
        if (
          l &&
          Number.isFinite(l.latitude) &&
          Number.isFinite(l.longitude) &&
          isValidLatitude(l.latitude) &&
          isValidLongitude(l.longitude)
        ) {
          coords.push([l.longitude, l.latitude]);
        }
      }
      return coords;
    }

    return [];
  }, [filteredRoutePoints, locations]);

  const validCheckins = useMemo(() => {
    return (checkins || []).filter(
      (c) => c && isValidLatitude(c.latitude) && isValidLongitude(c.longitude)
    );
  }, [checkins]);

  // Overall bounds
  const [fitTriggerCount, setFitTriggerCount] = useState<number>(0);
  const routeBounds = useMemo(() => {
    const allCoords: LngLatTuple[] = [...routeCoordinates];
    for (const chk of validCheckins) {
      const pt = toLngLat([chk.latitude, chk.longitude]);
      if (pt) allCoords.push(pt);
    }
    return calculateLngLatBounds(allCoords);
  }, [routeCoordinates, validCheckins]);

  // Initial center
  const initialCenter = useMemo<LngLatTuple>(() => {
    if (routeCoordinates.length > 0) return routeCoordinates[0];
    if (validCheckins.length > 0) {
      const firstChk = toLngLat([validCheckins[0].latitude, validCheckins[0].longitude]);
      if (firstChk) return firstChk;
    }
    return companyLngLat || [105.1032723, 9.9786998];
  }, [routeCoordinates, validCheckins, companyLngLat]);

  // Start & End points (strictly aligned with filteredRoutePoints)
  const startPoint = useMemo(() => {
    if (routeCoordinates.length === 0) return null;
    const timeStr = filteredRoutePoints[0]?.[2]
      ? new Date(filteredRoutePoints[0][2]).toLocaleTimeString('vi-VN')
      : locations[0]?.deviceTime
      ? new Date(locations[0].deviceTime).toLocaleTimeString('vi-VN')
      : undefined;
    return { coords: routeCoordinates[0], time: timeStr };
  }, [routeCoordinates, filteredRoutePoints, locations]);

  const endPoint = useMemo(() => {
    if (routeCoordinates.length < 2) return null;
    const lastIdx = routeCoordinates.length - 1;
    const timeStr = filteredRoutePoints[lastIdx]?.[2]
      ? new Date(filteredRoutePoints[lastIdx][2]).toLocaleTimeString('vi-VN')
      : locations[locations.length - 1]?.deviceTime
      ? new Date(locations[locations.length - 1].deviceTime).toLocaleTimeString('vi-VN')
      : undefined;
    return { coords: routeCoordinates[lastIdx], time: timeStr };
  }, [routeCoordinates, filteredRoutePoints, locations]);

  // Latest Location fallback for live view
  const latestLocation = useMemo<LngLatTuple | null>(() => {
    if (routeCoordinates.length > 0) {
      return routeCoordinates[routeCoordinates.length - 1];
    }
    if (locations.length > 0) {
      const last = locations[locations.length - 1];
      if (isValidLatitude(last.latitude) && isValidLongitude(last.longitude)) {
        return toLngLat([last.latitude, last.longitude]);
      }
    }
    return null;
  }, [routeCoordinates, locations]);

  const replay = useRouteReplay(filteredRoutePoints, routeKey || selectedDate || '', focusedPoint);
  const hasRoutePoints = replay.points.length > 0;
  const safeIndex = replay.currentIndex;
  const { isPlaying, speed } = replay;
  const currentGpsPoint = replay.points[safeIndex] || null;
  const displaySegments = useMemo(() => {
    const points = hasRoutePoints ? replay.points : normalizeRoute(locations.map(point => [point.latitude, point.longitude, Date.parse(point.deviceTime), null, null]));
    return splitRoute(points);
  }, [replay.points, hasRoutePoints, locations]);

  const segmentCoordinates = useMemo(() => displaySegments.map(segment => segment.map(point => [point[1], point[0]] as LngLatTuple)), [displaySegments]);
  const passedCoordinates = useMemo(() => displaySegments.map(segment => segment.filter(point => point[2] <= (currentGpsPoint?.[2] || 0)).map(point => [point[1], point[0]] as LngLatTuple)), [displaySegments, currentGpsPoint]);

  // Current Point stats
  const currentTimeStr = currentGpsPoint
    ? new Date(currentGpsPoint[2]).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '';
  const speedKmh =
    currentGpsPoint && currentGpsPoint[3] != null
      ? Math.round(Number(currentGpsPoint[3]) * 3.6)
      : 0;
  const accuracyMeters =
    currentGpsPoint && currentGpsPoint[4] != null
      ? Math.round(Number(currentGpsPoint[4]))
      : null;
  const isLowAccuracy = accuracyMeters != null && accuracyMeters > 100;

  // WebGL Unsupported Fallback
  if (!isWebGLAvailable) {
    return (
      <div className="relative h-full w-full flex items-center justify-center bg-slate-50 dark:bg-slate-900 p-6 text-center">
        <div className="max-w-md p-6 bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700">
          <div className="w-12 h-12 bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 rounded-xl flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-2">
            Trình duyệt không hỗ trợ WebGL
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-5 leading-relaxed">
            Bản đồ vector MapLibre yêu cầu tăng tốc phần cứng WebGL. Bạn có thể bật WebGL trong cài đặt trình duyệt hoặc chuyển sang chế độ Leaflet để tiếp tục theo dõi.
          </p>
          {onSwitchToLeaflet && (
            <button
              type="button"
              onClick={onSwitchToLeaflet}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-md transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Chuyển về Leaflet
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative h-full w-full overflow-hidden ${className}`}>
      <Map
        theme={appTheme}
        styles={customStyles}
        center={initialCenter}
        zoom={14}
        className="h-full w-full"
      >
        <MapControls position="top-right" showZoom showCompass showLocate={false} />

        <MapViewController
          bounds={routeBounds}
          focusedPoint={focusedPoint}
          fitTrigger={onFitRouteRequest + fitTriggerCount}
          live={isLive}
        />

        {/* 1. Read-only Geofences Layer */}
        <GeofencesLayer geofences={geofences} />

        {/* Only join consecutive recorded points; never bridge missing GPS intervals. */}
        {recordedLine && segmentCoordinates.map((segment, index) => segment.length > 1 && <MapRoute key={`segment-${index}`} id={`fieldpulse-segment-${index}`} coordinates={segment} color="#64748b" width={4} opacity={0.45} />)}
        {recordedLine && hasRoutePoints && passedCoordinates.map((passed, index) => {
          return passed.length > 1 ? <MapRoute key={`passed-${index}`} id={`fieldpulse-passed-${index}`} coordinates={passed} color="#2563eb" width={5} opacity={0.95} /> : null;
        })}
        {recordedLine && currentGpsPoint && !replay.isGap && <MapMarker longitude={currentGpsPoint[1]} latitude={currentGpsPoint[0]}><MarkerContent><div className="h-5 w-5 rounded-full border-[3px] border-white bg-blue-600 shadow-lg" /></MarkerContent><MarkerPopup><p className="text-sm font-semibold">Ghi nhận lúc {currentTimeStr}</p><p className="text-xs">Sai số: {accuracyMeters == null ? 'Chưa có' : `±${accuracyMeters} m`}</p></MarkerPopup></MapMarker>}

        {isLive && <LiveDotLayer points={livePoints!} lostMs={liveLostMs} follow={followLive} onStatus={setLiveStatus} onUserDrag={stopFollowing} />}

        {/* 3. Static Markers Layer (Memoized) */}
        <StaticMarkersLayer
          companyLngLat={companyLngLat}
          startPoint={startPoint}
          endPoint={isLive ? null : endPoint}
          checkins={validCheckins}
          latestLocation={latestLocation}
          hasRoutePoints={hasRoutePoints}
        />
      </Map>

      {/* Legend inside map (Top Right corner) */}
      <div className="absolute top-4 left-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur p-2.5 rounded-xl shadow-lg z-10 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-500 dark:text-slate-400 flex flex-col gap-1.5 select-none pointer-events-auto">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-white" />
          <span>BẮT ĐẦU</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-rose-500 border border-white" />
          <span>GHI NHẬN CUỐI</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-blue-500 border border-white" />
          <span>CHECK-IN</span>
        </div>
        {recordedLine && (
          <div className="flex items-center gap-2">
            <div className="w-4 h-1 bg-blue-600 rounded" />
            <span>ĐÃ ĐI QUA</span>
          </div>
        )}
      </div>

      {isLive && liveStatus && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 select-none" aria-live="polite">
          <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur px-3 py-2 rounded-xl shadow-lg border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${liveStatus.lost ? 'bg-slate-400' : 'bg-blue-600'}`} />
            {liveStatus.lost
              ? `Mất tín hiệu lúc ${timeLabel(liveStatus.lastT)}`
              : liveStatus.standingSince !== null
              ? `Dừng từ ${timeLabel(liveStatus.standingSince)}`
              : liveStatus.speedKmh > 0
              ? `Đang đi · ${liveStatus.speedKmh} km/h`
              : 'Đứng yên'}
          </div>
          {(reviewing || !followLive) && (
            <button type="button" onClick={() => { if (isPlaying) replay.toggle(); setReviewing(false); setFollowLive(true); }} className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-xl shadow-lg text-sm font-semibold">
              {reviewing ? 'Về trực tiếp' : 'Bám theo'}
            </button>
          )}
        </div>
      )}

      {/* 4. Floating Route Replay Control Dock (outside Map container to prevent event capturing) */}
      <RouteReplayControl
        routePoints={replay.points}
        currentIndex={safeIndex}
        isPlaying={isPlaying}
        speed={speed}
        missingInterval={replay.isGap}
        currentTime={replay.time}
        onTimeChange={time => { review(); replay.seek(time); }}
        onTogglePlay={() => { review(); replay.toggle(); }}
        onSpeedChange={replay.setSpeed}
        onReset={replay.reset}
        onFitRoute={() => { review(); setFitTriggerCount((c) => c + 1); }}
        loading={routeLoading}
        error={routeError}
        truncated={routeMeta?.truncated}
        selectedDate={selectedDate}
      />
    </div>
  );
}
