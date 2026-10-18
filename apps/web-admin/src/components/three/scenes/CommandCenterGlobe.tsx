'use client';

import React, { useRef, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useGfxQuality } from '../hooks/useGfxQuality';

interface CommandCenterGlobeProps {
  isPasswordFocused?: boolean;
  isSuccess?: boolean;
  isError?: boolean;
  mousePos?: { x: number; y: number };
}

// Procedural soft-edge circular texture for globe dot matrix (round points)
function createSoftCircleTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.9)');
  grad.addColorStop(0.8, 'rgba(255, 255, 255, 0.35)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

// Procedural glowing halo texture for employee beacon nodes
function createHaloCircleTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(250, 93, 25, 0.95)');
  grad.addColorStop(0.7, 'rgba(250, 93, 25, 0.4)');
  grad.addColorStop(1, 'rgba(250, 93, 25, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

// Fibonacci sphere points with front/back brightness depth shading
function createFibonacciGlobe(count: number, radius: number) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const phi = Math.PI * (3 - Math.sqrt(5)); // Golden angle

  // Base cyan-blue color
  const baseR = 0.22;
  const baseG = 0.74;
  const baseB = 0.97;

  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = phi * i;

    const x = Math.cos(theta) * radiusAtY;
    const z = Math.sin(theta) * radiusAtY;

    positions[i * 3] = x * radius;
    positions[i * 3 + 1] = y * radius;
    positions[i * 3 + 2] = z * radius;

    // Back of the globe is darker (z < 0), front is brighter (z > 0)
    const depthFactor = THREE.MathUtils.clamp((z + 1.0) * 0.5, 0.2, 1.0);
    const variation = 0.85 + Math.random() * 0.3;
    const finalFactor = depthFactor * variation;

    colors[i * 3] = baseR * finalFactor;
    colors[i * 3 + 1] = baseG * finalFactor;
    colors[i * 3 + 2] = baseB * finalFactor;
  }

  return { positions, colors };
}

// Low-profile connection arcs hugging sphere surface tightly
function createHuggingArc(p1: THREE.Vector3, p2: THREE.Vector3, altitude = 1.06, segments = 20) {
  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  const midLen = mid.length();
  if (midLen > 0.0001) {
    mid.normalize().multiplyScalar(altitude * Math.max(p1.length(), p2.length()));
  }
  const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
  return curve.getPoints(segments);
}

export default function CommandCenterGlobe({
  isPasswordFocused = false,
  isSuccess = false,
  isError = false,
  mousePos = { x: 0, y: 0 },
}: CommandCenterGlobeProps) {
  const { tier } = useGfxQuality();
  const globeGroupRef = useRef<THREE.Group>(null);
  const equatorRingRef = useRef<THREE.Group>(null);
  const employeeNodesRef = useRef<THREE.Points>(null);
  const arcsGroupRef = useRef<THREE.Group>(null);
  const { camera, size } = useThree();

  // Bán kính địa cầu chuẩn xác (đường kính 3.2 world space)
  const radius = 1.6;
  const isLowTier = tier === 'low';

  // Procedural soft round textures
  const softCircleTex = useMemo(() => createSoftCircleTexture(), []);
  const haloCircleTex = useMemo(() => createHaloCircleTexture(), []);

  // Fibonacci sphere point cloud
  const pointCount = useMemo(() => {
    if (isLowTier) return 650;
    if (tier === 'medium') return 1100;
    return 1600;
  }, [tier, isLowTier]);

  const { positions: globePositions, colors: globeColors } = useMemo(() => {
    return createFibonacciGlobe(pointCount, radius);
  }, [pointCount, radius]);

  // Employee nodes on sphere surface
  const { employeePoints, employeeColors, arcPointsList, hqPos } = useMemo(() => {
    const nodeCount = isLowTier ? 8 : 16;
    const pos = new Float32Array(nodeCount * 3);
    const colors = new Float32Array(nodeCount * 3);
    const nodes: THREE.Vector3[] = [];

    // HQ node (FieldPulse Command Center)
    const hq = new THREE.Vector3(0.5, 0.4, 1.8).normalize().multiplyScalar(radius);
    nodes.push(hq);
    pos[0] = hq.x;
    pos[1] = hq.y;
    pos[2] = hq.z;
    // HQ gold/white
    colors[0] = 1.0;
    colors[1] = 0.95;
    colors[2] = 0.6;

    for (let i = 1; i < nodeCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const sinPhi = Math.sin(phi);
      const x = Math.cos(theta) * sinPhi * radius;
      const y = Math.sin(theta) * sinPhi * radius;
      const z = Math.cos(phi) * radius;

      const vec = new THREE.Vector3(x, y, z);
      nodes.push(vec);

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      // Orange beacon for online staff
      const isOrange = Math.random() > 0.35;
      if (isOrange) {
        colors[i * 3] = 0.98;
        colors[i * 3 + 1] = 0.36;
        colors[i * 3 + 2] = 0.1;
      } else {
        // Emerald green
        colors[i * 3] = 0.13;
        colors[i * 3 + 1] = 0.77;
        colors[i * 3 + 2] = 0.37;
      }
    }

    // Connect some nodes to HQ with low, tight arcs
    const arcs: THREE.Vector3[][] = [];
    for (let i = 1; i < Math.min(nodes.length, 9); i++) {
      arcs.push(createHuggingArc(nodes[i], hq, 1.06, 18));
    }
    // Pairwise connections
    for (let i = 1; i < Math.min(nodes.length - 1, 5); i += 2) {
      arcs.push(createHuggingArc(nodes[i], nodes[i + 1], 1.05, 14));
    }

    return {
      employeePoints: pos,
      employeeColors: colors,
      arcPointsList: arcs,
      hqPos: hq,
    };
  }, [radius, isLowTier]);

  // Subtle star dust particles (confined close to globe)
  const starParticles = useMemo(() => {
    const count = isLowTier ? 50 : 120;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = radius * (1.12 + Math.random() * 0.35);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);
    }
    return pos;
  }, [radius, isLowTier]);

  // Tight equator ring points (stays strictly inside boundary)
  const equatorPoints = useMemo(() => {
    const segments = 48;
    const r = radius * 1.03;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(theta) * r, 0, Math.sin(theta) * r));
    }
    return pts;
  }, [radius]);

  // Success zoom animation tracking
  const zoomProgress = useRef(0);
  const errorShake = useRef(0);

  useEffect(() => {
    if (isError) {
      errorShake.current = 1.0;
    }
  }, [isError]);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();

    // 1. Calculate camera distance based on viewport aspect ratio
    const aspect = Math.max(0.1, size.width / Math.max(1, size.height));
    const targetCameraZ = aspect < 1 ? 6.2 / aspect : 6.2;

    // 2. Success warp dive (zooms inside frame)
    if (isSuccess) {
      zoomProgress.current = Math.min(1.0, zoomProgress.current + delta * 1.5);
      const ease = Math.pow(zoomProgress.current, 3);
      camera.position.z = THREE.MathUtils.lerp(targetCameraZ, 1.4, ease);
      camera.position.x = THREE.MathUtils.lerp(0, hqPos.x * 0.4, ease);
      camera.position.y = THREE.MathUtils.lerp(0, hqPos.y * 0.4, ease);
    } else {
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCameraZ, 0.08);
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, 0, 0.08);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 0, 0.08);
    }

    // 3. Globe slow rotation around its central axis + gentle parallax
    if (globeGroupRef.current) {
      const baseSpeed = 0.12;
      globeGroupRef.current.rotation.y += delta * baseSpeed;

      // Gentle parallax constrained so globe never shifts off-center
      const targetRotX = THREE.MathUtils.clamp(mousePos.y * 0.15, -0.2, 0.2);
      globeGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        globeGroupRef.current.rotation.x,
        targetRotX,
        0.05
      );

      // Error shake
      if (errorShake.current > 0) {
        globeGroupRef.current.position.x = (Math.random() - 0.5) * 0.1 * errorShake.current;
        globeGroupRef.current.position.y = (Math.random() - 0.5) * 0.1 * errorShake.current;
        errorShake.current = Math.max(0, errorShake.current - delta * 3.0);
      } else {
        globeGroupRef.current.position.x = 0;
        globeGroupRef.current.position.y = 0;
      }
    }

    // 4. Tight equator ring rotation - accelerates on password focus
    if (equatorRingRef.current) {
      const speed = isPasswordFocused ? 1.6 : 0.35;
      equatorRingRef.current.rotation.y -= delta * speed;
      equatorRingRef.current.rotation.z = Math.sin(t * 0.5) * 0.1;
    }

    // 5. Employee beacon pulse
    if (employeeNodesRef.current) {
      const mat = employeeNodesRef.current.material as THREE.PointsMaterial;
      if (mat) {
        mat.size = (Math.sin(t * 3.5) * 0.02 + 0.09) * (isLowTier ? 0.85 : 1.0);
      }
    }
  });

  const ThreeLine = 'line' as any;
  const equatorGeo = useMemo(() => new THREE.BufferGeometry().setFromPoints(equatorPoints), [equatorPoints]);

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[4, 3, 5]} intensity={1.3} color="#ffffff" />
      <pointLight position={[-3, -2, 2.5]} intensity={0.9} color="#fa5d19" />
      <pointLight position={[2.5, 3, 2.5]} intensity={0.9} color="#38bdf8" />

      {/* Starfield particles */}
      {softCircleTex && (
        <points>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[starParticles, 3]}
            />
          </bufferGeometry>
          <pointsMaterial
            size={0.028}
            map={softCircleTex}
            color="#94a3b8"
            transparent
            opacity={0.35}
            depthWrite={false}
            sizeAttenuation
          />
        </points>
      )}

      {/* Main rotating globe group (Centered exactly at [0, 0, 0]) */}
      <group ref={globeGroupRef} position={[0, 0, 0]}>
        {/* Dark inner core sphere to occlude back side */}
        <mesh>
          <sphereGeometry args={[radius * 0.985, 32, 32]} />
          <meshBasicMaterial color="#0c0c0e" opacity={0.96} transparent />
        </mesh>

        {/* Round Dot Matrix Sphere (Depth-shaded circular points) */}
        {softCircleTex && (
          <points>
            <bufferGeometry>
              <bufferAttribute
                attach="attributes-position"
                args={[globePositions, 3]}
              />
              <bufferAttribute
                attach="attributes-color"
                args={[globeColors, 3]}
              />
            </bufferGeometry>
            <pointsMaterial
              size={isLowTier ? 0.038 : 0.045}
              map={softCircleTex}
              vertexColors
              transparent
              opacity={0.8}
              depthWrite={false}
              sizeAttenuation
            />
          </points>
        )}

        {/* Pulsing employee beacon nodes with halo */}
        {haloCircleTex && (
          <points ref={employeeNodesRef}>
            <bufferGeometry>
              <bufferAttribute
                attach="attributes-position"
                args={[employeePoints, 3]}
              />
              <bufferAttribute
                attach="attributes-color"
                args={[employeeColors, 3]}
              />
            </bufferGeometry>
            <pointsMaterial
              size={0.10}
              map={haloCircleTex}
              vertexColors
              transparent
              opacity={0.95}
              depthWrite={false}
              sizeAttenuation
            />
          </points>
        )}

        {/* Slim hugging connection arcs */}
        <group ref={arcsGroupRef}>
          {arcPointsList.map((pts, idx) => {
            const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
            const isRedError = isError && idx % 2 === 0;
            return (
              <ThreeLine key={idx} geometry={lineGeo}>
                <lineBasicMaterial
                  color={isRedError ? '#ef4444' : '#fa5d19'}
                  transparent
                  opacity={isRedError ? 0.95 : 0.45}
                  linewidth={1}
                />
              </ThreeLine>
            );
          })}
        </group>

        {/* Tight equator orbital ring (stays strictly inside boundary) */}
        <group ref={equatorRingRef}>
          <ThreeLine geometry={equatorGeo}>
            <lineBasicMaterial
              color={isPasswordFocused ? '#fa5d19' : '#38bdf8'}
              transparent
              opacity={isPasswordFocused ? 0.8 : 0.25}
              linewidth={1}
            />
          </ThreeLine>
        </group>
      </group>
    </>
  );
}
