'use client';

import React, { useRef, useMemo, useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import SceneCanvas from '../three/SceneCanvas';
import { useGfxQuality } from '../three/hooks/useGfxQuality';
import { useReducedMotion } from '../three/hooks/useReducedMotion';
import ScrambleText from '../fx/ScrambleText';
import { ChevronUp, ChevronDown } from '@/icons';
import '../calm/dashboard/calm-dashboard.css';
import VisualGuide from '../guide/VisualGuide';

export type KpiCategory = 'CHECKED_IN' | 'LIVE' | 'STALE' | 'OFFLINE';

/** Nhịp GPS hôm nay: chỉ tên/thời điểm khi đang trong khung giờ GPS (quy tắc quyền riêng tư giữ nguyên). */
export interface GpsPulse {
  inWindow: boolean;
  nextBoundary: number;
  now: number;
  latest: { name: string; t: number } | null;
  stalest: { id: string; name: string; t: number } | null;
}

export interface NetworkTerrainHeroProps {
  countCheckedIn: number;
  countLive: number;
  countStale: number;
  countOffline: number;
  hoveredKpi?: KpiCategory | null;
  pulse?: GpsPulse;
  onSelectEmployee?: (id: string) => void;
}

// Global banner canvas active tracker to ensure at most 1 WebGL canvas exists across the page
let _isBannerCanvasActive = false;
const bannerSubscribers = new Set<(active: boolean) => void>();

export function getIsBannerCanvasActive() {
  return _isBannerCanvasActive;
}

export function subscribeBannerCanvas(callback: (active: boolean) => void) {
  bannerSubscribers.add(callback);
  return () => {
    bannerSubscribers.delete(callback);
  };
}

function setBannerCanvasActive(active: boolean) {
  if (_isBannerCanvasActive !== active) {
    _isBannerCanvasActive = active;
    bannerSubscribers.forEach((cb) => cb(active));
  }
}

// Procedural circular texture for crisp, bright, round dots
function createCrispRoundDotTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.98)');
  grad.addColorStop(0.70, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Static SVG Fallback for Tier 'off' or Reduced Motion
function StaticHorizonSvg() {
  return (
    <div className="w-full h-[72px] relative overflow-hidden bg-gradient-to-b from-zinc-950 via-zinc-950/90 to-zinc-900/60 select-none">
      <svg
        className="w-full h-full"
        viewBox="0 0 1200 72"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="atmoGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00f5ff" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#fa5d19" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="planetFill" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0369a1" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#020617" stopOpacity="0.8" />
          </linearGradient>
          <linearGradient id="haloGlow" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00f5ff" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#fa5d19" stopOpacity="0.3" />
          </linearGradient>
        </defs>

        {/* Ambient Halo */}
        <path
          d="M 0 68 Q 600 8 1200 68 L 1200 72 L 0 72 Z"
          fill="url(#haloGlow)"
          className="blur-sm"
        />

        {/* Planet Surface Body */}
        <path
          d="M 0 68 Q 600 12 1200 68 L 1200 72 L 0 72 Z"
          fill="url(#planetFill)"
        />

        {/* Atmosphere Glowing Crest Line */}
        <path
          d="M 0 68 Q 600 12 1200 68"
          fill="none"
          stroke="url(#atmoGrad)"
          strokeWidth="2.2"
        />

        {/* Sample Static Nodes */}
        <circle cx="280" cy="42" r="3" fill="#10b981" />
        <circle cx="420" cy="27" r="3.5" fill="#fa5d19" />
        <circle cx="600" cy="18" r="3.5" fill="#38bdf8" />
        <circle cx="780" cy="28" r="3" fill="#f59e0b" />
        <circle cx="920" cy="44" r="3" fill="#ef4444" />

        {/* Sample Connection Arc */}
        <path
          d="M 420 27 Q 510 6 600 18"
          fill="none"
          stroke="#fa5d19"
          strokeWidth="1.2"
          strokeDasharray="4 2"
          opacity="0.7"
        />
        <path
          d="M 600 18 Q 690 9 780 28"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="1.2"
          strokeDasharray="4 2"
          opacity="0.7"
        />
      </svg>
    </div>
  );
}

// 3D Planet Horizon Scene: Grand sweeping celestial crest spanning the entire banner
function PlanetHorizonScene({
  countCheckedIn,
  countLive,
  countStale,
  countOffline,
  hoveredKpi,
  mousePosRef,
}: {
  countCheckedIn: number;
  countLive: number;
  countStale: number;
  countOffline: number;
  hoveredKpi?: KpiCategory | null;
  mousePosRef: React.RefObject<{ x: number; y: number }>;
}) {
  const { tier } = useGfxQuality();
  const horizonGroupRef = useRef<THREE.Group>(null);
  const stardustRef = useRef<THREE.Points>(null);
  const scanBeamRef = useRef<THREE.Line>(null);
  const pulseBeaconsRef = useRef<THREE.Points>(null);
  const sat1Ref = useRef<THREE.Group>(null);
  const sat2Ref = useRef<THREE.Group>(null);
  const arcsGroupRef = useRef<THREE.Group>(null);
  const arcPhotonsRef = useRef<THREE.Points>(null);

  const isLowTier = tier === 'low';
  const circleTex = useMemo(() => createCrispRoundDotTexture(), []);

  // Geometry: Grand planetary horizon with huge radius 64.0, gently arching across the full width
  const sphereRadius = 64.0;
  const sphereCenterY = 0.26 - 64.0; // Crest peaks at y = +0.26 in center

  // 1. Atmosphere glow rim & halo (locked directly to the grand horizon crest)
  const { atmospherePositions, atmosphereColors, haloPositions, haloColors } = useMemo(() => {
    const count = isLowTier ? 140 : 280;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);

    const haloCount = Math.floor(count * 0.65);
    const hPos = new Float32Array(haloCount * 3);
    const hCols = new Float32Array(haloCount * 3);

    const r = sphereRadius + 0.03;
    const rHalo = sphereRadius + 0.09;

    for (let i = 0; i < count; i++) {
      const t = i / count;
      // x sweeps across the ultra-wide banner from -18.0 to +18.0
      const x = (t - 0.5) * 36.0;
      const yVal = Math.sqrt(Math.max(0, r * r - x * x));
      const y = sphereCenterY + yVal;
      const z = 0.02;

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      // Dual-tone: Electric cyan on left, sky blue in center, glowing solar orange on right
      if (t < 0.42) {
        cols[i * 3] = 0.0;
        cols[i * 3 + 1] = 0.92;
        cols[i * 3 + 2] = 1.0;
      } else if (t < 0.62) {
        const ratio = (t - 0.42) / 0.20;
        cols[i * 3] = ratio * 0.98;
        cols[i * 3 + 1] = 0.92 * (1 - ratio * 0.45);
        cols[i * 3 + 2] = 1.0 * (1 - ratio * 0.85);
      } else {
        cols[i * 3] = 0.98;
        cols[i * 3 + 1] = 0.45;
        cols[i * 3 + 2] = 0.12;
      }
    }

    for (let i = 0; i < haloCount; i++) {
      const t = i / haloCount;
      const x = (t - 0.5) * 34.0;
      const y = sphereCenterY + Math.sqrt(Math.max(0, rHalo * rHalo - x * x));
      const z = 0.0;

      hPos[i * 3] = x;
      hPos[i * 3 + 1] = y;
      hPos[i * 3 + 2] = z;

      hCols[i * 3] = t < 0.5 ? 0.05 : 0.95;
      hCols[i * 3 + 1] = t < 0.5 ? 0.72 : 0.42;
      hCols[i * 3 + 2] = t < 0.5 ? 0.98 : 0.12;
    }

    return { atmospherePositions: pos, atmosphereColors: cols, haloPositions: hPos, haloColors: hCols };
  }, [isLowTier]);

  // 2. Dense grid of planet surface dots filling the body directly beneath the atmosphere line
  const { surfacePositions, surfaceColors, surfaceCount } = useMemo(() => {
    const pointCount = isLowTier ? 550 : 1250;
    const pos = new Float32Array(pointCount * 3);
    const cols = new Float32Array(pointCount * 3);

    for (let i = 0; i < pointCount; i++) {
      const x = (Math.random() - 0.5) * 36.0;
      const yCrest = sphereCenterY + Math.sqrt(Math.max(0, sphereRadius * sphereRadius - x * x));
      const depth = Math.pow(Math.random(), 1.4) * 0.75;
      const y = yCrest - depth;
      const z = Math.sqrt(Math.max(0, depth * 0.40));

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      // Bright cyan/white near crest, fading to deep space navy deeper down
      const t = 1.0 - Math.min(1, depth / 0.65);
      cols[i * 3] = 0.12 * t;
      cols[i * 3 + 1] = 0.50 * t + 0.12;
      cols[i * 3 + 2] = 0.88 * t + 0.12;
    }
    return { surfacePositions: pos, surfaceColors: cols, surfaceCount: pointCount };
  }, [isLowTier]);

  // 3. Stardust particles drifting in space above the horizon
  const { starPositions, starColors, starCount } = useMemo(() => {
    const count = isLowTier ? 25 : 55;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 36.0;
      const y = 0.35 + Math.random() * 0.70;
      const z = -0.5 + Math.random() * 0.8;

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      const brightness = 0.4 + Math.random() * 0.55;
      cols[i * 3] = brightness;
      cols[i * 3 + 1] = brightness * 0.95;
      cols[i * 3 + 2] = brightness * 1.1;
    }
    return { starPositions: pos, starColors: cols, starCount: count };
  }, [isLowTier]);

  // 4. Scan beam geometry (thin vertical laser curtain arching across the horizon)
  const scanBeamLine = useMemo(() => {
    if (isLowTier) return null;
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const frac = i / 16;
      points.push(new THREE.Vector3(0, frac * 0.8, frac * 0.2));
    }
    const geom = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Line(geom, mat);
  }, [isLowTier]);

  // 5. Pulsing employee beacons (reflecting real KPI counts: Green=Live, Yellow=Stale, Red=Offline, Orange=CheckedIn)
  const { beaconPositions, beaconBaseColors, beaconCategories, beaconCount } = useMemo(() => {
    // Determine counts per category
    const greenCount = countLive > 0 ? Math.min(12, Math.max(1, countLive)) : 0;
    const staleCount = countStale > 0 ? Math.min(8, Math.max(1, countStale)) : 0;
    const offlineCount = countOffline > 0 ? Math.min(6, Math.max(1, countOffline)) : 0;
    const staffCount = countCheckedIn > 0 ? Math.min(8, Math.max(1, countCheckedIn)) : 0;

    const total = greenCount + staleCount + offlineCount + staffCount;

    // If all are 0, render 4 dim background nodes so scene is not empty
    const actualTotal = total > 0 ? total : 4;
    const pos = new Float32Array(actualTotal * 3);
    const cols = new Float32Array(actualTotal * 3);
    const cats: KpiCategory[] = [];

    let idx = 0;

    // Place Green (Live)
    for (let i = 0; i < greenCount; i++) {
      const x = -10.0 + (i / Math.max(1, greenCount - 1)) * 20.0 + (Math.random() - 0.5) * 1.5;
      const yCrest = sphereCenterY + Math.sqrt(Math.max(0, sphereRadius * sphereRadius - x * x));
      const depth = 0.05 + Math.random() * 0.16;
      pos[idx * 3] = x;
      pos[idx * 3 + 1] = yCrest - depth;
      pos[idx * 3 + 2] = Math.sqrt(depth * 0.40) + 0.05;

      cols[idx * 3] = 0.0;
      cols[idx * 3 + 1] = 0.95;
      cols[idx * 3 + 2] = 0.55; // Emerald / live green
      cats.push('LIVE');
      idx++;
    }

    // Place Yellow (Stale)
    for (let i = 0; i < staleCount; i++) {
      const x = -8.0 + (i / Math.max(1, staleCount - 1)) * 16.0 + (Math.random() - 0.5) * 1.8;
      const yCrest = sphereCenterY + Math.sqrt(Math.max(0, sphereRadius * sphereRadius - x * x));
      const depth = 0.05 + Math.random() * 0.16;
      pos[idx * 3] = x;
      pos[idx * 3 + 1] = yCrest - depth;
      pos[idx * 3 + 2] = Math.sqrt(depth * 0.40) + 0.05;

      cols[idx * 3] = 0.98;
      cols[idx * 3 + 1] = 0.72;
      cols[idx * 3 + 2] = 0.12; // Warning amber
      cats.push('STALE');
      idx++;
    }

    // Place Red (Offline)
    for (let i = 0; i < offlineCount; i++) {
      const x = -9.0 + (i / Math.max(1, offlineCount - 1)) * 18.0 + (Math.random() - 0.5) * 1.8;
      const yCrest = sphereCenterY + Math.sqrt(Math.max(0, sphereRadius * sphereRadius - x * x));
      const depth = 0.05 + Math.random() * 0.16;
      pos[idx * 3] = x;
      pos[idx * 3 + 1] = yCrest - depth;
      pos[idx * 3 + 2] = Math.sqrt(depth * 0.40) + 0.05;

      cols[idx * 3] = 0.98;
      cols[idx * 3 + 1] = 0.22;
      cols[idx * 3 + 2] = 0.28; // Alert rose / red
      cats.push('OFFLINE');
      idx++;
    }

    // Place Orange (Checked in staff)
    for (let i = 0; i < staffCount; i++) {
      const x = -11.0 + (i / Math.max(1, staffCount - 1)) * 22.0 + (Math.random() - 0.5) * 1.5;
      const yCrest = sphereCenterY + Math.sqrt(Math.max(0, sphereRadius * sphereRadius - x * x));
      const depth = 0.05 + Math.random() * 0.16;
      pos[idx * 3] = x;
      pos[idx * 3 + 1] = yCrest - depth;
      pos[idx * 3 + 2] = Math.sqrt(depth * 0.40) + 0.05;

      cols[idx * 3] = 0.98;
      cols[idx * 3 + 1] = 0.42;
      cols[idx * 3 + 2] = 0.12; // FieldPulse orange
      cats.push('CHECKED_IN');
      idx++;
    }

    // Fallback if all 0
    while (idx < actualTotal) {
      const x = (idx - 1.5) * 4.0;
      const yCrest = sphereCenterY + Math.sqrt(Math.max(0, sphereRadius * sphereRadius - x * x));
      pos[idx * 3] = x;
      pos[idx * 3 + 1] = yCrest - 0.10;
      pos[idx * 3 + 2] = 0.06;

      cols[idx * 3] = 0.35;
      cols[idx * 3 + 1] = 0.45;
      cols[idx * 3 + 2] = 0.55;
      cats.push('CHECKED_IN');
      idx++;
    }

    return {
      beaconPositions: pos,
      beaconBaseColors: cols,
      beaconCategories: cats,
      beaconCount: actualTotal,
    };
  }, [countCheckedIn, countLive, countStale, countOffline]);

  // Dynamic colors & sizes based on hoveredKpi
  const dynamicBeaconColors = useMemo(() => {
    const cols = new Float32Array(beaconCount * 3);
    for (let i = 0; i < beaconCount; i++) {
      const cat = beaconCategories[i];
      const isMatch = hoveredKpi === cat;
      const dim = hoveredKpi && !isMatch;

      const factor = isMatch ? 1.35 : dim ? 0.22 : 1.0;
      cols[i * 3] = Math.min(1.0, beaconBaseColors[i * 3] * factor);
      cols[i * 3 + 1] = Math.min(1.0, beaconBaseColors[i * 3 + 1] * factor);
      cols[i * 3 + 2] = Math.min(1.0, beaconBaseColors[i * 3 + 2] * factor);
    }
    return cols;
  }, [beaconCount, beaconBaseColors, beaconCategories, hoveredKpi]);

  // 6. Connection Arcs between beacons (4-6 arcs with flying light photons)
  const { arcLines, arcCurves } = useMemo(() => {
    if (isLowTier || beaconCount < 2) return { arcLines: [], arcCurves: [] };
    const lines: THREE.Line[] = [];
    const curves: THREE.CatmullRomCurve3[] = [];
    const count = Math.min(6, Math.floor(beaconCount / 2));

    for (let i = 0; i < count; i++) {
      const i1 = i * 2;
      const i2 = Math.min(beaconCount - 1, i * 2 + 1);
      if (i1 === i2) continue;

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

      const dist = p1.distanceTo(p2);
      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      // Arc rises into space above the horizon
      mid.y += Math.min(0.42, 0.14 + dist * 0.08);
      mid.z += 0.16;

      const curve = new THREE.CatmullRomCurve3([p1, mid, p2]);
      curves.push(curve);

      const points = curve.getPoints(24);
      const geom = new THREE.BufferGeometry().setFromPoints(points);
      const mat = new THREE.LineBasicMaterial({
        color: i % 2 === 0 ? '#fa5d19' : '#38bdf8',
        transparent: true,
        opacity: 0.55,
      });

      lines.push(new THREE.Line(geom, mat));
    }
    return { arcLines: lines, arcCurves: curves };
  }, [beaconPositions, beaconCount, isLowTier]);

  // Photons running along the arcs
  const photonPositions = useMemo(() => {
    return new Float32Array(Math.max(1, arcCurves.length) * 3);
  }, [arcCurves.length]);

  // 7. Satellite Models (Nodes + 4 trail points each)
  const sat1TrailPositions = useMemo(() => new Float32Array(5 * 3), []);
  const sat2TrailPositions = useMemo(() => new Float32Array(5 * 3), []);

  useFrame((state) => {
    // Check if tab is hidden to save GPU cycles
    if (typeof document !== 'undefined' && document.hidden) return;

    const t = state.clock.getElapsedTime();

    // 1. Mouse Parallax Tilt (bounded to max 0.025 rad)
    if (horizonGroupRef.current) {
      const mouse = mousePosRef.current || { x: 0, y: 0 };
      const targetTiltY = mouse.x * 0.035;
      const targetTiltX = -mouse.y * 0.022;
      horizonGroupRef.current.rotation.y = THREE.MathUtils.lerp(
        horizonGroupRef.current.rotation.y,
        targetTiltY,
        0.05
      );
      horizonGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        horizonGroupRef.current.rotation.x,
        targetTiltX,
        0.05
      );
    }

    // 2. Scan Beam: sweeps across every 5 seconds
    if (scanBeamRef.current && !isLowTier) {
      const scanProgress = (t % 5.0) / 5.0;
      const scanX = (scanProgress - 0.5) * 36.0;
      scanBeamRef.current.position.x = scanX;

      const yCrest = sphereCenterY + Math.sqrt(Math.max(0, sphereRadius * sphereRadius - scanX * scanX));
      scanBeamRef.current.position.y = yCrest - 0.40;
    }

    // 3. Stardust gentle horizontal drift
    if (stardustRef.current) {
      stardustRef.current.position.x = (Math.sin(t * 0.05) * 0.4);
    }

    // 4. Satellite 1 (Left to Right orbit)
    if (sat1Ref.current && !isLowTier) {
      const s1Prog = (t * 0.065) % 1.0;
      const s1X = (s1Prog - 0.5) * 36.0;
      const s1Y = 0.54 + Math.sin(s1X * 0.14) * 0.10;
      sat1Ref.current.position.set(s1X, s1Y, 0.35);

      // Update trail positions
      for (let i = 0; i < 5; i++) {
        const trProg = ((t * 0.065) - i * 0.008 + 1.0) % 1.0;
        const trX = (trProg - 0.5) * 36.0;
        const trY = 0.54 + Math.sin(trX * 0.14) * 0.10;
        sat1TrailPositions[i * 3] = trX;
        sat1TrailPositions[i * 3 + 1] = trY;
        sat1TrailPositions[i * 3 + 2] = 0.35;
      }
    }

    // 5. Satellite 2 (Right to Left polar slant)
    if (sat2Ref.current && !isLowTier) {
      const s2Prog = (t * 0.048 + 0.5) % 1.0;
      const s2X = 18.0 - s2Prog * 36.0;
      const s2Y = 0.68 + Math.cos(s2X * 0.12) * 0.08;
      sat2Ref.current.position.set(s2X, s2Y, 0.25);

      for (let i = 0; i < 5; i++) {
        const trProg = ((t * 0.048 + 0.5) - i * 0.008 + 1.0) % 1.0;
        const trX = 18.0 - trProg * 36.0;
        const trY = 0.68 + Math.cos(trX * 0.12) * 0.08;
        sat2TrailPositions[i * 3] = trX;
        sat2TrailPositions[i * 3 + 1] = trY;
        sat2TrailPositions[i * 3 + 2] = 0.25;
      }
    }

    // 6. Arc Running Light Photons
    if (arcPhotonsRef.current && arcCurves.length > 0) {
      const geom = arcPhotonsRef.current.geometry;
      const posAttr = geom.getAttribute('position') as THREE.BufferAttribute;
      if (posAttr) {
        for (let i = 0; i < arcCurves.length; i++) {
          const prog = ((t * 0.45 + i * 0.22) % 1.0);
          const p = arcCurves[i].getPointAt(prog);
          posAttr.setXYZ(i, p.x, p.y, p.z);
        }
        posAttr.needsUpdate = true;
      }
    }

    // 7. Beacon Node Pulse Animation & Slow Red Blink
    if (pulseBeaconsRef.current) {
      const mat = pulseBeaconsRef.current.material as THREE.PointsMaterial;
      if (mat) {
        // Enlarge slightly when a KPI is hovered
        const baseSize = hoveredKpi ? 0.20 : 0.15;
        const pulse = Math.sin(t * 3.5) * 0.035;
        mat.size = (baseSize + pulse) * (isLowTier ? 0.85 : 1.0);
      }
    }
  });

  return (
    <group ref={horizonGroupRef}>
      <ambientLight intensity={0.9} />
      <directionalLight position={[0, 4, 3]} intensity={1.8} color="#ffffff" />
      <pointLight position={[0, 0.6, 2.0]} intensity={1.5} color="#fa5d19" />

      {/* 1. Stardust Particles in Space */}
      {circleTex && (
        <points ref={stardustRef}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[starPositions, 3]} />
            <bufferAttribute attach="attributes-color" args={[starColors, 3]} />
          </bufferGeometry>
          <pointsMaterial
            size={0.06}
            map={circleTex}
            vertexColors
            transparent
            opacity={0.65}
            depthWrite={false}
          />
        </points>
      )}

      {/* 2. Planet Horizon Surface Grid Dots */}
      {circleTex && (
        <points>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[surfacePositions, 3]} />
            <bufferAttribute attach="attributes-color" args={[surfaceColors, 3]} />
          </bufferGeometry>
          <pointsMaterial
            size={0.09}
            map={circleTex}
            vertexColors
            transparent
            opacity={0.92}
            depthWrite={false}
            sizeAttenuation
          />
        </points>
      )}

      {/* 3. Atmosphere Glow Rim (Sharp brilliant line) */}
      {circleTex && (
        <points>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[atmospherePositions, 3]} />
            <bufferAttribute attach="attributes-color" args={[atmosphereColors, 3]} />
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

      {/* 3b. Atmosphere Corona Halo Haze */}
      {circleTex && (
        <points>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[haloPositions, 3]} />
            <bufferAttribute attach="attributes-color" args={[haloColors, 3]} />
          </bufferGeometry>
          <pointsMaterial
            size={0.24}
            map={circleTex}
            vertexColors
            transparent
            opacity={0.42}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            sizeAttenuation
          />
        </points>
      )}

      {/* 4. Scan Beam Line (Sweeps across surface every 5s) */}
      {scanBeamLine && <primitive ref={scanBeamRef} object={scanBeamLine} />}

      {/* 5. Pulsing KPI Employee Beacons (Green, Yellow, Red, Orange) */}
      {circleTex && (
        <points ref={pulseBeaconsRef}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[beaconPositions, 3]} />
            <bufferAttribute attach="attributes-color" args={[dynamicBeaconColors, 3]} />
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

      {/* 6. Connection Arcs between beacons */}
      <group ref={arcsGroupRef}>
        {arcLines.map((lineObj, idx) => (
          <primitive key={idx} object={lineObj} />
        ))}
      </group>

      {/* 6b. Photons running along arcs */}
      {circleTex && arcCurves.length > 0 && (
        <points ref={arcPhotonsRef}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[photonPositions, 3]} />
          </bufferGeometry>
          <pointsMaterial
            size={0.14}
            color="#ffffff"
            map={circleTex}
            transparent
            opacity={0.95}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </points>
      )}

      {/* 7. Satellites in Orbit with Light Trails (Omitted on Low Tier) */}
      {!isLowTier && (
        <>
          {/* Satellite 1 */}
          <group ref={sat1Ref}>
            <mesh>
              <sphereGeometry args={[0.045, 8, 8]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
            <pointLight intensity={1.2} distance={0.8} color="#00f5ff" />
          </group>

          {/* Satellite 2 */}
          <group ref={sat2Ref}>
            <mesh>
              <sphereGeometry args={[0.04, 8, 8]} />
              <meshBasicMaterial color="#fde047" />
            </mesh>
            <pointLight intensity={1.0} distance={0.8} color="#fa5d19" />
          </group>
        </>
      )}
    </group>
  );
}

const clockVN = (t: number) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
const dayVN = (t: number) => Math.floor((t + 25200000) / 86400000);
const ago = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : `${Math.floor(m / 60)} giờ ${m % 60} phút trước`;
};
const lost = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60000));
  return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ ${m % 60} phút`;
};

/** Bốn ô thông tin của "Nhịp GPS hôm nay", luôn hiện kể cả khi dải 3D thu gọn. */
function GpsPulseFacts({ pulse, countCheckedIn, countLive, onSelectEmployee }: { pulse: GpsPulse; countCheckedIn: number; countLive: number; onSelectEmployee?: (id: string) => void }) {
  const { inWindow, nextBoundary, now, latest, stalest } = pulse;
  const nextText = `${clockVN(nextBoundary)}${dayVN(nextBoundary) !== dayVN(now) ? ' sáng mai' : ''}`;
  const coverage = countCheckedIn > 0 ? Math.min(100, Math.round((countLive / countCheckedIn) * 100)) : 0;
  return (
    <div className="calm-db-pulse" aria-label="Nhịp GPS hôm nay">
      <div className="calm-db-pulse-item" data-tone={inWindow ? 'ok' : 'mute'}>
        <span className="calm-db-pulse-k">Khung giờ GPS</span>
        <span className="calm-db-pulse-v">{inWindow ? 'Đang theo dõi' : 'Đang tạm dừng'}</span>
        <span className="calm-db-pulse-n">{inWindow ? `Tạm dừng lúc ${nextText}` : `Bảo vệ quyền riêng tư · mở lại ${nextText}`}</span>
      </div>
      {inWindow ? (
        <div className="calm-db-pulse-item" data-tone={countCheckedIn === 0 ? 'mute' : coverage >= 80 ? 'ok' : 'warn'}>
          <span className="calm-db-pulse-k">Đang gửi GPS</span>
          <span className="calm-db-pulse-v">{countCheckedIn === 0 ? 'Chưa ai vào ca' : `${countLive}/${countCheckedIn} người trong ca`}</span>
          <span className="calm-db-pulse-bar" aria-hidden="true"><span style={{ width: `${coverage}%` }} /></span>
        </div>
      ) : (
        <div className="calm-db-pulse-item" data-tone="mute">
          <span className="calm-db-pulse-k">Trong ca</span>
          <span className="calm-db-pulse-v">{countCheckedIn === 0 ? 'Chưa ai vào ca' : `${countCheckedIn} người`}</span>
          <span className="calm-db-pulse-n">GPS tạm dừng nên không đếm tín hiệu</span>
        </div>
      )}
      <div className="calm-db-pulse-item" data-tone="info">
        <span className="calm-db-pulse-k">Tín hiệu mới nhất</span>
        <span className="calm-db-pulse-v">{inWindow && latest ? ago(now - latest.t) : '—'}</span>
        <span className="calm-db-pulse-n truncate">{inWindow ? latest?.name ?? 'Chưa có tín hiệu trong khung giờ' : 'Ẩn ngoài khung giờ GPS'}</span>
      </div>
      {inWindow && stalest ? (
        <button type="button" className="calm-db-pulse-item calm-db-pulse-item--btn" data-tone="danger" onClick={() => onSelectEmployee?.(stalest.id)} title="Mở nhân viên trên bản đồ">
          <span className="calm-db-pulse-k">Cần chú ý</span>
          <span className="calm-db-pulse-v truncate">{stalest.name}</span>
          <span className="calm-db-pulse-n">Mất tín hiệu {lost(now - stalest.t)} · bấm để xem</span>
        </button>
      ) : (
        <div className="calm-db-pulse-item" data-tone={inWindow ? 'ok' : 'mute'}>
          <span className="calm-db-pulse-k">Cần chú ý</span>
          <span className="calm-db-pulse-v">{inWindow ? 'Không ai mất tín hiệu' : '—'}</span>
          <span className="calm-db-pulse-n">{inWindow ? 'Mọi người trong ca đều đang gửi GPS' : 'Theo dõi lại khi mở khung giờ'}</span>
        </div>
      )}
    </div>
  );
}

export default function NetworkTerrainHero({
  countCheckedIn,
  countLive,
  countStale,
  countOffline,
  hoveredKpi,
  pulse,
  onSelectEmployee,
}: NetworkTerrainHeroProps) {
  // Option: Top bar 32px + 3D Scene ~72px = Total 104px when expanded; 32px when collapsed
  const [collapsed, setCollapsed] = useState(true);
  const [isClient, setIsClient] = useState(false);
  const mousePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const { tier } = useGfxQuality();
  const prefersReduced = useReducedMotion();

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

  // Sync global banner canvas active state
  useEffect(() => {
    if (!collapsed && tier !== 'off' && !prefersReduced) {
      setBannerCanvasActive(true);
    } else {
      setBannerCanvasActive(false);
    }
    return () => {
      setBannerCanvasActive(false);
    };
  }, [collapsed, tier, prefersReduced]);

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

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    mousePosRef.current = { x, y };
  }, []);

  const handleMouseLeave = useCallback(() => {
    mousePosRef.current = { x: 0, y: 0 };
  }, []);

  const is3DDisabled = tier === 'off' || prefersReduced;

  return (
    <section
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="calm-card calm-db-hero"
      aria-label="Nhịp GPS hôm nay"
    >
      {/* DB-030 · hàng tiêu đề 32 px, luôn hiện (mặc định gọn) */}
      <div className="calm-db-hero-row">
        <span className="calm-db-hero-dot animate-pulse" aria-hidden="true" />
        {/* ScrambleText decoding once on mount (web restyle 06/11/2026: chữ thường thay chữ in hoa) */}
        <ScrambleText
          text="Nhịp GPS hôm nay"
          duration={1200}
          loop={false}
          monospace={false}
          className="calm-db-hero-title truncate"
        />
        <span style={{ flex: 1 }} />
        {/* B239 · the team map with the day's figures of the people on shift */}
        <Link href="/employees/vi-tri-ca-doi" className="calm-btn calm-btn--sm">Vị trí cả đội</Link>
        <VisualGuide area="dashboard" />
        {/* DB-031 · nút mở / thu gọn, lưu fp_hero_collapsed, phát resize */}
        <button
          type="button"
          onClick={toggleCollapsed}
          className="calm-btn calm-btn--sm"
          title={collapsed ? 'Hiện không gian 3D (104px)' : 'Thu gọn dải 3D'}
          aria-expanded={!collapsed}
        >
          <span>{collapsed ? 'Hiện không gian 3D' : 'Thu gọn'}</span>
          {collapsed ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronUp size={13} aria-hidden="true" />}
        </button>
      </div>

      {pulse && <GpsPulseFacts pulse={pulse} countCheckedIn={countCheckedIn} countLive={countLive} onSelectEmployee={onSelectEmployee} />}

      {/* DB-032/033 · dải 3D 72 px (tổng 104 px) khi mở; fallback SVG khi tắt đồ họa / giảm chuyển động */}
      {!collapsed && isClient && (
        <div className="calm-db-hero-band">
          {is3DDisabled ? (
            /* Static SVG fallback for Off tier or reduced motion */
            <StaticHorizonSvg />
          ) : (
            /* Full-width 3D Canvas spanning from left edge to right edge */
            <div className="w-full h-[72px] relative pointer-events-none">
              <SceneCanvas
                camera={{ position: [0, 0, 4.0], fov: 32 }}
                className="w-full h-full"
                enableFallbackGradient={false}
              >
                <PlanetHorizonScene
                  countCheckedIn={countCheckedIn}
                  countLive={countLive}
                  countStale={countStale}
                  countOffline={countOffline}
                  hoveredKpi={hoveredKpi}
                  mousePosRef={mousePosRef}
                />
              </SceneCanvas>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
