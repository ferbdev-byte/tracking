'use client';

import { MapContainer, TileLayer, Marker, Popup, useMap, Polyline } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { getCompanyLocation } from '../config/mapConfig';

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

// Modern Latest GPS Icon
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

function AnimatedCurrentMarker({ location }: { location: Location }) {
  const markerRef = useRef<L.Marker>(null);
  
  // Store initial position so React Leaflet doesn't force DOM updates on prop changes
  const [initialPos] = useState<[number, number]>([location.latitude, location.longitude]);
  
  const targetPosRef = useRef<[number, number]>([location.latitude, location.longitude]);
  const isAnimatingRef = useRef<boolean>(false);
  const animationFrameRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!markerRef.current) return;
    const leafletMarker = markerRef.current;
    
    // Update target ref. No setState!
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
            // Teleport if too far
            leafletMarker.setLatLng(target);
          } else {
            // Smooth lerp approach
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

interface Location {
  latitude: number;
  longitude: number;
  deviceTime: string;
  accuracy?: number;
}

interface Checkin {
  id: string;
  latitude: number;
  longitude: number;
  deviceTime: string;
  accuracy?: number;
}

interface HistoryMapProps {
  locations: Location[];
  checkins: Checkin[];
  focusedPoint: { lat: number; lng: number } | null;
  onFitRouteRequest: number; // Increment to trigger fitBounds
}

function MapController({ locations, checkins, focusedPoint, onFitRouteRequest }: HistoryMapProps) {
  const map = useMap();

  useEffect(() => {
    if (focusedPoint) {
      map.flyTo([focusedPoint.lat, focusedPoint.lng], 16, { animate: true, duration: 1 });
    }
  }, [focusedPoint, map]);

  useEffect(() => {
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
  }, [onFitRouteRequest, locations, checkins, map]);

  return null;
}

export default function HistoryMap(props: HistoryMapProps) {
  const { locations, checkins } = props;
  
  // Center at company by default
  const center = getCompanyLocation();

  const validLocations = locations.filter(l => l.latitude != null && l.longitude != null && !isNaN(l.latitude) && !isNaN(l.longitude));
  const pathPositions: [number, number][] = validLocations.map(l => [l.latitude, l.longitude]);
  
  const latestLocation = validLocations.length > 0 ? validLocations[validLocations.length - 1] : null;

  return (
    <MapContainer center={center} zoom={13} style={{ height: '100%', width: '100%', zIndex: 0 }}>
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; OpenStreetMap'
      />
      
      <MapController {...props} />

      {/* Company Marker */}
      <Marker position={center} icon={companyIcon}>
        <Popup>
          <div className="text-center">
            <b className="text-slate-800">Công ty</b><br/>
            <span className="text-slate-600 text-sm">Rạch Giá, An Giang</span>
          </div>
        </Popup>
      </Marker>

      {/* Checkin Markers */}
      {checkins.map((chk, idx) => (
        chk.latitude && chk.longitude ? (
          <Marker 
            key={`checkin-${chk.id || idx}`} 
            position={[chk.latitude, chk.longitude]} 
            icon={checkinIcon}
          >
            <Popup>
              <div className="text-sm">
                <b className="text-blue-600">Check-in</b><br/>
                <span className="text-slate-500 font-medium">{new Date(chk.deviceTime).toLocaleTimeString('vi-VN')}</span>
              </div>
            </Popup>
          </Marker>
        ) : null
      ))}

      {/* Latest Location Marker */}
      {latestLocation && (
        <AnimatedCurrentMarker location={latestLocation} />
      )}

      {/* Route Polyline */}
      {pathPositions.length > 1 && (
        <Polyline 
          positions={pathPositions} 
          pathOptions={{ color: '#3b82f6', weight: 4, opacity: 0.8, lineJoin: 'round', lineCap: 'round', dashArray: '10, 10' }} 
        />
      )}

      {/* Legend inside map */}
      <div className="absolute bottom-4 right-4 bg-white/95 backdrop-blur p-3 rounded-xl shadow-lg z-[1000] border border-slate-200/60 text-[11px] font-bold text-slate-500 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full border-2 border-green-500 bg-white"></div>
          <span>CURRENT GPS</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-blue-500 border border-white"></div>
          <span>CHECK-IN</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-1 bg-blue-500 rounded"></div>
          <span>LỘ TRÌNH</span>
        </div>
      </div>
    </MapContainer>
  );
}
