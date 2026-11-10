'use client';

import React, { useRef, useMemo, useEffect } from 'react';
import { BufferGeometry } from 'three';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useGfxQuality } from '../hooks/useGfxQuality';

interface CommandCenterGlobeProps {
  isPasswordFocused?: boolean;
  isSuccess?: boolean;
  isError?: boolean;
  mousePosRef?: React.RefObject<{ x: number; y: number }>;
}

// Generate Fibonacci sphere points
function createFibonacciPoints(count: number, radius: number) {
  const positions = new Float32Array(count * 3);
  const phi = Math.PI * (3 - Math.sqrt(5)); // Golden angle

  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2; // y goes from 1 to -1
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = phi * i;

    const x = Math.cos(theta) * radiusAtY;
    const z = Math.sin(theta) * radiusAtY;

    positions[i * 3] = x * radius;
    positions[i * 3 + 1] = y * radius;
    positions[i * 3 + 2] = z * radius;
  }
  return positions;
}

// Quadratic Bezier points for connection arcs
function createArcCurve(p1: THREE.Vector3, p2: THREE.Vector3, altitude = 1.35, segments = 24) {
  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  const midLength = mid.length();
  if (midLength > 0.0001) {
    mid.normalize().multiplyScalar(altitude * Math.max(p1.length(), p2.length()));
  }
  const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
  return curve.getPoints(segments);
}

export default function CommandCenterGlobe({
  isPasswordFocused = false,
  isSuccess = false,
  isError = false,
  mousePosRef,
}: CommandCenterGlobeProps) {
  const { tier } = useGfxQuality();
  const globeGroupRef = useRef<THREE.Group>(null);
  const ringsGroupRef = useRef<THREE.Group>(null);
  const employeeNodesRef = useRef<THREE.Points>(null);
  const arcsGroupRef = useRef<THREE.Group>(null);
  const { camera, size } = useThree();

  const radius = 1.95;
  const isLowTier = tier === 'low';

  // Point counts adjusted by tier
  const pointCount = useMemo(() => {
    if (isLowTier) return 600;
    if (tier === 'medium') return 1200;
    return 1800;
  }, [tier, isLowTier]);

  // Dot matrix sphere points
  const globePoints = useMemo(() => {
    return createFibonacciPoints(pointCount, radius);
  }, [pointCount, radius]);

  // Random employee positions on sphere surface
  const { employeePoints, employeeColors, arcPointsList, hqPos } = useMemo(() => {
    const nodeCount = isLowTier ? 10 : 22;
    const pos = new Float32Array(nodeCount * 3);
    const colors = new Float32Array(nodeCount * 3);
    const nodes: THREE.Vector3[] = [];

    // HQ node (FieldPulse Command Center in Vietnam/Asia region)
    const hq = new THREE.Vector3(0.5, 0.4, 2.3).normalize().multiplyScalar(radius);
    nodes.push(hq);
    pos[0] = hq.x;
    pos[1] = hq.y;
    pos[2] = hq.z;
    // HQ is gold/white
    colors[0] = 1.0;
    colors[1] = 0.9;
    colors[2] = 0.5;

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

      // Color: either heat orange (#FCD34D) or live green (#22c55e)
      const isOnline = Math.random() > 0.3;
      if (isOnline) {
        // Orange accent
        colors[i * 3] = 0.98;
        colors[i * 3 + 1] = 0.36;
        colors[i * 3 + 2] = 0.1;
      } else {
        // Live green
        colors[i * 3] = 0.13;
        colors[i * 3 + 1] = 0.77;
        colors[i * 3 + 2] = 0.37;
      }
    }

    // Connect some nodes to HQ and adjacent nodes
    const arcs: THREE.Vector3[][] = [];
    for (let i = 1; i < Math.min(nodes.length, 12); i++) {
      arcs.push(createArcCurve(nodes[i], hq, 1.25, 20));
    }
    // Also connect pairs
    for (let i = 1; i < Math.min(nodes.length - 1, 8); i += 2) {
      arcs.push(createArcCurve(nodes[i], nodes[i + 1], 1.2, 16));
    }

    return {
      employeePoints: pos,
      employeeColors: colors,
      arcPointsList: arcs,
      hqPos: hq,
    };
  }, [radius, isLowTier]);

  // Starfield dust particles
  const arcGeometries = useMemo(() => arcPointsList.map(pts => new BufferGeometry().setFromPoints(pts)), [arcPointsList]);
  useEffect(() => () => arcGeometries.forEach(geo => geo.dispose()), [arcGeometries]);

  const starParticles = useMemo(() => {
    const count = isLowTier ? 120 : 350;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 22;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 14 - 3;
    }
    return pos;
  }, [isLowTier]);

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
    const aspect = size.width / Math.max(1, size.height);
    // Position globe comfortably on the right half on desktop viewports
    const globeBaseX = aspect > 1.25 ? Math.min(2.5, Math.max(1.85, aspect * 1.15)) : 0;

    const mousePos = mousePosRef?.current ?? { x: 0, y: 0 };

    // 1. Globe slow rotation + mouse parallax
    if (globeGroupRef.current) {
      const baseSpeed = 0.12;
      globeGroupRef.current.rotation.y += delta * baseSpeed;

      // Parallax smooth interpolation
      const targetRotX = mousePos.y * 0.25;
      globeGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        globeGroupRef.current.rotation.x,
        targetRotX,
        0.05
      );

      const targetPosX = globeBaseX + mousePos.x * 0.15;
      const targetPosY = mousePos.y * 0.12;

      // Error shake
      if (errorShake.current > 0) {
        globeGroupRef.current.position.x = targetPosX + (Math.random() - 0.5) * 0.15 * errorShake.current;
        globeGroupRef.current.position.y = targetPosY + (Math.random() - 0.5) * 0.15 * errorShake.current;
        errorShake.current = Math.max(0, errorShake.current - delta * 2.5);
      } else {
        globeGroupRef.current.position.x = THREE.MathUtils.lerp(
          globeGroupRef.current.position.x,
          targetPosX,
          0.05
        );
        globeGroupRef.current.position.y = THREE.MathUtils.lerp(
          globeGroupRef.current.position.y,
          targetPosY,
          0.05
        );
      }
    }

    // 2. Rings rotation - spins 3x faster when password input is focused
    if (ringsGroupRef.current) {
      const ringSpeed = isPasswordFocused ? 1.6 : 0.35;
      ringsGroupRef.current.rotation.z += delta * ringSpeed;
      ringsGroupRef.current.rotation.x = Math.sin(t * 0.5) * 0.2 + 0.35;
    }

    // 3. Employee node pulse
    if (employeeNodesRef.current) {
      const mat = employeeNodesRef.current.material as THREE.PointsMaterial;
      if (mat) {
        mat.size = (Math.sin(t * 4) * 0.03 + 0.12) * (isLowTier ? 0.8 : 1.0);
      }
    }

    // 4. Success warp/dive into the globe
    if (isSuccess) {
      zoomProgress.current = Math.min(1.0, zoomProgress.current + delta * 1.4);
      const ease = Math.pow(zoomProgress.current, 3);
      // Zoom camera towards HQ node
      camera.position.z = THREE.MathUtils.lerp(7.8, 1.2, ease);
      camera.position.x = THREE.MathUtils.lerp(0, globeBaseX + hqPos.x * 0.5, ease);
      camera.position.y = THREE.MathUtils.lerp(0, hqPos.y * 0.5, ease);
    } else {
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, 7.8, 0.05);
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, 0, 0.05);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 0, 0.05);
    }
  });

  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[6, 4, 8]} intensity={1.2} color="#ffffff" />
      <pointLight position={[-4, -3, 3]} intensity={0.8} color="#FCD34D" />
      <pointLight position={[3, 4, 2]} intensity={0.9} color="#14A08F" />

      {/* Starfield particles */}
      <points>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[starParticles, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          size={0.035}
          color="#94a3b8"
          transparent
          opacity={0.4}
          sizeAttenuation
        />
      </points>

      {/* Main rotating globe group */}
      <group ref={globeGroupRef} position={[0, 0, 0]}>
        {/* Core faint inner sphere */}
        <mesh>
          <sphereGeometry args={[radius * 0.985, 32, 32]} />
          <meshBasicMaterial color="#061A17" opacity={0.92} transparent />
        </mesh>

        {/* Dot matrix sphere */}
        <points>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[globePoints, 3]}
            />
          </bufferGeometry>
          <pointsMaterial
            size={isLowTier ? 0.045 : 0.055}
            color="#5EEAD4"
            transparent
            opacity={0.65}
            sizeAttenuation
          />
        </points>

        {/* Pulsing employee nodes (Orange / Green) */}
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
            size={0.12}
            vertexColors
            transparent
            opacity={0.95}
            sizeAttenuation
          />
        </points>

        {/* Arcs connecting nodes */}
        <group ref={arcsGroupRef}>
          {arcPointsList.map((pts, idx) => {
            const lineGeo = arcGeometries[idx];
            const isRedError = isError && idx % 2 === 0;
            const ThreeLine = 'line' as any;
            return (
              <ThreeLine key={idx} geometry={lineGeo}>
                <lineBasicMaterial
                  color={isRedError ? '#ef4444' : '#FCD34D'}
                  transparent
                  opacity={isRedError ? 0.95 : 0.45}
                />
              </ThreeLine>
            );
          })}
        </group>


        {/* Orbital rings */}
        <group ref={ringsGroupRef}>
          <mesh rotation={[Math.PI / 2.2, 0, 0]}>
            <ringGeometry args={[radius * 1.25, radius * 1.265, 64]} />
            <meshBasicMaterial
              color={isPasswordFocused ? '#FCD34D' : '#5EEAD4'}
              side={THREE.DoubleSide}
              transparent
              opacity={isPasswordFocused ? 0.85 : 0.35}
            />
          </mesh>
          <mesh rotation={[Math.PI / 3, Math.PI / 6, 0]}>
            <ringGeometry args={[radius * 1.42, radius * 1.43, 48]} />
            <meshBasicMaterial
              color="#FCD34D"
              side={THREE.DoubleSide}
              transparent
              opacity={0.25}
            />
          </mesh>
        </group>
      </group>
    </>
  );
}
