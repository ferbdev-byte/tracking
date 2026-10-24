'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Map,
  MapRoute,
  RouteProgress,
  RouteMarker,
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
  calculateCumulativeDistances,
  indexToDistanceFraction,
  geofencesToGeoJson,
  LngLatTuple,
} from '@/lib/geoUtils';
import { isReducedMotion } from '@/lib/motion';
import { getCompanyLocation } from '@/config/mapConfig';
import RouteReplayControl from '../RouteReplayControl';
import { Building2, Camera, AlertTriangle, RefreshCw } from 'lucide-react';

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
  focusedPoint?: { lat: number; lng: number } | null;
  onFitRouteRequest?: number;
  routePoints?: [number, number, number, number | null, number | null][]; // [lat, lng, timeMs, speed, accuracy]
  routeLoading?: boolean;
  routeError?: string | null;
  routeMeta?: { total: number; returned: number; truncated: boolean } | null;
  selectedDate?: string;
  geofences?: any[];
  className?: string;
  onSwitchToLeaflet?: () => void;
}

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
}: {
  bounds: [[number, number], [number, number]] | null;
  focusedPoint: { lat: number; lng: number } | null;
  fitTrigger?: number;
}) {
  const { map, isLoaded } = useMap();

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
    if (!isLoaded || !map || !bounds) return;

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
        padding: { top: 60, bottom: 60, left: 60, right: 60 },
        maxZoom: 16,
        duration: reduced ? 0 : 800,
      }
    );
  }, [bounds, fitTrigger, isLoaded, map]);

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
            <div className="relative w-8 h-8 flex items-center justify-center">
              <div className="w-7 h-7 bg-white dark:bg-slate-900 rounded-full border-2 border-red-500 shadow-md flex items-center justify-center text-red-500">
                <Building2 className="w-4 h-4" />
              </div>
            </div>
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
                  <span className="text-slate-500 text-[11px] block mt-0.5">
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
              <span className="text-slate-500 dark:text-slate-400 text-[11px]">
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
  geofences = EMPTY_GEOFENCES,
  className = '',
  onSwitchToLeaflet,
}: MapLibreRouteProps) {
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

  // Cumulative distances calculation matching map.tsx equirectangular formula
  const cumulativeDistances = useMemo(() => {
    return calculateCumulativeDistances(routeCoordinates);
  }, [routeCoordinates]);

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

  // =========================================================================
  // REPLAY PLAYBACK STATE & CONTROLLER
  // =========================================================================
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4 | 8>(1);

  // Reset index when filteredRoutePoints change
  useEffect(() => {
    setCurrentIndex(0);
    setIsPlaying(false);
  }, [filteredRoutePoints]);

  const hasRoutePoints = filteredRoutePoints.length > 0;
  const safeIndex = hasRoutePoints
    ? Math.min(Math.max(0, currentIndex), filteredRoutePoints.length - 1)
    : 0;

  // Real GPS point data at safeIndex (NO interpolation for real data integrity)
  const currentGpsPoint = hasRoutePoints ? filteredRoutePoints[safeIndex] : null;

  // Real distance fraction calculated from cumulative distances along vertices
  const replayProgressFraction = useMemo(() => {
    if (!hasRoutePoints || routeCoordinates.length < 2) return 0;
    return indexToDistanceFraction(
      safeIndex,
      cumulativeDistances.cumulative,
      cumulativeDistances.total
    );
  }, [hasRoutePoints, routeCoordinates.length, safeIndex, cumulativeDistances]);

  // Animation frame replay loop with prefers-reduced-motion honor
  const animFrameRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const accumulatedProgressRef = useRef<number>(0);

  useEffect(() => {
    // If reduced motion is preferred, disable continuous animation loop
    if (isReducedMotion()) {
      if (isPlaying) setIsPlaying(false);
      return;
    }

    if (!isPlaying || filteredRoutePoints.length <= 1) {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      return;
    }

    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const deltaMs = now - lastTimeRef.current;
      lastTimeRef.current = now;

      // Base playback speed: 12 points per second at 1x
      const pointsPerSecond = 12 * speed;
      accumulatedProgressRef.current += (deltaMs / 1000) * pointsPerSecond;

      if (accumulatedProgressRef.current >= 1) {
        const steps = Math.floor(accumulatedProgressRef.current);
        accumulatedProgressRef.current -= steps;

        setCurrentIndex((prev) => {
          const next = prev + steps;
          if (next >= filteredRoutePoints.length - 1) {
            setIsPlaying(false);
            return filteredRoutePoints.length - 1;
          }
          return next;
        });
      }

      animFrameRef.current = requestAnimationFrame(tick);
    };

    animFrameRef.current = requestAnimationFrame(tick);

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [isPlaying, speed, filteredRoutePoints]);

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
        />

        {/* 1. Read-only Geofences Layer */}
        <GeofencesLayer geofences={geofences} />

        {/* 2. Route Polylines (Two-layer: Muted background + Traveled highlight) */}
        {routeCoordinates.length > 1 && (
          hasRoutePoints ? (
            /* Dual-layer Polyline with Replay Moving Marker */
            <MapRoute
              id="fieldpulse-main-route"
              coordinates={routeCoordinates}
              color="#64748b"
              width={4}
              opacity={0.35}
              dashArray={[6, 6]}
              progress={replayProgressFraction}
            >
              {/* Highlighted Traveled Line */}
              <RouteProgress color="#2563eb" width={5} opacity={0.95} />

              {/* Moving Marker at current progress */}
              {currentGpsPoint && (
                <RouteMarker at="progress">
                  <MarkerContent>
                    <div
                      className={`relative w-9 h-9 flex items-center justify-center ${
                        isLowAccuracy ? 'opacity-70' : 'opacity-100'
                      }`}
                    >
                      <div
                        className={`absolute inset-0 rounded-full ${
                          isLowAccuracy ? 'bg-amber-400' : 'bg-blue-500'
                        } animate-ping opacity-50`}
                      />
                      <div
                        className={`absolute inset-0 z-10 ${
                          isLowAccuracy
                            ? 'bg-amber-500 border-amber-200'
                            : 'bg-blue-600 border-white'
                        } rounded-full border-[3px] shadow-xl flex items-center justify-center text-white`}
                      >
                        <div className="w-2.5 h-2.5 bg-white rounded-full" />
                      </div>
                    </div>
                  </MarkerContent>
                  <MarkerPopup closeButton>
                    <div className="text-xs font-sans text-center">
                      <b className="text-blue-700 dark:text-blue-400 block font-bold mb-1">
                        Thời gian thực tế
                      </b>
                      <span className="font-mono text-slate-800 dark:text-slate-100 font-bold block mb-1">
                        {currentTimeStr}
                      </span>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                        <p>Vận tốc: {speedKmh} km/h</p>
                        <p className={isLowAccuracy ? 'text-amber-600 font-bold' : ''}>
                          Sai số: ±{accuracyMeters != null ? accuracyMeters : '—'}m{' '}
                          {isLowAccuracy && '(Kém)'}
                        </p>
                      </div>
                    </div>
                  </MarkerPopup>
                </RouteMarker>
              )}
            </MapRoute>
          ) : (
            /* Static fallback route when no routePoints */
            <MapRoute
              id="fieldpulse-fallback-route"
              coordinates={routeCoordinates}
              color="#3b82f6"
              width={4}
              opacity={0.8}
              dashArray={[10, 10]}
            />
          )
        )}

        {/* 3. Static Markers Layer (Memoized) */}
        <StaticMarkersLayer
          companyLngLat={companyLngLat}
          startPoint={startPoint}
          endPoint={endPoint}
          checkins={validCheckins}
          latestLocation={latestLocation}
          hasRoutePoints={hasRoutePoints}
        />
      </Map>

      {/* Legend inside map (Top Right corner) */}
      <div className="absolute top-4 right-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur p-2.5 rounded-xl shadow-lg z-10 border border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex flex-col gap-1.5 select-none pointer-events-auto">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-white" />
          <span>XUẤT PHÁT (A)</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-rose-500 border border-white" />
          <span>KẾT THÚC (B)</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-blue-500 border border-white" />
          <span>CHECK-IN</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-1 bg-blue-600 rounded" />
          <span>ĐÃ ĐI QUA</span>
        </div>
      </div>

      {/* 4. Floating Route Replay Control Dock (outside Map container to prevent event capturing) */}
      <RouteReplayControl
        routePoints={filteredRoutePoints}
        currentIndex={safeIndex}
        isPlaying={isPlaying}
        speed={speed}
        onIndexChange={(idx) => setCurrentIndex(idx)}
        onTogglePlay={() => {
          // If reduced motion is requested, do not autoplay continuous loop
          if (isReducedMotion()) {
            return;
          }
          if (safeIndex >= filteredRoutePoints.length - 1) {
            setCurrentIndex(0);
          }
          setIsPlaying((prev) => !prev);
        }}
        onSpeedChange={(s) => setSpeed(s)}
        onReset={() => {
          setIsPlaying(false);
          setCurrentIndex(0);
        }}
        onFitRoute={() => setFitTriggerCount((c) => c + 1)}
        loading={routeLoading}
        error={routeError}
        truncated={routeMeta?.truncated}
        selectedDate={selectedDate}
      />
    </div>
  );
}
