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

// Procedural circular texture for crisp, bright planet horizon points
function createCrispCircleTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.85, 'rgba(255, 255, 255, 0.4)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

// Curved planet horizon sphere emerging from the bottom
function PlanetHorizonPoints({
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
  const beaconNodesRef = useRef<THREE.Points>(null);

  const isLowTier = tier === 'low';
  const circleTex = useMemo(() => createCrispCircleTexture(), []);

  // Half-sphere planet horizon points
  const { horizonPositions, horizonColors } = useMemo(() => {
    const count = isLowTier ? 350 : 750;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    const radius = 3.6;

    // Distribute points across the top dome of a large sphere situated below
    for (let i = 0; i < count; i++) {
      // theta: 0 to 2*PI, phi: 0 to PI/3.5 (upper dome)
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() * Math.PI) / 3.4;

      const x = radius * Math.sin(phi) * Math.cos(theta);
      const y = radius * Math.cos(phi);
      const z = radius * Math.sin(phi) * Math.sin(theta);

      pos[i * 3] = x;
      pos[i * 3 + 1] = y - 2.8; // Situated so the crest rises from the bottom
      pos[i * 3 + 2] = z;

      // Bright cyan / tech teal with height-based intensity
      const brightness = 0.5 + (y / radius) * 0.55;
      cols[i * 3] = 0.22 * brightness;
      cols[i * 3 + 1] = 0.74 * brightness;
      cols[i * 3 + 2] = 0.97 * brightness;
    }
    return { horizonPositions: pos, horizonColors: cols };
  }, [isLowTier]);

  // Beacon nodes reflecting real live/stale/offline counts
  const { beaconPositions, beaconColors } = useMemo(() => {
    const totalBeacons = Math.min(24, Math.max(3, countLive + countStale + countOffline));
    const pos = new Float32Array(totalBeacons * 3);
    const cols = new Float32Array(totalBeacons * 3);
    const radius = 3.65;

    let assigned = 0;
    // Live beacons (Emerald Green)
    const liveToRender = Math.min(countLive, Math.floor(totalBeacons * 0.6));
    for (let i = 0; i < liveToRender && assigned < totalBeacons; i++) {
      const theta = (Math.random() - 0.5) * 1.8;
      const phi = (Math.random() * Math.PI) / 4.0;
      pos[assigned * 3] = radius * Math.sin(phi) * Math.cos(theta);
      pos[assigned * 3 + 1] = radius * Math.cos(phi) - 2.8;
      pos[assigned * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

      cols[assigned * 3] = 0.13;
      cols[assigned * 3 + 1] = 0.85;
      cols[assigned * 3 + 2] = 0.4;
      assigned++;
    }

    // Stale beacons (Amber Gold)
    const staleToRender = Math.min(countStale, Math.floor(totalBeacons * 0.3));
    for (let i = 0; i < staleToRender && assigned < totalBeacons; i++) {
      const theta = (Math.random() - 0.5) * 1.8;
      const phi = (Math.random() * Math.PI) / 4.0;
      pos[assigned * 3] = radius * Math.sin(phi) * Math.cos(theta);
      pos[assigned * 3 + 1] = radius * Math.cos(phi) - 2.8;
      pos[assigned * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

      cols[assigned * 3] = 0.98;
      cols[assigned * 3 + 1] = 0.72;
      cols[assigned * 3 + 2] = 0.15;
      assigned++;
    }

    // Offline / Other beacons (Rose / Coral)
    while (assigned < totalBeacons) {
      const theta = (Math.random() - 0.5) * 1.8;
      const phi = (Math.random() * Math.PI) / 4.0;
      pos[assigned * 3] = radius * Math.sin(phi) * Math.cos(theta);
      pos[assigned * 3 + 1] = radius * Math.cos(phi) - 2.8;
      pos[assigned * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

      cols[assigned * 3] = 0.95;
      cols[assigned * 3 + 1] = 0.28;
      cols[assigned * 3 + 2] = 0.35;
      assigned++;
    }

    return { beaconPositions: pos, beaconColors: cols };
  }, [countLive, countStale, countOffline]);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();

    if (horizonGroupRef.current) {
      horizonGroupRef.current.rotation.y += delta * 0.08;
    }

    if (beaconNodesRef.current) {
      const mat = beaconNodesRef.current.material as THREE.PointsMaterial;
      if (mat) {
        mat.size = (Math.sin(t * 3.5) * 0.03 + 0.16) * (isLowTier ? 0.85 : 1.0);
      }
    }
  });

  return (
    <group ref={horizonGroupRef}>
      <ambientLight intensity={0.8} />
      <directionalLight position={[0, 4, 3]} intensity={1.5} color="#ffffff" />
      <pointLight position={[0, 1, 2]} intensity={1.2} color="#fa5d19" />

      {/* Planet Horizon Point Cloud */}
      {circleTex && (
        <points>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[horizonPositions, 3]}
            />
            <bufferAttribute
              attach="attributes-color"
              args={[horizonColors, 3]}
            />
          </bufferGeometry>
          <pointsMaterial
            size={isLowTier ? 0.07 : 0.085}
            map={circleTex}
            vertexColors
            transparent
            opacity={0.85}
            depthWrite={false}
            sizeAttenuation
          />
        </points>
      )}

      {/* Pulsing Beacon Nodes */}
      {circleTex && (
        <points ref={beaconNodesRef}>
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
    </group>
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
    <div className="relative w-full border-b border-[var(--fp-border)] bg-[var(--fp-bg-base)] shrink-0 transition-all duration-300">
      {collapsed ? (
        /* Collapsed compact bar (~40px) */
        <div className="h-10 px-4 flex items-center justify-between bg-[var(--fp-bg-panel)]/80 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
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
            className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono text-[var(--fp-text-muted)] hover:text-white hover:bg-[var(--fp-bg-hover)] transition-colors cursor-pointer"
            title="Mở rộng banner 3D"
          >
            <span>Mở 3D</span>
            <ChevronDown size={13} />
          </button>
        </div>
      ) : (
        /* Full Banner: Fixed height ~115px with 3 distinct zones */
        <div className="relative h-[115px] w-full px-4 sm:px-6 flex items-center justify-between overflow-hidden bg-gradient-to-r from-zinc-950 via-[var(--fp-bg-base)] to-zinc-950">
          {/* ZONE 1 (LEFT): Title and subtext */}
          <div className="z-10 flex flex-col justify-center max-w-[280px] sm:max-w-xs shrink-0 select-none">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              <h3 className="text-xs sm:text-[13px] font-mono font-bold tracking-wider uppercase text-[var(--fp-text-primary)] leading-tight">
                Không gian Mạng lưới GPS Thời gian thực
              </h3>
            </div>
            <p className="text-[10px] sm:text-[11px] font-mono text-[var(--fp-text-muted)] leading-relaxed">
              {countLive} trực tuyến · {countCheckedIn} vào ca · Vệ tinh hoạt động
            </p>
          </div>

          {/* ZONE 2 (CENTER): 3D Planet Horizon Crest Canvas (positioned in center) */}
          <div className="absolute inset-y-0 left-1/4 right-1/4 pointer-events-none flex items-center justify-center overflow-hidden">
            <SceneCanvas
              camera={{ position: [0, 0.4, 3.2], fov: 45 }}
              className="w-full h-full"
              enableFallbackGradient={false}
            >
              <PlanetHorizonPoints
                countLive={countLive}
                countStale={countStale}
                countOffline={countOffline}
              />
            </SceneCanvas>
          </div>

          {/* ZONE 3 (RIGHT): 3 KPI chips in 1 row + Collapse button */}
          <div className="z-10 flex items-center gap-2.5 shrink-0 select-none">
            {/* Live Chip */}
            <div className="px-2.5 py-1 rounded-lg bg-zinc-900/85 border border-emerald-500/30 backdrop-blur-md flex items-center gap-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[10px] font-mono text-zinc-300">
                Live: <strong className="text-emerald-400 font-bold">{countLive}</strong>
              </span>
            </div>

            {/* Stale Chip */}
            <div className="px-2.5 py-1 rounded-lg bg-zinc-900/85 border border-amber-500/30 backdrop-blur-md flex items-center gap-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span className="text-[10px] font-mono text-zinc-300">
                Trễ: <strong className="text-amber-400 font-bold">{countStale}</strong>
              </span>
            </div>

            {/* Offline Chip */}
            <div className="px-2.5 py-1 rounded-lg bg-zinc-900/85 border border-rose-500/30 backdrop-blur-md flex items-center gap-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              <span className="text-[10px] font-mono text-zinc-300">
                Ngoại tuyến: <strong className="text-rose-400 font-bold">{countOffline}</strong>
              </span>
            </div>

            {/* Collapse Button */}
            <button
              type="button"
              onClick={toggleCollapsed}
              className="ml-1 p-1.5 rounded-lg text-[var(--fp-text-muted)] hover:text-white hover:bg-[var(--fp-bg-hover)] transition-colors cursor-pointer"
              title="Thu gọn banner 3D"
              aria-label="Thu gọn banner 3D"
            >
              <ChevronUp size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
