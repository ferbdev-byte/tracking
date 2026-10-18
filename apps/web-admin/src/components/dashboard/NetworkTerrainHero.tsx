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

// 3D Planet Horizon Scene emerging from the bottom with atmosphere glow and connection arcs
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

  // Center & Radius for the massive planet sphere emerging from bottom
  const sphereRadius = 4.8;
  const sphereCenterY = -4.25;

  // 1. Grid of planet surface dots
  const { surfacePositions, surfaceColors } = useMemo(() => {
    const pointCount = isLowTier ? 320 : 650;
    const pos = new Float32Array(pointCount * 3);
    const cols = new Float32Array(pointCount * 3);

    for (let i = 0; i < pointCount; i++) {
      // phi: 0 to PI/4 (crest of top dome)
      const phi = (Math.random() * Math.PI) / 4.2;
      const theta = (Math.random() - 0.5) * 2.8;

      const x = sphereRadius * Math.sin(phi) * Math.sin(theta);
      const y = sphereRadius * Math.cos(phi) + sphereCenterY;
      const z = sphereRadius * Math.sin(phi) * Math.cos(theta) - 1.2;

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      // Color: cyan-blue fading into deep dark
      const heightFactor = Math.max(0, (y - sphereCenterY) / sphereRadius);
      cols[i * 3] = 0.15 * heightFactor;
      cols[i * 3 + 1] = 0.65 * heightFactor;
      cols[i * 3 + 2] = 0.95 * heightFactor;
    }
    return { surfacePositions: pos, surfaceColors: cols };
  }, [isLowTier]);

  // 2. Atmosphere glow rim points (curved thin glowing line across the crest)
  const { atmospherePositions, atmosphereColors } = useMemo(() => {
    const count = isLowTier ? 80 : 160;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const theta = ((i / count) - 0.5) * 2.6; // Arc spanning the view
      const phi = Math.PI / 4.4;
      const r = sphereRadius + 0.05;

      const x = r * Math.sin(phi) * Math.sin(theta);
      const y = r * Math.cos(phi) + sphereCenterY;
      const z = r * Math.sin(phi) * Math.cos(theta) - 1.2;

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      // Dual tone glow: cyan to orange on the right
      const t = i / count;
      if (t < 0.6) {
        cols[i * 3] = 0.22;
        cols[i * 3 + 1] = 0.74;
        cols[i * 3 + 2] = 0.98;
      } else {
        cols[i * 3] = 0.98;
        cols[i * 3 + 1] = 0.45;
        cols[i * 3 + 2] = 0.15;
      }
    }
    return { atmospherePositions: pos, atmosphereColors: cols };
  }, [isLowTier]);

  // 3. Pulsing employee beacons (orange & live green) reflecting real KPI numbers
  const { beaconPositions, beaconColors, beaconCount } = useMemo(() => {
    const total = Math.min(24, Math.max(4, countLive + countStale + countOffline));
    const pos = new Float32Array(total * 3);
    const cols = new Float32Array(total * 3);

    let idx = 0;
    const liveToPlace = Math.min(countLive, Math.floor(total * 0.6));
    for (let i = 0; i < liveToPlace && idx < total; i++) {
      const theta = (Math.random() - 0.5) * 2.0;
      const phi = (Math.random() * Math.PI) / 4.6;
      const r = sphereRadius + 0.08;

      pos[idx * 3] = r * Math.sin(phi) * Math.sin(theta);
      pos[idx * 3 + 1] = r * Math.cos(phi) + sphereCenterY;
      pos[idx * 3 + 2] = r * Math.sin(phi) * Math.cos(theta) - 1.2;

      // Orange FieldPulse beacon for active field staff
      cols[idx * 3] = 0.98;
      cols[idx * 3 + 1] = 0.42;
      cols[idx * 3 + 2] = 0.12;
      idx++;
    }

    const staleToPlace = Math.min(countStale, Math.floor(total * 0.3));
    for (let i = 0; i < staleToPlace && idx < total; i++) {
      const theta = (Math.random() - 0.5) * 2.0;
      const phi = (Math.random() * Math.PI) / 4.6;
      const r = sphereRadius + 0.08;

      pos[idx * 3] = r * Math.sin(phi) * Math.sin(theta);
      pos[idx * 3 + 1] = r * Math.cos(phi) + sphereCenterY;
      pos[idx * 3 + 2] = r * Math.sin(phi) * Math.cos(theta) - 1.2;

      // Amber
      cols[idx * 3] = 0.98;
      cols[idx * 3 + 1] = 0.72;
      cols[idx * 3 + 2] = 0.15;
      idx++;
    }

    while (idx < total) {
      const theta = (Math.random() - 0.5) * 2.0;
      const phi = (Math.random() * Math.PI) / 4.6;
      const r = sphereRadius + 0.08;

      pos[idx * 3] = r * Math.sin(phi) * Math.sin(theta);
      pos[idx * 3 + 1] = r * Math.cos(phi) + sphereCenterY;
      pos[idx * 3 + 2] = r * Math.sin(phi) * Math.cos(theta) - 1.2;

      // Rose / Cyan
      cols[idx * 3] = 0.25;
      cols[idx * 3 + 1] = 0.85;
      cols[idx * 3 + 2] = 0.95;
      idx++;
    }

    return { beaconPositions: pos, beaconColors: cols, beaconCount: total };
  }, [countLive, countStale, countOffline]);

  // 4. Connection Arcs between beacons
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

      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      mid.y += 0.25; // Arc rises above surface
      mid.z += 0.15;

      const curve = new THREE.CatmullRomCurve3([p1, mid, p2]);
      const points = curve.getPoints(24);
      const geom = new THREE.BufferGeometry().setFromPoints(points);
      const mat = new THREE.LineBasicMaterial({
        color: i % 2 === 0 ? '#fa5d19' : '#38bdf8',
        transparent: true,
        opacity: 0.55,
      });

      lines.push(new THREE.Line(geom, mat));
    }
    return lines;
  }, [beaconPositions, beaconCount, isLowTier]);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();

    if (horizonGroupRef.current) {
      horizonGroupRef.current.rotation.y = Math.sin(t * 0.15) * 0.08;
    }

    if (pulseBeaconsRef.current) {
      const mat = pulseBeaconsRef.current.material as THREE.PointsMaterial;
      if (mat) {
        mat.size = (Math.sin(t * 3.5) * 0.035 + 0.14) * (isLowTier ? 0.85 : 1.0);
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
            size={0.075}
            map={circleTex}
            vertexColors
            transparent
            opacity={0.85}
            depthWrite={false}
            sizeAttenuation
          />
        </points>
      )}

      {/* 2. Atmosphere Glow Rim */}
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
            size={0.09}
            map={circleTex}
            vertexColors
            transparent
            opacity={0.95}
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
            size={0.14}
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
          <div className="z-10 flex flex-col justify-center shrink-0 select-none max-w-[240px] sm:max-w-[280px]">
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
              <h3 className="text-xs sm:text-[13px] font-mono font-bold tracking-wider uppercase text-[var(--fp-text-primary)] leading-tight truncate">
                Mạng lưới GPS
              </h3>
            </div>
            <p className="text-[10px] sm:text-[11px] font-mono text-[var(--fp-text-muted)] leading-relaxed truncate">
              {countLive} trực tuyến · {countCheckedIn} vào ca · Vệ tinh hoạt động
            </p>
          </div>

          {/* ZONE 2 (CENTER): 3D Planet Horizon Crest Canvas (strictly contained in center) */}
          <div className="flex-1 h-[88px] relative overflow-hidden pointer-events-none mx-2 sm:mx-4">
            <SceneCanvas
              camera={{ position: [0, 0, 3.2], fov: 42 }}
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

