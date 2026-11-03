'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useGfxQuality } from '../three/hooks/useGfxQuality';
import { useReducedMotion } from '../three/hooks/useReducedMotion';

interface BurstCheckboxProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: React.ReactNode;
  className?: string;
}

interface SparkParticle {
  id: number;
  angle: number;
  distance: number;
  size: number;
  color: string;
}

const SPARK_COLORS = ['#1B2F5B', '#2F5BD3', '#8FB0FF', '#FFFFFF'];

/**
 * Checkbox "Ghi nhớ đăng nhập" (SH-034) — trình bày Calm Enterprise; giữ hiệu ứng tia lửa / sóng khi tick
 * (tier ≥ medium), tắt với tier "off" / low / reduced-motion. Input checkbox thật (ẩn trực quan) giữ bàn phím & form.
 */
export default function BurstCheckbox({ id = 'login-remember-me', checked, onChange, label, className = '' }: BurstCheckboxProps) {
  const { tier } = useGfxQuality();
  const prefersReduced = useReducedMotion();
  const isMinimalFx = tier === 'off' || prefersReduced;
  const isLowTier = tier === 'low';

  const [sparks, setSparks] = useState<SparkParticle[]>([]);
  const [showShockwave, setShowShockwave] = useState(false);
  const sparkIdCounter = useRef(0);
  const prevCheckedRef = useRef(checked);

  // Trigger burst sparks and shockwave when transitioning from unchecked to checked
  const triggerBurst = useCallback(() => {
    if (isMinimalFx || isLowTier) return;

    setShowShockwave(true);
    const newSparks: SparkParticle[] = [];
    const count = 8;

    for (let i = 0; i < count; i++) {
      const angle = (i * 360) / count + (Math.random() * 20 - 10);
      newSparks.push({
        id: ++sparkIdCounter.current,
        angle,
        distance: 12 + Math.random() * 8,
        size: 1.5 + Math.random() * 1.5,
        color: SPARK_COLORS[i % SPARK_COLORS.length],
      });
    }

    setSparks(newSparks);

    // Clean up particles after 380ms
    const timer = setTimeout(() => {
      setSparks([]);
      setShowShockwave(false);
    }, 380);

    return () => clearTimeout(timer);
  }, [isMinimalFx, isLowTier]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVal = e.target.checked;
    if (nextVal && !checked) {
      triggerBurst();
    }
    onChange(nextVal);
  };

  useEffect(() => {
    if (checked && !prevCheckedRef.current) {
      triggerBurst();
    }
    prevCheckedRef.current = checked;
  }, [checked, triggerBurst]);

  return (
    <label htmlFor={id} className={`cl-check ${className}`}>
      <span className="cl-check-box-wrap">
        <input id={id} type="checkbox" checked={checked} onChange={handleChange} className="cl-check-input" />

        {/* Ambient hover glow */}
        <span aria-hidden="true" className={`cl-check-glow${checked ? ' is-checked' : ''}`} />

        {/* Shockwave pulse ring on check */}
        {showShockwave && <span aria-hidden="true" className="cl-check-wave" />}

        {/* Radial spark particles */}
        {sparks.map((spark) => {
          const rad = (spark.angle * Math.PI) / 180;
          const targetX = Math.cos(rad) * spark.distance;
          const targetY = Math.sin(rad) * spark.distance;
          return (
            <span
              key={spark.id}
              aria-hidden="true"
              className="cl-check-spark"
              style={{
                width: `${spark.size}px`,
                height: `${spark.size}px`,
                backgroundColor: spark.color,
                boxShadow: `0 0 4px ${spark.color}`,
                transform: `translate(${targetX}px, ${targetY}px)`,
              }}
            />
          );
        })}

        {/* Checkbox visual box */}
        <span aria-hidden="true" className={`cl-check-box${checked ? ' is-checked' : ''}`}>
          <svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path
              d="M3.5 8.5L6.5 11.5L12.5 4.5"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{
                strokeDasharray: 18,
                strokeDashoffset: checked ? 0 : 18,
                transition: isMinimalFx ? 'none' : 'stroke-dashoffset 220ms cubic-bezier(0.4, 0, 0.2, 1)',
              }}
            />
          </svg>
        </span>
      </span>

      <span className="cl-check-label">{label}</span>
    </label>
  );
}
