'use client';

import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { getUserInfo } from '../../lib/auth';
import { Radar } from 'lucide-react';
import '@/components/calm/dialogs/calm-dialogs.css';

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
        color="#E8EDF7"
        transparent
        opacity={0.6}
        sizeAttenuation
      />
    </points>
  );
}

/**
 * Overlay chào (SH-303): một lần mỗi phiên trình duyệt (sessionStorage fp_welcome_shown), tự đóng ~1,5 s,
 * phím bất kỳ / chạm để bỏ qua (phím không bị nuốt). Giao diện Calm Enterprise: nền ink tối, chữ trắng, Geist Mono.
 */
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
      role="dialog"
      aria-label="Chào mừng"
      className={`calm-welcome${fading ? ' is-fading' : ''}`}
    >
      {/* 3D Dispersion Particle Canvas */}
      <div className="calm-welcome-canvas">
        <SceneCanvas
          camera={{ position: [0, 0, 4.5], fov: 50 }}
          className="w-full h-full"
          enableFallbackGradient={false}
        >
          <WelcomeParticles />
        </SceneCanvas>
      </div>

      <div className="calm-welcome-inner">
        <div className="calm-welcome-logo" aria-hidden="true">
          <Radar size={28} strokeWidth={2.25} />
        </div>

        <h2 className="calm-welcome-title">
          <span>{typedText}</span>
          <span className="calm-welcome-caret" aria-hidden="true" />
          <span className="calm-sr-only">{`Chào mừng, ${userName}`}</span>
        </h2>

        <p className="calm-welcome-sub">
          Khởi tạo Trung tâm Chỉ huy FieldPulse · Sẵn sàng
        </p>

        <span className="calm-welcome-hint">
          [Nhấn phím bất kỳ hoặc chạm để bỏ qua]
        </span>
      </div>
    </div>
  );
}
