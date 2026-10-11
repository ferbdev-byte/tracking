'use client';

import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useState, useCallback, memo } from 'react';
import { getCompanyLocation } from '../config/mapConfig';
import { Building2, Maximize2, MapPin } from 'lucide-react';
import AnimatedEmployeeMarker from './AnimatedEmployeeMarker';
import GeofenceLayer from './GeofenceLayer';

// Fix Leaflet default icon path issues in Next.js
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// ─── Tile Layer Config ─────────────────────────────────────────
const TILE_LAYERS = {
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    maxZoom: 19,
    maxNativeZoom: 18,
  },
  streets: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
    maxNativeZoom: 19,
  },
  hybrid_base: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    maxZoom: 19,
    maxNativeZoom: 18,
  },
  hybrid_labels: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    attribution: '',
    maxZoom: 19,
    maxNativeZoom: 18,
    opacity: 1,
  },
} as const;

type MapMode = 'satellite' | 'hybrid' | 'streets';

// ─── Company Icon ──────────────────────────────────────────────
const companyIcon = L.divIcon({
  className: 'custom-company-marker bg-transparent border-none',
  html: `
    <div style="position:relative;width:40px;height:40px;">
      <div style="
        position:absolute;inset:0;z-index:10;
        background:white;border-radius:50%;
        border:3px solid #ef4444;
        display:flex;align-items:center;justify-content:center;
        box-shadow:0 4px 16px rgba(0,0,0,0.45);
        color:#ef4444;
      ">
        <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 21h18"/><path d="M9 8h1"/><path d="M9 12h1"/><path d="M9 16h1"/>
          <path d="M14 8h1"/><path d="M14 12h1"/><path d="M14 16h1"/>
          <path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16"/>
        </svg>
      </div>
    </div>
  `,
  iconSize: [40, 40],
  iconAnchor: [20, 20],
  popupAnchor: [0, -22],
});

// ─── Checkin Icon ──────────────────────────────────────────────
const checkinIcon = L.divIcon({
  className: 'custom-checkin-marker bg-transparent border-none',
  html: `
    <div style="position:relative;width:22px;height:22px;">
      <div style="
        position:absolute;inset:0;
        background:#3b82f6;border-radius:50%;
        border:2px solid white;
        box-shadow:0 2px 8px rgba(0,0,0,0.4);
        display:flex;align-items:center;justify-content:center;
      ">
        <div style="width:7px;height:7px;background:white;border-radius:50%;"></div>
      </div>
    </div>
  `,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  popupAnchor: [0, -12],
});

// ─── Map Controller: resize ────────────────────────────────────
function MapResizeController() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    if (!container) return;
    map.invalidateSize();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => map.invalidateSize());
      ro.observe(container);
    }
    const onResize = () => map.invalidateSize();
    window.addEventListener('resize', onResize);
    const t = setTimeout(() => map.invalidateSize(), 120);
    return () => { clearTimeout(t); ro?.disconnect(); window.removeEventListener('resize', onResize); };
  }, [map]);
  return null;
}

// ─── Map Controller: initial fitBounds ────────────────────────
function FitBoundsController({ markers, isInitialLoading }: { markers: Record<string, LocationData>; isInitialLoading?: boolean }) {
  const map = useMap();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (isInitialLoading || done) return;
    const size = map.getSize();
    if (size.x <= 0 || size.y <= 0) return;
    const arr = Object.values(markers).filter(m => m.latitude != null && m.longitude != null && (Math.abs(m.latitude) >= 1e-6 || Math.abs(m.longitude) >= 1e-6));
    if (arr.length === 0) return;
    const pts: [number, number][] = [getCompanyLocation(), ...arr.map(m => [m.latitude, m.longitude] as [number, number])];
    map.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 16 });
    setDone(true);
  }, [markers, map, done, isInitialLoading]);
  return null;
}

// ─── Map Controller: flyTo selected ───────────────────────────
const FlyToController = memo(function FlyToController({
  markers, selectedId,
}: {
  markers: Record<string, LocationData>;
  selectedId?: string | null;
}) {
  const map = useMap();
  useEffect(() => {
    if (!selectedId) return;
    const m = markers[selectedId];
    if (m?.latitude != null && m?.longitude != null) {
      map.flyTo([m.latitude, m.longitude], Math.max(map.getZoom(), 16), { animate: true, duration: 1.0 });
    }
  }, [selectedId, markers, map]);
  return null;
});

// Custom React zoom controls will handle zooming instead of Leaflet's native control.

// ─── TileLayer switcher ────────────────────────────────────────
function ActiveTileLayer({ mode }: { mode: MapMode }) {
  if (mode === 'hybrid') {
    return (
      <>
        <TileLayer url={TILE_LAYERS.hybrid_base.url} attribution={TILE_LAYERS.hybrid_base.attribution} maxZoom={TILE_LAYERS.hybrid_base.maxZoom} maxNativeZoom={TILE_LAYERS.hybrid_base.maxNativeZoom} />
        <TileLayer url={TILE_LAYERS.hybrid_labels.url} attribution="" maxZoom={TILE_LAYERS.hybrid_labels.maxZoom} maxNativeZoom={TILE_LAYERS.hybrid_labels.maxNativeZoom} opacity={1} />
      </>
    );
  }
  if (mode === 'streets') {
    return <TileLayer url={TILE_LAYERS.streets.url} attribution={TILE_LAYERS.streets.attribution} maxZoom={TILE_LAYERS.streets.maxZoom} />;
  }
  // default: satellite
  return <TileLayer url={TILE_LAYERS.satellite.url} attribution={TILE_LAYERS.satellite.attribution} maxZoom={TILE_LAYERS.satellite.maxZoom} maxNativeZoom={TILE_LAYERS.satellite.maxNativeZoom} />;
}

// ─── SEGMENTED TOGGLE (Option A — no dropdown, no open/close bug) ──────────
// Root cause of old bug: onMouseLeave on wrapper closed dropdown before user
// could click an option. Fix: eliminate the dropdown entirely. 3 stable buttons,
// always visible, no state management needed.
function LayerSegmentedToggle({
  mode, onModeChange,
}: {
  mode: MapMode;
  onModeChange: (m: MapMode) => void;
}) {
  const MODES: { key: MapMode; icon: string; label: string }[] = [
    { key: 'satellite', icon: '🛰', label: 'Vệ tinh' },
    { key: 'hybrid',    icon: '🗺', label: 'Hybrid'  },
    { key: 'streets',   icon: '🚗', label: 'Phố'     },
  ];

  return (
    <div
      style={{
        display: 'flex',
        background: 'rgba(8,15,32,0.88)',
        border: '1px solid rgba(255,255,255,0.14)',
        borderRadius: 10,
        overflow: 'hidden',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
    >
      {MODES.map(({ key, icon, label }, idx) => {
        const isActive = mode === key;
        return (
          <button
            key={key}
            onClick={(e) => { e.stopPropagation(); e.preventDefault(); onModeChange(key); }}
            title={`Chế độ ${label}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              padding: '8px 13px',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
              border: 'none',
              borderLeft: idx > 0 ? '1px solid rgba(255,255,255,0.1)' : 'none',
              outline: 'none',
              userSelect: 'none',
              WebkitUserSelect: 'none',
              color: isActive ? '#ffffff' : 'rgba(240,244,255,0.55)',
              background: isActive ? 'rgba(37,99,235,0.85)' : 'transparent',
              transition: 'background 0.15s, color 0.15s',
              whiteSpace: 'nowrap',
              fontFamily: 'inherit',
              WebkitTapHighlightColor: 'transparent',
            }}
            onMouseEnter={(e) => {
              if (!isActive) (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.07)';
            }}
            onMouseLeave={(e) => {
              if (!isActive) (e.currentTarget as HTMLButtonElement).style.background = 'transparent';
            }}
          >
            <span style={{ fontSize: 13 }}>{icon}</span>
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ─── Map Overlay Controls ──────────────────────────────────────
// LAYOUT — no overlapping zones:
//   TOP-LEFT:     Satellite/Hybrid/Streets segmented toggle (stable, no dropdown)
//   TOP-RIGHT:    [Về Công ty] primary + [Fit all] secondary
//   BOTTOM-LEFT:  Legend (above attribution ~30px)
//   BOTTOM-RIGHT: Leaflet zoom (repositioned by ZoomPositionFixer)
function MapOverlayControls({
  markers, mode, onModeChange, markerCount,
}: {
  markers: Record<string, LocationData>;
  mode: MapMode;
  onModeChange: (m: MapMode) => void;
  markerCount: number;
}) {
  const map = useMap();
  const center = getCompanyLocation();
  const [homeHover, setHomeHover] = useState(false);
  const [fitHover, setFitHover] = useState(false);

  const fitAll = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const arr = Object.values(markers).filter(m => m.latitude != null && m.longitude != null && (Math.abs(m.latitude) >= 1e-6 || Math.abs(m.longitude) >= 1e-6));
    if (!arr.length) return;
    map.fitBounds(L.latLngBounds(arr.map(m => [m.latitude, m.longitude])), { padding: [50, 50], maxZoom: 16, animate: true });
  }, [markers, map]);

  const goHome = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    map.flyTo(center, 16, { animate: true, duration: 1 });
  }, [map, center]);

  // Shared button style
  const btnBase: React.CSSProperties = {
    display: 'flex', alignItems: 'center', gap: 7,
    border: '1px solid rgba(255,255,255,0.14)',
    borderRadius: 9,
    cursor: 'pointer',
    userSelect: 'none', WebkitUserSelect: 'none',
    backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)',
    transition: 'background 0.15s, border-color 0.15s, box-shadow 0.15s',
    outline: 'none',
    color: '#f0f4ff',
    whiteSpace: 'nowrap', fontFamily: 'inherit',
    WebkitTapHighlightColor: 'transparent',
  };

  return (
    <div className="absolute inset-0 pointer-events-none z-[1000] flex flex-col justify-between p-4 md:p-5">
      
      {/* ── TOP SECTION ── */}
      <div className="flex justify-between items-start gap-4 relative w-full">
        {/* TOP-CENTER: Segmented layer toggle */}
        <div className="pointer-events-auto absolute left-1/2 -translate-x-1/2 top-0 z-10">
          <LayerSegmentedToggle mode={mode} onModeChange={onModeChange} />
        </div>
        
        {/* TOP-LEFT spacer so flex justify-between works */}
        <div className="pointer-events-none w-10"></div>

        {/* TOP-RIGHT: Navigation buttons */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {/* PRIMARY — Về Công ty */}
          <button
            style={{
              ...btnBase,
              padding: '10px 18px',
              fontSize: 13,
              fontWeight: 800,
              letterSpacing: '0.02em',
              background: homeHover ? 'rgba(30,64,130,0.95)' : 'rgba(10,18,38,0.90)',
              borderColor: homeHover ? 'rgba(96,165,250,0.55)' : 'rgba(255,255,255,0.14)',
              boxShadow: homeHover ? '0 4px 20px rgba(59,130,246,0.3)' : '0 2px 12px rgba(0,0,0,0.45)',
            }}
            onClick={goHome}
            onMouseEnter={() => setHomeHover(true)}
            onMouseLeave={() => setHomeHover(false)}
            title="Đưa bản đồ về vị trí công ty"
          >
            <Building2 size={16} aria-hidden="true" strokeWidth={2} />
            <span className="hidden sm:inline">Về Công ty</span>
          </button>

          {/* SECONDARY — Fit all */}
          {markerCount > 0 && (
            <button
              style={{
                ...btnBase,
                padding: '8px 14px',
                fontSize: 12,
                fontWeight: 700,
                background: fitHover ? 'rgba(20,40,80,0.90)' : 'rgba(10,18,38,0.78)',
                borderColor: fitHover ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.10)',
              }}
              onClick={fitAll}
              onMouseEnter={() => setFitHover(true)}
              onMouseLeave={() => setFitHover(false)}
              title="Hiển thị tất cả nhân viên"
            >
              <Maximize2 size={13} aria-hidden="true" />
              <span className="hidden sm:inline">Fit tất cả</span>
            </button>
          )}
        </div>
      </div>

      {/* ── BOTTOM SECTION ── */}
      <div className="flex justify-between items-end gap-4 pb-4 md:pb-0">
        {/* BOTTOM-LEFT: Legend */}
        <div
          className="pointer-events-auto"
          style={{
            background: 'rgba(8,15,32,0.86)',
            border: '1px solid rgba(255,255,255,0.09)',
            borderRadius: 10,
            backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)',
            padding: '9px 13px',
            display: 'flex', flexDirection: 'column', gap: 5,
            userSelect: 'none', WebkitUserSelect: 'none',
          }}
        >
          <p style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.38)', margin: 0 }}>
            Trạng thái
          </p>
          {[
            { color: '#22c55e', label: 'Đang làm (Live)' },
            { color: '#f59e0b', label: 'Vị trí cũ (Stale)' },
            { color: '#ef4444', label: 'Văn phòng' },
            { color: '#94a3b8', label: 'Offline' },
          ].map(({ color, label }) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: color, boxShadow: `0 0 6px ${color}99` }} />
              <span style={{ fontSize: 11, fontWeight: 500, color: 'rgba(255,255,255,0.65)' }}>{label}</span>
            </div>
          ))}
          {markerCount > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 5, marginTop: 2 }}>
              <MapPin size={10} style={{ color: '#60a5fa', flexShrink: 0 }} aria-hidden="true" />
              <span style={{ fontSize: 11, fontWeight: 700, color: '#93c5fd' }}>{markerCount} nhân viên</span>
            </div>
          )}
        </div>
        
        {/* BOTTOM-RIGHT: Custom Zoom Controls */}
        <div className="pointer-events-auto flex flex-col gap-1 shadow-[0_4px_20px_rgba(0,0,0,0.4)] rounded-lg overflow-hidden border border-white/10">
          <button
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); map.zoomIn(); }}
            className="w-10 h-10 flex items-center justify-center bg-[#162032]/95 hover:bg-blue-600/20 active:bg-blue-600/40 text-slate-200 hover:text-white backdrop-blur-md transition-colors"
            title="Phóng to"
            aria-label="Phóng to"
          >
            <span className="text-xl font-medium leading-none">+</span>
          </button>
          <div className="w-10 h-[1px] bg-white/10" />
          <button
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); map.zoomOut(); }}
            className="w-10 h-10 flex items-center justify-center bg-[#162032]/95 hover:bg-blue-600/20 active:bg-blue-600/40 text-slate-200 hover:text-white backdrop-blur-md transition-colors"
            title="Thu nhỏ"
            aria-label="Thu nhỏ"
          >
            <span className="text-xl font-medium leading-none">-</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Interfaces ────────────────────────────────────────────────
interface LocationData {
  userId: string;
  latitude: number;
  longitude: number;
  deviceTime: string;
  userName?: string;
  status?: string;
}

interface MapProps {
  markers: Record<string, LocationData>;
  checkins?: any[];
  isInitialLoading?: boolean;
  selectedEmployeeId?: string | null;
  geofences?: any[];
}

// ─── Main Map Component ────────────────────────────────────────
const Map = memo(function Map({ markers, checkins = [], isInitialLoading, selectedEmployeeId, geofences }: MapProps) {
  const center = getCompanyLocation();
  const [mapMode, setMapMode] = useState<MapMode>('satellite');
  const markerArray = Object.values(markers).filter(m => m.latitude != null && m.longitude != null && (Math.abs(m.latitude) >= 1e-6 || Math.abs(m.longitude) >= 1e-6));

  return (
    <MapContainer center={center} zoom={16} style={{ height: '100%', width: '100%' }} zoomControl={false}>
      <ActiveTileLayer mode={mapMode} />
      <MapResizeController />
      <FitBoundsController markers={markers} isInitialLoading={isInitialLoading} />
      <FlyToController markers={markers} selectedId={selectedEmployeeId} />
      <MapOverlayControls markers={markers} mode={mapMode} onModeChange={setMapMode} markerCount={markerArray.length} />
      <GeofenceLayer initialGeofences={geofences} />

      {/* Company Marker */}
      <Marker position={center} icon={companyIcon}>
        <Popup>
          <div style={{ textAlign: 'center', padding: '12px 28px', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
            <b style={{ color: '#f0f4ff', fontSize: 14, display: 'block', marginBottom: 3 }}>📍 Văn phòng</b>
            <span style={{ color: 'rgba(240,244,255,0.55)', fontSize: 12 }}>Rạch Giá, An Giang</span>
          </div>
        </Popup>
      </Marker>

      {/* Checkin Markers */}
      {checkins.filter(chk => chk.latitude != null && chk.longitude != null && (Math.abs(chk.latitude) >= 1e-6 || Math.abs(chk.longitude) >= 1e-6)).map((chk, idx) => (
        <Marker key={`checkin-${chk.id || idx}`} position={[chk.latitude, chk.longitude]} icon={checkinIcon}>
          <Popup>
            <div style={{ textAlign: 'center', padding: '10px 24px', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
              <b style={{ color: '#93c5fd', display: 'block', marginBottom: 4, fontSize: 12 }}>📍 Check-in</b>
              <span style={{ fontWeight: 700, color: '#f0f4ff', display: 'block' }}>{chk.userName || chk.userId}</span>
              <span style={{ color: 'rgba(240,244,255,0.55)', fontSize: 12 }}>
                {new Date(chk.deviceTime).toLocaleTimeString('vi-VN')}
              </span>
            </div>
          </Popup>
        </Marker>
      ))}

      {/* Employee Markers (Realtime GPS) */}
      {markerArray.map(marker => (
        <AnimatedEmployeeMarker key={marker.userId} marker={marker} isSelected={marker.userId === selectedEmployeeId} />
      ))}
    </MapContainer>
  );
});

export default Map;
