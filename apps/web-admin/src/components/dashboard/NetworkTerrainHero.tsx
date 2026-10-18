'use client';

import React, { useRef, useMemo, useState, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import SceneCanvas from '../three/SceneCanvas';
import { useGfxQuality } from '../three/hooks/useGfxQuality';
import { ChevronUp, ChevronDown, Activity, Users, Radio, WifiOff } from 'lucide-react';

interface NetworkTerrainHeroProps {
  countCheckedIn: number;
  countLive: number;
  countStale: number;
  countOffline: number;
}

function TerrainPoints({
  countLive,
  countStale,
  countOffline,
}: {
  countLive: number;
  countStale: number;
  countOffline: number;
}) {
  const { tier } = useGfxQuality();
  const pointsRef = useRef<THREE.Points>(null);
  const employeeNodesRef = useRef<THREE.Points>(null);

  const isLowTier = tier === 'low';
  const gridW = isLowTier ? 20 : 32;
  const gridH = isLowTier ? 12 : 16;
  const totalGridPoints = gridW * gridH;

  // 1. Cyber Terrain Grid positions
  const { initialPositions, xGrid, zGrid } = useMemo(() => {
    const pos = new Float32Array(totalGridPoints * 3);
    const xCoords = new Float32Array(totalGridPoints);
    const zCoords = new Float32Array(totalGridPoints);

    let idx = 0;
    for (let i = 0; i < gridW; i++) {
      for (let j = 0; j < gridH; j++) {
        const x = (i / (gridW - 1) - 0.5) * 16;
        const z = (j / (gridH - 1) - 0.5) * 8;
        pos[idx * 3] = x;
        pos[idx * 3 + 1] = 0;
        pos[idx * 3 + 2] = z;

        xCoords[idx] = x;
        zCoords[idx] = z;
        idx++;
      }
    }
    return { initialPositions: pos, xGrid: xCoords, zGrid: zCoords };
  }, [gridW, gridH, totalGridPoints]);

  // 2. Active Employee highlight nodes on the terrain
  const { empPositions, empColors, totalEmpCount } = useMemo(() => {
    const maxNodes = Math.min(30, Math.max(4, countLive + countStale + countOffline));
    const pos = new Float32Array(maxNodes * 3);
    const colors = new Float32Array(maxNodes * 3);

    let assigned = 0;
    // Assign Live nodes (Green)
    const liveToRender = Math.min(countLive, Math.floor(maxNodes * 0.6));
    for (let i = 0; i < liveToRender && assigned < maxNodes; i++) {
      pos[assigned * 3] = (Math.random() - 0.5) * 14;
      pos[assigned * 3 + 1] = 0.3;
      pos[assigned * 3 + 2] = (Math.random() - 0.5) * 6;
      colors[assigned * 3] = 0.13;
      colors[assigned * 3 + 1] = 0.77;
      colors[assigned * 3 + 2] = 0.37;
      assigned++;
    }

    // Assign Stale nodes (Amber)
    const staleToRender = Math.min(countStale, Math.floor(maxNodes * 0.3));
    for (let i = 0; i < staleToRender && assigned < maxNodes; i++) {
      pos[assigned * 3] = (Math.random() - 0.5) * 14;
      pos[assigned * 3 + 1] = 0.3;
      pos[assigned * 3 + 2] = (Math.random() - 0.5) * 6;
      colors[assigned * 3] = 0.92;
      colors[assigned * 3 + 1] = 0.7;
      colors[assigned * 3 + 2] = 0.03;
      assigned++;
    }

    // Assign Offline nodes (Red)
    while (assigned < maxNodes) {
      pos[assigned * 3] = (Math.random() - 0.5) * 14;
      pos[assigned * 3 + 1] = 0.3;
      pos[assigned * 3 + 2] = (Math.random() - 0.5) * 6;
      colors[assigned * 3] = 0.94;
      colors[assigned * 3 + 1] = 0.27;
      colors[assigned * 3 + 2] = 0.27;
      assigned++;
    }

    return { empPositions: pos, empColors: colors, totalEmpCount: maxNodes };
  }, [countLive, countStale, countOffline]);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();

    // Wave animation on terrain points
    if (pointsRef.current) {
      const geo = pointsRef.current.geometry;
      const attr = geo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;

      for (let i = 0; i < totalGridPoints; i++) {
        const x = xGrid[i];
        const z = zGrid[i];
        // Sinusoidal rolling terrain wave
        arr[i * 3 + 1] = Math.sin(x * 0.4 + t * 0.9) * Math.cos(z * 0.5 + t * 0.7) * 0.45;
      }
      attr.needsUpdate = true;
    }

    // Pulse employee nodes
    if (employeeNodesRef.current) {
      const mat = employeeNodesRef.current.material as THREE.PointsMaterial;
      if (mat) {
        mat.size = 0.16 + Math.sin(t * 3) * 0.04;
      }
    }
  });

  return (
    <>
      <ambientLight intensity={0.4} />
      <pointLight position={[0, 4, 2]} intensity={1.5} color="#fa5d19" />

      {/* Cyber Wave Grid */}
      <points ref={pointsRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[initialPositions, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          size={isLowTier ? 0.05 : 0.065}
          color="#38bdf8"
          transparent
          opacity={0.55}
          sizeAttenuation
        />
      </points>

      {/* Employee Location Beacons on the Terrain */}
      <points ref={employeeNodesRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[empPositions, 3]}
          />
          <bufferAttribute
            attach="attributes-color"
            args={[empColors, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          size={0.16}
          vertexColors
          transparent
          opacity={0.95}
          sizeAttenuation
        />
      </points>
    </>
  );
}

export default function NetworkTerrainHero({
  countCheckedIn,
  countLive,
  countStale,
  countOffline,
}: NetworkTerrainHeroProps) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('fp_hero_collapsed');
      if (saved !== null) {
        setCollapsed(saved === 'true');
      }
    } catch {
      // Ignore localStorage error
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
  };

  return (
    <div className="relative w-full border-b border-[var(--fp-border)] bg-[var(--fp-bg-base)] overflow-hidden transition-all duration-300">
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-[var(--fp-bg-panel)]/60 backdrop-blur-sm border-b border-[var(--fp-border)]/50 z-20 relative">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
          <span className="text-[11px] font-mono font-bold tracking-wider uppercase text-[var(--fp-text-primary)]">
            Không gian Mạng lưới GPS Thời gian thực
          </span>
          <span className="text-[10px] font-mono text-[var(--fp-text-muted)] hidden sm:inline">
            · {countLive} trực tuyến / {countCheckedIn} vào ca
          </span>
        </div>

        <button
          type="button"
          onClick={toggleCollapsed}
          className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono text-[var(--fp-text-muted)] hover:text-white hover:bg-[var(--fp-bg-hover)] transition-colors cursor-pointer"
          title={collapsed ? 'Mở rộng banner 3D' : 'Thu gọn banner 3D'}
        >
          <span>{collapsed ? 'Mở 3D' : 'Thu gọn'}</span>
          {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
        </button>
      </div>

      {/* 3D Terrain Body (collapsible) */}
      {!collapsed && (
        <div className="relative w-full h-[145px] sm:h-[165px]">
          {/* WebGL Scene */}
          <div className="absolute inset-0 pointer-events-none">
            <SceneCanvas
              camera={{ position: [0, 4.2, 5.8], fov: 42 }}
              className="w-full h-full"
              enableFallbackGradient
            >
              <TerrainPoints
                countLive={countLive}
                countStale={countStale}
                countOffline={countOffline}
              />
            </SceneCanvas>
          </div>

          {/* Readout Overlay Cards */}
          <div className="absolute bottom-2 left-4 z-10 flex items-center gap-2 pointer-events-none">
            <div className="px-2.5 py-1 rounded-lg bg-zinc-950/80 border border-emerald-500/30 backdrop-blur-md flex items-center gap-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-[10px] font-mono text-zinc-300">
                Live: <strong className="text-emerald-400 font-bold">{countLive}</strong>
              </span>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-zinc-950/80 border border-amber-500/30 backdrop-blur-md flex items-center gap-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span className="text-[10px] font-mono text-zinc-300">
                Trễ: <strong className="text-amber-400 font-bold">{countStale}</strong>
              </span>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-zinc-950/80 border border-rose-500/30 backdrop-blur-md flex items-center gap-1.5 shadow-sm">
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
