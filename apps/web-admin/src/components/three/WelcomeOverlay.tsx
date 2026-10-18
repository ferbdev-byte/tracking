'use client';

import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { getUserInfo } from '../../lib/auth';
import { Radar } from 'lucide-react';

const SceneCanvas = dynamic(() => import('./SceneCanvas'), { ssr: false });

function WelcomeParticles() {
  const pointsRef = useRef<any>(null);

  // Generate radar circular dispersion points
  const [positions] = useState(() => {
    const count = 400;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 8;
      const r = (i / count) * 2.8 + 0.2;
      pos[i * 3] = Math.cos(angle) * r;
      pos[i * 3 + 1] = Math.sin(angle) * r;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
    }
    return pos;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.065}
        color="#fa5d19"
        transparent
        opacity={0.7}
        sizeAttenuation
      />
    </points>
  );
}

export default function WelcomeOverlay() {
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);
  const [userName, setUserName] = useState('Quản trị viên');
  const [typedText, setTypedText] = useState('');

  useEffect(() => {
    // Check session storage
    try {
      const alreadyShown = sessionStorage.getItem('fp_welcome_shown');
      if (alreadyShown) {
        return;
      }
      sessionStorage.setItem('fp_welcome_shown', 'true');
    } catch {
      // Fallback if sessionStorage is disabled
      return;
    }

    const userInfo = getUserInfo();
    const name = userInfo?.username || 'Quản trị viên';
    setUserName(name);
    setVisible(true);

    const fullGreeting = `Chào mừng, ${name}`;
    let charIndex = 0;
    const typeInterval = setInterval(() => {
      if (charIndex <= fullGreeting.length) {
        setTypedText(fullGreeting.slice(0, charIndex));
        charIndex++;
      } else {
        clearInterval(typeInterval);
      }
    }, 45);

    // Auto dismiss after ~1.5s
    const timer = setTimeout(() => {
      dismiss();
    }, 1500);

    const handleKeyOrClick = () => {
      dismiss();
    };

    window.addEventListener('keydown', handleKeyOrClick);
    window.addEventListener('click', handleKeyOrClick);

    return () => {
      clearInterval(typeInterval);
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyOrClick);
      window.removeEventListener('click', handleKeyOrClick);
    };
  }, []);

  const dismiss = () => {
    setFading(true);
    setTimeout(() => {
      setVisible(false);
    }, 350);
  };

  if (!visible) return null;

  return (
    <div
      onClick={dismiss}
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center cursor-pointer transition-opacity duration-350 select-none ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background: 'rgba(9, 9, 11, 0.94)',
        backdropFilter: 'blur(16px)',
      }}
    >
      {/* 3D Dispersion Particle Canvas */}
      <div className="absolute inset-0 pointer-events-none opacity-60">
        <SceneCanvas
          camera={{ position: [0, 0, 4.5], fov: 50 }}
          className="w-full h-full"
          enableFallbackGradient={false}
        >
          <WelcomeParticles />
        </SceneCanvas>
      </div>

      {/* Futuristic Hero Logo Assembly */}
      <div className="relative z-10 flex flex-col items-center text-center px-4">
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center mb-5 animate-pulse"
          style={{
            background: 'linear-gradient(135deg, #fa5d19 0%, #ea580c 100%)',
            boxShadow: '0 0 35px rgba(250, 93, 25, 0.5)',
          }}
        >
          <Radar size={32} className="text-white" strokeWidth={2.5} />
        </div>

        <h2 className="text-2xl font-black tracking-tight text-white mb-2 flex items-center gap-1 font-mono">
          <span>{typedText}</span>
          <span className="w-2 h-5 bg-orange-500 animate-ping inline-block ml-1" />
        </h2>

        <p className="text-xs font-mono uppercase tracking-widest text-zinc-400">
          Khởi tạo Trung tâm Chỉ huy FieldPulse · Sẵn sàng
        </p>

        <span className="mt-8 text-[11px] text-zinc-600 font-mono tracking-wider">
          [Nhấn phím bất kỳ hoặc chạm để bỏ qua]
        </span>
      </div>
    </div>
  );
}
