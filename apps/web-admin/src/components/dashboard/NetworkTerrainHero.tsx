'use client';

import React, { useRef, useMemo, useState, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import SceneCanvas from '../three/SceneCanvas';
import { useGfxQuality } from '../three/hooks/useGfxQuality';
import { ChevronUp, ChevronDown } from 'lucide-react';

interface NetworkTerrainHeroProps {
  countCheckedIn: number;
  countLive: number;
  countStale: number;
  countOffline: number;
}

// Procedural circular texture for crisp, bright, round dots (never blurry or squished)
function createCrispRoundDotTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.5)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// 3D Planet Horizon Scene emerging with atmosphere glow, pulsing beacons, and connection arcs
function PlanetHorizonScene({
  countLive,
  countStale,
  countOffline,
}: {
  countLive: number;
  countStale: number;
  countOffline: number;
}) {
  const { tier } = useGfxQuality();
  const horizonGroupRef = useRef<THREE.Group>(null);
  const pulseBeaconsRef = useRef<THREE.Points>(null);
  const arcsGroupRef = useRef<THREE.Group>(null);

  const isLowTier = tier === 'low';
  const circleTex = useMemo(() => createCrispRoundDotTexture(), []);

  // Geometry parameters: positioned so the entire horizon, atmosphere rim, beacons, and arcs
  // sit comfortably in the upper-middle of the banner with clear margin from the bottom border.
  const sphereRadius = 2.5;
  const sphereCenterY = -1.85;
  const sphereCenterZ = -0.1;

  // 1. Grid of planet surface dots (spherical cap fading gracefully at the bottom)
  const { surfacePositions, surfaceColors } = useMemo(() => {
    const pointCount = isLowTier ? 360 : 720;
    const pos = new Float32Array(pointCount * 3);
    const cols = new Float32Array(pointCount * 3);

    for (let i = 0; i < pointCount; i++) {
      // phi: 0 to 0.72 rad (~41 degrees from vertical crest)
      const phi = Math.sqrt(Math.random()) * 0.72;
      const theta = (Math.random() - 0.5) * 2.6;

      const x = sphereRadius * Math.sin(phi) * Math.sin(theta);
      const y = sphereRadius * Math.cos(phi) + sphereCenterY;
      const z = sphereRadius * Math.sin(phi) * Math.cos(theta) * 0.45 + sphereCenterZ;

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      // Vertical span is from y ~ +0.03 to +0.65 (well above bottom border at -1.1)
      const t = Math.max(0, Math.min(1, (y - 0.03) / 0.62));
      cols[i * 3] = 0.10 * t;
      cols[i * 3 + 1] = 0.40 + 0.50 * t;
      cols[i * 3 + 2] = 0.75 + 0.25 * t;
    }
    return { surfacePositions: pos, surfaceColors: cols };
  }, [isLowTier]);

  // 2. Atmosphere glow rim & halo points arching over the horizon crest
  const { atmospherePositions, atmosphereColors, haloPositions, haloColors } = useMemo(() => {
    const count = isLowTier ? 90 : 180;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);

    const haloCount = Math.floor(count * 0.6);
    const hPos = new Float32Array(haloCount * 3);
    const hCols = new Float32Array(haloCount * 3);

    for (let i = 0; i < count; i++) {
      const t = i / count;
      const theta = (t - 0.5) * 2.7;
      const r = sphereRadius + 0.03;

      const x = r * Math.sin(theta);
      const y = r * Math.cos(theta * 0.55) + sphereCenterY;
      const z = sphereCenterZ + 0.08;

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      // Dual-tone: Cyan on left transitioning to warm solar orange on right
      if (t < 0.45) {
        cols[i * 3] = 0.0;
        cols[i * 3 + 1] = 0.88;
        cols[i * 3 + 2] = 1.0;
      } else if (t < 0.65) {
        const ratio = (t - 0.45) / 0.20;
        cols[i * 3] = ratio * 0.98;
        cols[i * 3 + 1] = 0.88 * (1 - ratio * 0.45);
        cols[i * 3 + 2] = 1.0 * (1 - ratio * 0.85);
      } else {
        cols[i * 3] = 0.98;
        cols[i * 3 + 1] = 0.45;
        cols[i * 3 + 2] = 0.12;
      }
    }

    // Halo points (slightly higher, creating luminous atmospheric haze)
    for (let i = 0; i < haloCount; i++) {
      const t = i / haloCount;
      const theta = (t - 0.5) * 2.5;
      const r = sphereRadius + 0.10;

      hPos[i * 3] = r * Math.sin(theta);
      hPos[i * 3 + 1] = r * Math.cos(theta * 0.55) + sphereCenterY;
      hPos[i * 3 + 2] = sphereCenterZ + 0.05;

      hCols[i * 3] = t < 0.5 ? 0.1 : 0.95;
      hCols[i * 3 + 1] = t < 0.5 ? 0.75 : 0.45;
      hCols[i * 3 + 2] = t < 0.5 ? 0.95 : 0.15;
    }

    return {
      atmospherePositions: pos,
      atmosphereColors: cols,
      haloPositions: hPos,
      haloColors: hCols,
    };
  }, [isLowTier]);

  // 3. Pulsing employee beacons (orange & live green) reflecting real KPI numbers
  const { beaconPositions, beaconColors, beaconCount } = useMemo(() => {
    const total = Math.min(24, Math.max(5, countLive + countStale + countOffline));
    const pos = new Float32Array(total * 3);
    const cols = new Float32Array(total * 3);

    let idx = 0;
    const liveToPlace = Math.min(countLive, Math.floor(total * 0.6));
    for (let i = 0; i < liveToPlace && idx < total; i++) {
      const phi = 0.12 + Math.random() * 0.45;
      const theta = (Math.random() - 0.5) * 1.8;
      const r = sphereRadius + 0.06;

      pos[idx * 3] = r * Math.sin(phi) * Math.sin(theta);
      pos[idx * 3 + 1] = r * Math.cos(phi) + sphereCenterY;
      pos[idx * 3 + 2] = r * Math.sin(phi) * Math.cos(theta) * 0.45 + sphereCenterZ + 0.05;

      // Orange FieldPulse beacon for active field staff
      cols[idx * 3] = 0.98;
      cols[idx * 3 + 1] = 0.42;
      cols[idx * 3 + 2] = 0.12;
      idx++;
    }

    const staleToPlace = Math.min(countStale, Math.floor(total * 0.3));
    for (let i = 0; i < staleToPlace && idx < total; i++) {
      const phi = 0.12 + Math.random() * 0.45;
      const theta = (Math.random() - 0.5) * 1.8;
      const r = sphereRadius + 0.06;

      pos[idx * 3] = r * Math.sin(phi) * Math.sin(theta);
      pos[idx * 3 + 1] = r * Math.cos(phi) + sphereCenterY;
      pos[idx * 3 + 2] = r * Math.sin(phi) * Math.cos(theta) * 0.45 + sphereCenterZ + 0.05;

      // Amber
      cols[idx * 3] = 0.98;
      cols[idx * 3 + 1] = 0.72;
      cols[idx * 3 + 2] = 0.15;
      idx++;
    }

    while (idx < total) {
      const phi = 0.12 + Math.random() * 0.45;
      const theta = (Math.random() - 0.5) * 1.8;
      const r = sphereRadius + 0.06;

      pos[idx * 3] = r * Math.sin(phi) * Math.sin(theta);
      pos[idx * 3 + 1] = r * Math.cos(phi) + sphereCenterY;
      pos[idx * 3 + 2] = r * Math.sin(phi) * Math.cos(theta) * 0.45 + sphereCenterZ + 0.05;

      // Vibrant cyan
      cols[idx * 3] = 0.0;
      cols[idx * 3 + 1] = 0.88;
      cols[idx * 3 + 2] = 1.0;
      idx++;
    }

    return { beaconPositions: pos, beaconColors: cols, beaconCount: total };
  }, [countLive, countStale, countOffline]);

  // 4. Connection Arcs between beacons (entire arc 100% visible, arching in atmosphere)
  const arcLines = useMemo(() => {
    if (isLowTier || beaconCount < 2) return [];
    const lines: THREE.Line[] = [];
    const count = Math.min(4, Math.floor(beaconCount / 2));

    for (let i = 0; i < count; i++) {
      const i1 = i * 2;
      const i2 = i * 2 + 1;
      const p1 = new THREE.Vector3(
        beaconPositions[i1 * 3],
        beaconPositions[i1 * 3 + 1],
        beaconPositions[i1 * 3 + 2]
      );
      const p2 = new THREE.Vector3(
        beaconPositions[i2 * 3],
        beaconPositions[i2 * 3 + 1],
        beaconPositions[i2 * 3 + 2]
      );

      // Arc rises above surface into glowing atmosphere
      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      mid.y += 0.20;
      mid.z += 0.12;

      const curve = new THREE.CatmullRomCurve3([p1, mid, p2]);
      const points = curve.getPoints(24);
      const geom = new THREE.BufferGeometry().setFromPoints(points);
      const mat = new THREE.LineBasicMaterial({
        color: i % 2 === 0 ? '#fa5d19' : '#38bdf8',
        transparent: true,
        opacity: 0.70,
      });

      lines.push(new THREE.Line(geom, mat));
    }
    return lines;
  }, [beaconPositions, beaconCount, isLowTier]);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();

    if (horizonGroupRef.current) {
      horizonGroupRef.current.rotation.y = Math.sin(t * 0.12) * 0.06;
    }

    if (pulseBeaconsRef.current) {
      const mat = pulseBeaconsRef.current.material as THREE.PointsMaterial;
      if (mat) {
        mat.size = (Math.sin(t * 3.5) * 0.04 + 0.16) * (isLowTier ? 0.85 : 1.0);
      }
    }
  });

  return (
    <group ref={horizonGroupRef}>
      <ambientLight intensity={0.9} />
      <directionalLight position={[0, 3, 2]} intensity={1.8} color="#ffffff" />
      <pointLight position={[0, 0.5, 1.5]} intensity={1.4} color="#fa5d19" />

      {/* 1. Planet Horizon Point Surface */}
      {circleTex && (
        <points>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[surfacePositions, 3]}
            />
            <bufferAttribute
              attach="attributes-color"
              args={[surfaceColors, 3]}
            />
          </bufferGeometry>
          <pointsMaterial
            size={0.085}
            map={circleTex}
            vertexColors
            transparent
            opacity={0.88}
            depthWrite={false}
            sizeAttenuation
          />
        </points>
      )}

      {/* 2. Atmosphere Glow Rim (Thin sharp line) */}
      {circleTex && (
        <points>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[atmospherePositions, 3]}
            />
            <bufferAttribute
              attach="attributes-color"
              args={[atmosphereColors, 3]}
            />
          </bufferGeometry>
          <pointsMaterial
            size={0.095}
            map={circleTex}
            vertexColors
            transparent
            opacity={0.98}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            sizeAttenuation
          />
        </points>
      )}

      {/* 2b. Atmosphere Outer Halo Haze */}
      {circleTex && (
        <points>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[haloPositions, 3]}
            />
            <bufferAttribute
              attach="attributes-color"
              args={[haloColors, 3]}
            />
          </bufferGeometry>
          <pointsMaterial
            size={0.22}
            map={circleTex}
            vertexColors
            transparent
            opacity={0.35}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            sizeAttenuation
          />
        </points>
      )}

      {/* 3. Pulsing Beacon Nodes (Orange & Green Staff) */}
      {circleTex && (
        <points ref={pulseBeaconsRef}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[beaconPositions, 3]}
            />
            <bufferAttribute
              attach="attributes-color"
              args={[beaconColors, 3]}
            />
          </bufferGeometry>
          <pointsMaterial
            size={0.16}
            map={circleTex}
            vertexColors
            transparent
            opacity={0.98}
            depthWrite={false}
            sizeAttenuation
          />
        </points>
      )}

      {/* 4. Connection Arcs */}
      <group ref={arcsGroupRef}>
        {arcLines.map((lineObj, idx) => (
          <primitive key={idx} object={lineObj} />
        ))}
      </group>
    </group>
  );
}

export default function NetworkTerrainHero({
  countCheckedIn,
  countLive,
  countStale,
  countOffline,
}: NetworkTerrainHeroProps) {
  // Option chosen: Top title bar 32px + 3D slim banner 88px = Total 120px when expanded, 32px when collapsed
  const [collapsed, setCollapsed] = useState(true);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
    try {
      const saved = localStorage.getItem('fp_hero_collapsed');
      if (saved !== null) {
        setCollapsed(saved === 'true');
      } else {
        // Default rule: height < 900px starts collapsed, >= 900px starts expanded
        setCollapsed(window.innerHeight < 900);
      }
    } catch {
      setCollapsed(window.innerHeight < 900);
    }
  }, []);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem('fp_hero_collapsed', String(next));
    } catch {
      // Ignore localStorage error
    }
    // Invalidate Leaflet map size on banner transition
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('resize'));
      setTimeout(() => window.dispatchEvent(new Event('resize')), 250);
    }
  };

  return (
    <div className="relative w-full border-b border-[var(--fp-border)] bg-[var(--fp-bg-base)] shrink-0 select-none transition-all duration-200">
      {/* Top Title Bar (Always visible, ~32px high) */}
      <div className="h-8 px-4 sm:px-6 flex items-center justify-between bg-[var(--fp-bg-panel)]/70 backdrop-blur-sm border-b border-[var(--fp-border)]/40 text-[11px] font-mono">
        <div className="flex items-center gap-2 truncate">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          <span className="font-bold tracking-wider uppercase text-[var(--fp-text-primary)] truncate">
            Không gian Mạng lưới GPS Thời gian thực
          </span>
          <span className="text-[10px] text-[var(--fp-text-muted)] hidden sm:inline truncate">
            · {countLive} trực tuyến / {countCheckedIn} vào ca
          </span>
        </div>

        <button
          type="button"
          onClick={toggleCollapsed}
          className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] text-[var(--fp-text-muted)] hover:text-white hover:bg-[var(--fp-bg-hover)] transition-colors cursor-pointer shrink-0 ml-2"
          title={collapsed ? 'Mở rộng dải 3D (88px)' : 'Thu gọn dải 3D'}
          aria-expanded={!collapsed}
        >
          <span>{collapsed ? 'Mở 3D' : 'Thu gọn'}</span>
          {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
        </button>
      </div>

      {/* Slim 3D Banner Band: Fixed height 88px, only renders WebGL when expanded */}
      {!collapsed && isClient && (
        <div className="relative h-[88px] w-full px-4 sm:px-6 flex items-center justify-between overflow-hidden bg-gradient-to-r from-zinc-950 via-[var(--fp-bg-base)] to-zinc-950">
          {/* ZONE 1 (LEFT): Title and subtext */}
          <div className="z-10 flex flex-col justify-center shrink-0 select-none min-w-[220px] max-w-[340px]">
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
              <h3 className="text-xs sm:text-[13px] font-mono font-bold tracking-wider uppercase text-[var(--fp-text-primary)] leading-tight">
                Mạng lưới GPS
              </h3>
            </div>
            <p className="text-[10px] sm:text-[11px] font-mono text-[var(--fp-text-muted)] leading-relaxed whitespace-nowrap">
              {countLive} trực tuyến · {countCheckedIn} vào ca · Vệ tinh hoạt động
            </p>
          </div>

          {/* ZONE 2 (CENTER): 3D Planet Horizon Crest Canvas (strictly contained in center) */}
          <div className="flex-1 h-[88px] relative overflow-hidden pointer-events-none mx-2 sm:mx-4">
            <SceneCanvas
              camera={{ position: [0, 0, 3.2], fov: 38 }}
              className="w-full h-full"
              enableFallbackGradient={false}
            >
              <PlanetHorizonScene
                countLive={countLive}
                countStale={countStale}
                countOffline={countOffline}
              />
            </SceneCanvas>
          </div>

          {/* ZONE 3 (RIGHT): 3 KPI chips in 1 row, situated strictly OUTSIDE canvas */}
          <div className="z-10 flex items-center gap-2 shrink-0 select-none">
            {/* Live Chip */}
            <div className="px-2.5 py-1 rounded-lg bg-zinc-900/90 border border-emerald-500/30 backdrop-blur-md flex items-center gap-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[10px] font-mono text-zinc-300">
                Live: <strong className="text-emerald-400 font-bold">{countLive}</strong>
              </span>
            </div>

            {/* Stale Chip */}
            <div className="px-2.5 py-1 rounded-lg bg-zinc-900/90 border border-amber-500/30 backdrop-blur-md flex items-center gap-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span className="text-[10px] font-mono text-zinc-300">
                Trễ: <strong className="text-amber-400 font-bold">{countStale}</strong>
              </span>
            </div>

            {/* Offline Chip */}
            <div className="px-2.5 py-1 rounded-lg bg-zinc-900/90 border border-rose-500/30 backdrop-blur-md flex items-center gap-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              <span className="text-[10px] font-mono text-zinc-300">
                Ngoại tuyến: <strong className="text-rose-400 font-bold">{countOffline}</strong>
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

