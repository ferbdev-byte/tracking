'use client';

import { useEffect, useRef, useState, useMemo, memo } from 'react';
import { Marker, Popup } from 'react-leaflet';
import L from 'leaflet';

interface LocationData {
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

export function formatLastKnownTime(timeStr?: string | null): string {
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
  } else {
    const day = pad(date.getDate());
    const month = pad(date.getMonth() + 1);
    const year = date.getFullYear();
    return `Vị trí cuối lúc ${day}/${month}/${year} ${hours}:${minutes}`;
  }
}

function getStatusBorderColor(trackingStatus?: string, isStale?: boolean) {
  if (trackingStatus === 'LIVE') return '#22c55e'; // green-500
  if (trackingStatus === 'BACKGROUND') return '#eab308'; // yellow-500
  if (isStale || trackingStatus === 'GPS_STALE_HEARTBEAT_RECENT') return '#f59e0b'; // amber-500
  return '#94a3b8'; // slate-400 (Mất kết nối / OFFLINE)
}

function createEmployeeIcon(marker: LocationData, isSelected?: boolean) {
  const initial = marker.userName ? marker.userName.substring(0, 2).toUpperCase() : marker.userId.substring(0, 2).toUpperCase();
  const color = getStatusBorderColor(marker.trackingStatus, marker.isLocationStale);
  
  // Status-based CSS pulse ring class (Live xanh, Background/Stale vàng, Offline xám)
  const pulseClass = marker.trackingStatus === 'LIVE'
    ? 'leaflet-marker-pulse-live'
    : (marker.trackingStatus === 'BACKGROUND' || marker.isLocationStale || marker.trackingStatus === 'GPS_STALE_HEARTBEAT_RECENT'
      ? 'leaflet-marker-pulse-stale'
      : 'leaflet-marker-pulse-offline');

  const selectedHtml = isSelected
    ? `<div class="absolute -inset-2.5 rounded-full border-[3px] border-blue-500 animate-pulse shadow-[0_0_15px_rgba(59,130,246,0.6)] z-0"></div>`
    : '';

  return L.divIcon({
    className: 'custom-employee-marker bg-transparent border-none',
    html: `
      <div class="relative w-9 h-9 transition-transform duration-300 ${isSelected ? 'scale-125 z-[5000]' : 'hover:scale-110'}">
        ${selectedHtml}
        <div class="absolute inset-0 z-10 bg-white rounded-full border-[3px] flex items-center justify-center font-bold text-[13px] shadow-md ${pulseClass} ${isSelected ? 'text-blue-600' : 'text-slate-700'}" style="border-color: ${isSelected ? '#3b82f6' : color};">
          ${initial}
        </div>
      </div>
    `,
    iconSize: isSelected ? [44, 44] : [36, 36],
    iconAnchor: isSelected ? [22, 22] : [18, 18],
    popupAnchor: [0, -18],
  });
}

const AnimatedEmployeeMarker = memo(function AnimatedEmployeeMarker({ marker, isSelected }: { marker: LocationData, isSelected?: boolean }) {
  const markerRef = useRef<L.Marker>(null);
  
  // Store initial position for React Leaflet so it doesn't force re-renders/teleports
  const [initialPos] = useState<[number, number]>([marker.latitude, marker.longitude]);
  
  const targetPosRef = useRef<[number, number]>([marker.latitude, marker.longitude]);
  const isAnimatingRef = useRef<boolean>(false);
  const animationFrameRef = useRef<number | undefined>(undefined);

  const icon = useMemo(() => createEmployeeIcon(marker, isSelected), [marker.userId, marker.trackingStatus, marker.userName, marker.isLocationStale, isSelected]);

  useEffect(() => {
    if (!markerRef.current) return;
    const leafletMarker = markerRef.current;
    
    // We update the target position reference. This does NOT trigger a React render.
    targetPosRef.current = [marker.latitude, marker.longitude];
    
    // If we haven't started the continuous loop for this marker, start it now
    if (!isAnimatingRef.current) {
      isAnimatingRef.current = true;
      let lastTime = performance.now();

      const animate = (time: number) => {
        const delta = time - lastTime;
        lastTime = time;

        const currentPos = leafletMarker.getLatLng();
        const target = targetPosRef.current;
        
        // Calculate distance to target
        const dist = currentPos.distanceTo(L.latLng(target));

        if (dist > 0.5) { // Only animate if we are > 0.5 meters away
          if (dist > 1000) {
            // Teleport if distance is too large (e.g. reconnect with huge gap)
            leafletMarker.setLatLng(target);
          } else {
            // Smooth interpolation (constant speed or eased approach)
            // Move 10% of the remaining distance per frame (exponential easing)
            // Adjusted by delta time for framerate independence
            const factor = 1 - Math.pow(0.001, delta / 1000); // 99.9% per second
            
            // Or simpler: constant speed approach
            // Let's use a lerp for smooth stopping
            const lerpFactor = Math.min(delta * 0.003, 1); // Adjust speed here
            
            const lat = currentPos.lat + (target[0] - currentPos.lat) * lerpFactor;
            const lng = currentPos.lng + (target[1] - currentPos.lng) * lerpFactor;
            
            leafletMarker.setLatLng([lat, lng]);
          }
          
          animationFrameRef.current = requestAnimationFrame(animate);
        } else {
          // Reached target, snap exactly to target and stop animation loop
          leafletMarker.setLatLng(target);
          isAnimatingRef.current = false;
          if (animationFrameRef.current) {
            cancelAnimationFrame(animationFrameRef.current);
            animationFrameRef.current = undefined;
          }
        }
      };

      animationFrameRef.current = requestAnimationFrame(animate);
    }

    return () => {
      // We don't cancel the animation frame here on normal re-renders.
      // We only cancel it when the component unmounts.
    };
  }, [marker.latitude, marker.longitude]);

  // Cleanup on unmount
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
      icon={icon}
      zIndexOffset={isSelected ? 2000 : (marker.trackingStatus === 'LIVE' ? 1000 : 0)}
    >
      <Popup minWidth={210} maxWidth={260} className="employee-popup">
        <div style={{ padding: '12px 14px', fontFamily: 'system-ui, -apple-system, sans-serif', minWidth: 200 }}>
          {/* Name row */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <div style={{
              width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
              background: marker.trackingStatus === 'LIVE' ? 'linear-gradient(135deg,#1e40af,#3b82f6)' : 'rgba(255,255,255,0.1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 12, fontWeight: 800, color: 'white',
              border: `2.5px solid ${marker.isLocationStale ? '#f59e0b' : marker.trackingStatus === 'LIVE' ? '#22c55e' : '#94a3b8'}`,
              boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
            }}>
              {(marker.userName || marker.userId).substring(0, 2).toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#f0f4ff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {marker.userName || marker.userId}
              </div>
              {marker.department && (
                <div style={{ fontSize: 10, color: 'rgba(240,244,255,0.5)', marginTop: 2 }}>{marker.department}</div>
              )}
            </div>
          </div>

          {/* Status badge */}
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            padding: '3px 9px', borderRadius: 20, marginBottom: 10,
            fontSize: 10, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase',
            ...(marker.trackingStatus === 'LIVE'
              ? { background: 'rgba(34,197,94,0.15)', color: '#4ade80', border: '1px solid rgba(34,197,94,0.35)' }
              : marker.trackingStatus === 'BACKGROUND'
                ? { background: 'rgba(234,179,8,0.15)', color: '#facc15', border: '1px solid rgba(234,179,8,0.35)' }
                : marker.isLocationStale
                  ? { background: 'rgba(245,158,11,0.2)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.4)' }
                  : { background: 'rgba(148,163,184,0.15)', color: '#cbd5e1', border: '1px solid rgba(148,163,184,0.35)' }
            )
          }}>
            <span style={{
              width: 5, height: 5, borderRadius: '50%', flexShrink: 0,
              background: marker.trackingStatus === 'LIVE'
                ? '#22c55e'
                : marker.trackingStatus === 'BACKGROUND'
                  ? '#eab308'
                  : marker.isLocationStale
                    ? '#f59e0b'
                    : '#94a3b8',
            }} />
            {marker.trackingStatusLabel || (marker.trackingStatus === 'LIVE' ? 'Trực tuyến' : marker.trackingStatus === 'BACKGROUND' ? 'Chạy nền' : 'Mất kết nối')}
          </div>

          {/* Metadata */}
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'rgba(240,244,255,0.75)' }}>
              <span>Thời gian</span>
              <span style={{ color: '#ffffff', fontWeight: 700 }}>
                {formatLastKnownTime(marker.deviceTime)}
              </span>
            </div>
            {marker.accuracy != null && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'rgba(240,244,255,0.75)' }}>
                <span>Độ chính xác</span>
                <span style={{ color: '#ffffff', fontWeight: 700 }}>±{Math.round(marker.accuracy)}m</span>
              </div>
            )}
            <div style={{ textAlign: 'center', fontSize: 10, color: 'rgba(240,244,255,0.45)', marginTop: 2, fontFamily: 'monospace' }}>
              {marker.latitude.toFixed(5)}, {marker.longitude.toFixed(5)}
            </div>
          </div>
        </div>
      </Popup>
    </Marker>
  );
});

export default AnimatedEmployeeMarker;
