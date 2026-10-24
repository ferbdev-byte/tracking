'use client';

import { MapContainer, TileLayer, Marker, Popup, useMap, Polyline, Circle, Polygon, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef, useState, useMemo } from 'react';
import { getCompanyLocation } from '../config/mapConfig';
import RouteReplayControl from './RouteReplayControl';
import { isValidLatitude, isValidLongitude, Geofence } from '../lib/geoUtils';

// Modern Check-in Icon
const checkinIcon = L.divIcon({
  className: 'custom-checkin-marker bg-transparent border-none',
  html: `
    <div class="relative w-6 h-6">
      <div class="absolute inset-0 bg-blue-500 rounded-full border-2 border-white shadow-md flex items-center justify-center">
        <div class="w-2 h-2 bg-white rounded-full"></div>
      </div>
    </div>
  `,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
  popupAnchor: [0, -12],
});

// Modern Latest GPS Icon (for real-time fallback)
const currentGpsIcon = L.divIcon({
  className: 'custom-current-gps-marker bg-transparent border-none',
  html: `
    <div class="relative w-8 h-8">
      <div class="absolute inset-0 rounded-full border-2 border-green-500 animate-ping opacity-50"></div>
      <div class="absolute inset-0 z-10 bg-white rounded-full border-[3px] border-green-500 flex items-center justify-center shadow-md">
        <div class="w-2.5 h-2.5 bg-green-500 rounded-full"></div>
      </div>
    </div>
  `,
  iconSize: [32, 32],
  iconAnchor: [16, 16],
  popupAnchor: [0, -16],
});

// Replay Start Marker (A in Green)
const startIcon = L.divIcon({
  className: 'custom-start-marker bg-transparent border-none',
  html: `
    <div class="relative w-8 h-8 flex items-center justify-center">
      <div class="w-7 h-7 bg-emerald-600 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white font-black text-xs">
        A
      </div>
    </div>
  `,
  iconSize: [32, 32],
  iconAnchor: [16, 16],
  popupAnchor: [0, -16],
});

// Replay End Marker (B in Rose)
const endIcon = L.divIcon({
  className: 'custom-end-marker bg-transparent border-none',
  html: `
    <div class="relative w-8 h-8 flex items-center justify-center">
      <div class="w-7 h-7 bg-rose-600 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white font-black text-xs">
        B
      </div>
    </div>
  `,
  iconSize: [32, 32],
  iconAnchor: [16, 16],
  popupAnchor: [0, -16],
});

// Replay Moving Marker Icon (with low accuracy support)
const createMovingIcon = (isLowAccuracy: boolean) => L.divIcon({
  className: 'custom-replay-moving-marker bg-transparent border-none',
  html: `
    <div class="relative w-9 h-9 flex items-center justify-center ${isLowAccuracy ? 'opacity-60' : 'opacity-100'}">
      <div class="absolute inset-0 rounded-full ${isLowAccuracy ? 'bg-amber-400' : 'bg-blue-500'} animate-ping opacity-50"></div>
      <div class="absolute inset-0 z-10 ${isLowAccuracy ? 'bg-amber-500 border-amber-200' : 'bg-blue-600 border-white'} rounded-full border-[3px] shadow-xl flex items-center justify-center text-white">
        <div class="w-2.5 h-2.5 bg-white rounded-full"></div>
      </div>
    </div>
  `,
  iconSize: [36, 36],
  iconAnchor: [18, 18],
  popupAnchor: [0, -18],
});

function AnimatedCurrentMarker({ location }: { location: Location }) {
  const markerRef = useRef<L.Marker>(null);
  const [initialPos] = useState<[number, number]>([location.latitude, location.longitude]);
  const targetPosRef = useRef<[number, number]>([location.latitude, location.longitude]);
  const isAnimatingRef = useRef<boolean>(false);
  const animationFrameRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!markerRef.current) return;
    const leafletMarker = markerRef.current;
    targetPosRef.current = [location.latitude, location.longitude];
    
    if (!isAnimatingRef.current) {
      isAnimatingRef.current = true;
      let lastTime = performance.now();

      const animate = (time: number) => {
        const delta = time - lastTime;
        lastTime = time;

        const currentPos = leafletMarker.getLatLng();
        const target = targetPosRef.current;
        const dist = currentPos.distanceTo(L.latLng(target));

        if (dist > 0.5) {
          if (dist > 1000) {
            leafletMarker.setLatLng(target);
          } else {
            const lerpFactor = Math.min(delta * 0.003, 1);
            const lat = currentPos.lat + (target[0] - currentPos.lat) * lerpFactor;
            const lng = currentPos.lng + (target[1] - currentPos.lng) * lerpFactor;
            leafletMarker.setLatLng([lat, lng]);
          }
        }

        animationFrameRef.current = requestAnimationFrame(animate);
      };

      animationFrameRef.current = requestAnimationFrame(animate);
    }
  }, [location.latitude, location.longitude]);

  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, []);

  return (
    <Marker 
      ref={markerRef}
      position={initialPos} 
      icon={currentGpsIcon}
      zIndexOffset={1000}
    >
      <Popup>
        <div style={{ textAlign: 'center', fontSize: 13, padding: '8px 4px', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
          <b style={{ color: '#f0f4ff', fontSize: 13, display: 'block', marginBottom: 4 }}>Vị trí hiện tại</b>
          <span style={{ color: 'rgba(240,244,255,0.75)', fontSize: 11 }}>Cập nhật: {new Date(location.deviceTime).toLocaleTimeString('vi-VN')}</span>
        </div>
      </Popup>
    </Marker>
  );
}

const companyIcon = L.divIcon({
  className: 'custom-company-marker bg-transparent border-none',
  html: `
    <div class="relative w-8 h-8">
      <div class="absolute inset-0 z-10 bg-white rounded-full border-[3px] border-red-500 flex items-center justify-center shadow-md text-red-500">
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M9 8h1"/><path d="M9 12h1"/><path d="M9 16h1"/><path d="M14 8h1"/><path d="M14 12h1"/><path d="M14 16h1"/><path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16"/></svg>
      </div>
    </div>
  `,
  iconSize: [32, 32],
  iconAnchor: [16, 16],
  popupAnchor: [0, -16],
});

export interface Location {
  latitude: number;
  longitude: number;
  deviceTime: string;
  accuracy?: number;
}

export interface Checkin {
  id: string;
  latitude: number;
  longitude: number;
  deviceTime: string;
  accuracy?: number;
}

export interface HistoryMapProps {
  locations: Location[];
  checkins: Checkin[];
  focusedPoint: { lat: number; lng: number } | null;
  onFitRouteRequest: number; // Increment to trigger fitBounds
  routePoints?: [number, number, number, number | null, number | null][]; // [lat, lng, timeMs, speed, accuracy]
  routeLoading?: boolean;
  routeError?: string | null;
  routeMeta?: { total: number; returned: number; truncated: boolean } | null;
  selectedDate?: string;
  geofences?: any[];
}

function MapController({ 
  locations, 
  checkins, 
  routePoints,
  focusedPoint, 
  onFitRouteRequest,
  fitRouteTrigger
}: HistoryMapProps & { fitRouteTrigger: number }) {
  const map = useMap();

  useEffect(() => {
    if (focusedPoint) {
      map.flyTo([focusedPoint.lat, focusedPoint.lng], 16, { animate: true, duration: 1 });
    }
  }, [focusedPoint, map]);

  useEffect(() => {
    if (routePoints && routePoints.length > 0) {
      const bounds = L.latLngBounds(routePoints.map(p => [p[0], p[1]]));
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 17 });
      return;
    }

    if (onFitRouteRequest > 0) {
      const allPoints: [number, number][] = [];
      locations.forEach(l => {
        if (l.latitude && l.longitude) allPoints.push([l.latitude, l.longitude]);
      });
      checkins.forEach(c => {
        if (c.latitude && c.longitude) allPoints.push([c.latitude, c.longitude]);
      });

      if (allPoints.length > 0) {
        const bounds = L.latLngBounds(allPoints);
        map.fitBounds(bounds, { padding: [50, 50] });
      }
    }
  }, [onFitRouteRequest, fitRouteTrigger, routePoints, locations, checkins, map]);

  return null;
}

export default function HistoryMap(props: HistoryMapProps) {
  const { locations, checkins, routePoints = [], routeLoading = false, routeError = null, routeMeta = null, selectedDate, geofences = [] } = props;
  
  const center = getCompanyLocation();

  // Internal Replay Playback State (completely isolated, won't re-render parent page)
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4 | 8>(1);
  const [fitRouteTrigger, setFitRouteTrigger] = useState(0);

  // Robust parsing of read-only geofences (supports both Polygon and Circle)
  const parsedGeofences = useMemo(() => {
    return (geofences || []).filter(gf => gf && gf.isActive !== false).map(gf => {
      let positions: [number, number][] = [];
      if (gf.polygon) {
        let rawCoords = gf.polygon;
        if (rawCoords.coordinates && Array.isArray(rawCoords.coordinates[0])) {
          rawCoords = rawCoords.coordinates[0];
        }
        if (Array.isArray(rawCoords)) {
          positions = rawCoords.map((pt: any) => {
            if (!Array.isArray(pt) || pt.length < 2) return null;
            const [a, b] = pt;
            if (isValidLatitude(a) && isValidLongitude(b)) return [a, b] as [number, number];
            if (isValidLongitude(a) && isValidLatitude(b)) return [b, a] as [number, number];
            return null;
          }).filter((p): p is [number, number] => p !== null);
        }
      }
      return {
        id: gf.id,
        name: gf.name || 'Vùng địa lý',
        positions,
        center: (gf.centerLat != null && gf.centerLng != null) ? [gf.centerLat, gf.centerLng] as [number, number] : null,
        radius: gf.radius || null,
      };
    }).filter(g => g.positions.length >= 3 || (g.center && g.radius));
  }, [geofences]);

  // Reset index when routePoints change (new date or user selected)
  useEffect(() => {
    setCurrentIndex(0);
    setIsPlaying(false);
  }, [routePoints]);

  // Animation frame replay loop with proper cleanup
  const animFrameRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const accumulatedProgressRef = useRef<number>(0);

  useEffect(() => {
    if (!isPlaying || !routePoints || routePoints.length <= 1) {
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
          if (next >= routePoints.length - 1) {
            setIsPlaying(false);
            return routePoints.length - 1;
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
  }, [isPlaying, speed, routePoints]);

  const hasRoutePoints = routePoints && routePoints.length > 0;
  const safeIndex = hasRoutePoints ? Math.min(Math.max(0, currentIndex), routePoints.length - 1) : 0;
  const currentPoint = hasRoutePoints ? routePoints[safeIndex] : null;

  // Polyline positions
  const allRoutePositions: [number, number][] = hasRoutePoints 
    ? routePoints.map(p => [p[0], p[1]])
    : [];
  const passedRoutePositions: [number, number][] = hasRoutePoints
    ? routePoints.slice(0, safeIndex + 1).map(p => [p[0], p[1]])
    : [];

  // Low accuracy check for current point
  const isLowAccuracy = currentPoint && currentPoint[4] != null && currentPoint[4] > 100;

  // Fallback locations when no routePoints
  const validLocations = locations.filter(l => l.latitude != null && l.longitude != null && !isNaN(l.latitude) && !isNaN(l.longitude));
  const fallbackPositions: [number, number][] = validLocations.map(l => [l.latitude, l.longitude]);
  const latestLocation = validLocations.length > 0 ? validLocations[validLocations.length - 1] : null;

  return (
    <div className="relative h-full w-full overflow-hidden">
      <MapContainer center={center} zoom={13} style={{ height: '100%', width: '100%', zIndex: 0 }}>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; OpenStreetMap'
        />
        
        <MapController {...props} fitRouteTrigger={fitRouteTrigger} />

        {/* Company Marker */}
        <Marker position={center} icon={companyIcon}>
          <Popup>
            <div className="text-center font-sans">
              <b className="text-slate-800">Công ty</b><br/>
              <span className="text-slate-600 text-xs">Rạch Giá, An Giang</span>
            </div>
          </Popup>
        </Marker>

        {/* Read-only Geofences Layer */}
        {parsedGeofences.map(gf => {
          if (gf.positions.length >= 3) {
            return (
              <Polygon
                key={`gf-${gf.id}`}
                positions={gf.positions}
                pathOptions={{
                  color: '#3b82f6',
                  weight: 2,
                  opacity: 0.8,
                  fillColor: '#3b82f6',
                  fillOpacity: 0.15,
                  dashArray: '5, 5',
                }}
              >
                <Tooltip sticky>
                  <span className="font-bold text-xs">{gf.name}</span>
                </Tooltip>
              </Polygon>
            );
          }
          if (gf.center && gf.radius) {
            return (
              <Circle
                key={`gf-${gf.id}`}
                center={gf.center}
                radius={gf.radius}
                pathOptions={{
                  color: '#3b82f6',
                  weight: 2,
                  opacity: 0.8,
                  fillColor: '#3b82f6',
                  fillOpacity: 0.15,
                  dashArray: '5, 5',
                }}
              >
                <Tooltip sticky>
                  <span className="font-bold text-xs">{gf.name}</span>
                </Tooltip>
              </Circle>
            );
          }
          return null;
        })}

        {/* Checkin Markers */}
        {checkins.map((chk, idx) => (
          chk.latitude && chk.longitude ? (
            <Marker 
              key={`checkin-${chk.id || idx}`} 
              position={[chk.latitude, chk.longitude]} 
              icon={checkinIcon}
            >
              <Popup>
                <div className="text-xs font-sans">
                  <b className="text-blue-600 font-bold block mb-0.5">Check-in</b>
                  <span className="text-slate-600 font-medium">{new Date(chk.deviceTime).toLocaleTimeString('vi-VN')}</span>
                </div>
              </Popup>
            </Marker>
          ) : null
        ))}

        {/* --- REPLAY LAYERS (When routePoints available) --- */}
        {hasRoutePoints ? (
          <>
            {/* 1. Base Polyline (Whole route - muted/dashed) */}
            {allRoutePositions.length > 1 && (
              <Polyline 
                positions={allRoutePositions} 
                pathOptions={{ 
                  color: '#64748b', 
                  weight: 4, 
                  opacity: 0.35, 
                  lineJoin: 'round', 
                  lineCap: 'round', 
                  dashArray: '6, 6' 
                }} 
              />
            )}

            {/* 2. Passed Polyline (Travelled so far - bright blue) */}
            {passedRoutePositions.length > 1 && (
              <Polyline 
                positions={passedRoutePositions} 
                pathOptions={{ 
                  color: '#2563eb', 
                  weight: 5, 
                  opacity: 0.95, 
                  lineJoin: 'round', 
                  lineCap: 'round' 
                }} 
              />
            )}

            {/* 3. Start Marker (A) */}
            <Marker 
              position={[routePoints[0][0], routePoints[0][1]]} 
              icon={startIcon}
            >
              <Popup>
                <div className="text-xs font-sans">
                  <b className="text-emerald-700 font-bold block mb-0.5">Điểm xuất phát (A)</b>
                  <span className="text-slate-600">
                    {new Date(routePoints[0][2]).toLocaleTimeString('vi-VN')}
                  </span>
                </div>
              </Popup>
            </Marker>

            {/* 4. End Marker (B) */}
            <Marker 
              position={[routePoints[routePoints.length - 1][0], routePoints[routePoints.length - 1][1]]} 
              icon={endIcon}
            >
              <Popup>
                <div className="text-xs font-sans">
                  <b className="text-rose-700 font-bold block mb-0.5">Điểm kết thúc (B)</b>
                  <span className="text-slate-600">
                    {new Date(routePoints[routePoints.length - 1][2]).toLocaleTimeString('vi-VN')}
                  </span>
                </div>
              </Popup>
            </Marker>

            {/* 5. Moving Marker (Exactly 1 single moving marker) */}
            {currentPoint && (
              <>
                <Marker 
                  position={[currentPoint[0], currentPoint[1]]} 
                  icon={createMovingIcon(!!isLowAccuracy)} 
                  zIndexOffset={2000}
                >
                  <Popup>
                    <div className="text-xs font-sans text-center">
                      <b className="text-blue-700 block font-bold mb-1">Thời gian thực tế</b>
                      <span className="font-mono text-slate-800 font-bold block mb-1">
                        {new Date(currentPoint[2]).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                      <div className="text-[11px] text-slate-500 space-y-0.5">
                        <p>Vận tốc: {currentPoint[3] != null ? `${Math.round(currentPoint[3] * 3.6)} km/h` : '0 km/h'}</p>
                        <p className={isLowAccuracy ? 'text-amber-600 font-bold' : ''}>
                          Sai số: ±{currentPoint[4] != null ? Math.round(currentPoint[4]) : '—'}m {isLowAccuracy && '(Kém)'}
                        </p>
                      </div>
                    </div>
                  </Popup>
                </Marker>

                {/* Show accuracy radius if accuracy is low (>100m) */}
                {isLowAccuracy && currentPoint[4] != null && (
                  <Circle
                    center={[currentPoint[0], currentPoint[1]]}
                    radius={currentPoint[4]}
                    pathOptions={{
                      color: '#f59e0b',
                      fillColor: '#f59e0b',
                      fillOpacity: 0.15,
                      weight: 1.5,
                      dashArray: '4, 4'
                    }}
                  />
                )}
              </>
            )}
          </>
        ) : (
          /* Fallback static display if no routePoints available */
          <>
            {latestLocation && (
              <AnimatedCurrentMarker location={latestLocation} />
            )}
            {fallbackPositions.length > 1 && (
              <Polyline 
                positions={fallbackPositions} 
                pathOptions={{ color: '#3b82f6', weight: 4, opacity: 0.8, lineJoin: 'round', lineCap: 'round', dashArray: '10, 10' }} 
              />
            )}
          </>
        )}

        {/* Legend inside map (Top Right corner) */}
        <div className="absolute top-4 right-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur p-2.5 rounded-xl shadow-lg z-[1000] border border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex flex-col gap-1.5 select-none pointer-events-auto">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-white"></div>
            <span>XUẤT PHÁT (A)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-rose-500 border border-white"></div>
            <span>KẾT THÚC (B)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-blue-500 border border-white"></div>
            <span>CHECK-IN</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-1 bg-blue-600 rounded"></div>
            <span>ĐÃ ĐI QUA</span>
          </div>
        </div>
      </MapContainer>

      {/* Floating Route Replay Control Dock (outside MapContainer to prevent event capturing) */}
      <RouteReplayControl
        routePoints={routePoints}
        currentIndex={currentIndex}
        isPlaying={isPlaying}
        speed={speed}
        onIndexChange={(idx) => setCurrentIndex(idx)}
        onTogglePlay={() => {
          if (currentIndex >= routePoints.length - 1) {
            setCurrentIndex(0);
          }
          setIsPlaying(prev => !prev);
        }}
        onSpeedChange={(s) => setSpeed(s)}
        onReset={() => {
          setIsPlaying(false);
          setCurrentIndex(0);
        }}
        onFitRoute={() => setFitRouteTrigger(t => t + 1)}
        loading={routeLoading}
        error={routeError}
        truncated={routeMeta?.truncated}
        selectedDate={selectedDate}
      />
    </div>
  );
}
