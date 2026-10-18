'use client';

import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import SceneCanvas from '../SceneCanvas';
import { useGfxQuality } from '../hooks/useGfxQuality';

function FloatingPolyhedronMesh() {
  const meshRef = useRef<THREE.Mesh>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const particlesRef = useRef<THREE.Points>(null);
  const { tier } = useGfxQuality();

  const isLow = tier === 'low';

  // Floating star dust particles
  const particlePositions = useMemo(() => {
    const count = isLow ? 35 : 70;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 1.1 + Math.random() * 1.3;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);
    }
    return pos;
  }, [isLow]);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();

    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.4;
      meshRef.current.rotation.x = Math.sin(t * 0.5) * 0.25;
      meshRef.current.position.y = Math.sin(t * 1.1) * 0.1;
    }

    if (coreRef.current) {
      coreRef.current.rotation.y -= delta * 0.6;
      coreRef.current.position.y = Math.sin(t * 1.1) * 0.1;
      const scale = 0.85 + Math.sin(t * 2.2) * 0.08;
      coreRef.current.scale.set(scale, scale, scale);
    }

    if (particlesRef.current) {
      particlesRef.current.rotation.y += delta * 0.12;
      particlesRef.current.position.y = Math.sin(t * 0.8) * 0.05;
    }
  });

  return (
    <>
      <ambientLight intensity={0.6} />
      <pointLight position={[2, 3, 4]} intensity={1.5} color="#fa5d19" />
      <pointLight position={[-2, -2, 2]} intensity={1.0} color="#38bdf8" />

      {/* Floating particles dust */}
      <points ref={particlesRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[particlePositions, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          size={0.04}
          color="#fa5d19"
          transparent
          opacity={0.65}
          sizeAttenuation
        />
      </points>

      {/* Outer Wireframe Icosahedron */}
      <mesh ref={meshRef}>
        <icosahedronGeometry args={[1.15, 0]} />
        <meshStandardMaterial
          color="#fa5d19"
          wireframe
          transparent
          opacity={0.75}
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>

      {/* Inner Glowing Crystal Core */}
      <mesh ref={coreRef}>
        <octahedronGeometry args={[0.55, 0]} />
        <meshStandardMaterial
          color="#fa5d19"
          emissive="#fa5d19"
          emissiveIntensity={0.6}
          transparent
          opacity={0.85}
          roughness={0.1}
          metalness={0.9}
        />
      </mesh>
    </>
  );
}

export default function EmptyPolyhedronCanvas() {
  return (
    <SceneCanvas
      camera={{ position: [0, 0, 4.2], fov: 40 }}
      className="w-full h-full overflow-visible"
      enableFallbackGradient={false}
    >
      <FloatingPolyhedronMesh />
    </SceneCanvas>
  );
}
