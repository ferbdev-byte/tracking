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
}

function getStatusBorderColor(trackingStatus?: string, isStale?: boolean) {
  if (isStale) return '#f59e0b'; // amber-500 for stale/last known
  if (trackingStatus === 'LIVE') return '#22c55e'; // green-500
  if (trackingStatus === 'GPS_STALE_HEARTBEAT_RECENT') return '#eab308'; // yellow-500
  return '#94a3b8'; // slate-400
}

function createEmployeeIcon(marker: LocationData, isSelected?: boolean) {
  const initial = marker.userName ? marker.userName.substring(0, 2).toUpperCase() : marker.userId.substring(0, 2).toUpperCase();
  const color = getStatusBorderColor(marker.trackingStatus, marker.isLocationStale);
  
  // Add a pulsing ring if working and not stale
  const pulseHtml = (marker.trackingStatus === 'LIVE' && !marker.isLocationStale)
    ? `<div class="absolute inset-0 rounded-full border-2 animate-ping opacity-50" style="border-color: ${color}"></div>`
    : '';

  const selectedHtml = isSelected
    ? `<div class="absolute -inset-2.5 rounded-full border-[3px] border-blue-500 animate-pulse shadow-[0_0_15px_rgba(59,130,246,0.6)] z-0"></div>`
    : '';

  return L.divIcon({
    className: 'custom-employee-marker bg-transparent border-none',
    html: `
      <div class="relative w-9 h-9 transition-transform duration-300 ${isSelected ? 'scale-125 z-[5000]' : 'hover:scale-110'}">
        ${selectedHtml}
        ${pulseHtml}
        <div class="absolute inset-0 z-10 bg-white rounded-full border-[3px] flex items-center justify-center font-bold text-[13px] shadow-md ${isSelected ? 'text-blue-600' : 'text-slate-700'}" style="border-color: ${isSelected ? '#3b82f6' : color};">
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
              background: marker.trackingStatus === 'LIVE' ? 'linear-gradient(135deg,#1e40af,#3b82f6)' : '#e2e8f0',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 12, fontWeight: 800,
              color: marker.trackingStatus === 'LIVE' ? 'white' : '#475569',
              border: `2.5px solid ${marker.isLocationStale ? '#f59e0b' : marker.trackingStatus === 'LIVE' ? '#22c55e' : '#94a3b8'}`,
              boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
            }}>
              {(marker.userName || marker.userId).substring(0, 2).toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {marker.userName || marker.userId}
              </div>
              {marker.department && (
                <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>{marker.department}</div>
              )}
            </div>
          </div>

          {/* Status badge */}
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            padding: '3px 9px', borderRadius: 20, marginBottom: 10,
            fontSize: 10, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase',
            ...(marker.isLocationStale
              ? { background: '#fef3c7', color: '#92400e', border: '1px solid #fbbf24' }
              : marker.trackingStatus === 'LIVE'
                ? { background: '#dcfce7', color: '#166534', border: '1px solid #86efac' }
                : { background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1' }
            )
          }}>
            <span style={{
              width: 5, height: 5, borderRadius: '50%', flexShrink: 0,
              background: marker.isLocationStale ? '#f59e0b' : marker.trackingStatus === 'LIVE' ? '#22c55e' : '#94a3b8',
            }} />
            {marker.trackingStatusLabel || (marker.trackingStatus === 'LIVE' ? 'Realtime' : 'Offline')}
          </div>

          {/* Metadata */}
          <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#64748b' }}>
              <span>Cập nhật</span>
              <span style={{ color: '#1e293b', fontWeight: 600 }}>
                {new Date(marker.deviceTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
            </div>
            {marker.accuracy != null && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#64748b' }}>
                <span>Độ chính xác</span>
                <span style={{ color: '#1e293b', fontWeight: 600 }}>±{Math.round(marker.accuracy)}m</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'center', fontSize: 10, color: '#94a3b8', marginTop: 2, fontFamily: 'monospace' }}>
              {marker.latitude.toFixed(5)}, {marker.longitude.toFixed(5)}
            </div>
          </div>
        </div>
      </Popup>
    </Marker>
  );
});

export default AnimatedEmployeeMarker;
