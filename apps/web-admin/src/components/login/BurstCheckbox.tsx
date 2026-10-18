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

export default function BurstCheckbox({
  id = 'login-remember-me',
  checked,
  onChange,
  label,
  className = '',
}: BurstCheckboxProps) {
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
    const colors = ['#fa5d19', '#fb923c', '#fdba74', '#ffffff'];

    for (let i = 0; i < count; i++) {
      const angle = (i * 360) / count + (Math.random() * 20 - 10);
      newSparks.push({
        id: ++sparkIdCounter.current,
        angle,
        distance: 12 + Math.random() * 8,
        size: 1.5 + Math.random() * 1.5,
        color: colors[i % colors.length],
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
    <label
      htmlFor={id}
      className={`relative inline-flex items-center gap-2.5 cursor-pointer group select-none ${className}`}
    >
      <div className="relative flex items-center justify-center shrink-0 w-5 h-5">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={handleChange}
          className="peer sr-only"
        />

        {/* Ambient Hover Glow */}
        <div
          className={`absolute inset-0 rounded-md transition-opacity duration-300 pointer-events-none ${
            checked
              ? 'bg-[var(--fp-accent,#fa5d19)]/20 blur-sm opacity-80 group-hover:opacity-100'
              : 'bg-white/5 blur-sm opacity-0 group-hover:opacity-100'
          }`}
        />

        {/* Shockwave Pulse Ring on check */}
        {showShockwave && (
          <div
            className="absolute inset-0 rounded-md border border-[var(--fp-accent,#fa5d19)]/80 pointer-events-none animate-ping"
            style={{ animationDuration: '350ms' }}
          />
        )}

        {/* Radial Spark Particles */}
        {sparks.map((spark) => {
          const rad = (spark.angle * Math.PI) / 180;
          const targetX = Math.cos(rad) * spark.distance;
          const targetY = Math.sin(rad) * spark.distance;

          return (
            <span
              key={spark.id}
              className="absolute rounded-full pointer-events-none transition-all ease-out"
              style={{
                width: `${spark.size}px`,
                height: `${spark.size}px`,
                backgroundColor: spark.color,
                boxShadow: `0 0 4px ${spark.color}`,
                transform: `translate(${targetX}px, ${targetY}px)`,
                opacity: 0,
                transitionDuration: '350ms',
              }}
            />
          );
        })}

        {/* Checkbox Visual Box */}
        <div
          className={`w-4 h-4 rounded border transition-all duration-200 flex items-center justify-center relative z-10 ${
            checked
              ? 'bg-[var(--fp-accent,#fa5d19)] border-[var(--fp-accent,#fa5d19)] shadow-[0_0_10px_rgba(250,93,25,0.45)]'
              : 'bg-zinc-950/80 border-zinc-700 group-hover:border-orange-400/80 shadow-inner'
          }`}
        >
          {/* Animated SVG Checkmark with stroke-dashoffset */}
          <svg
            className="w-3 h-3 text-white pointer-events-none"
            viewBox="0 0 16 16"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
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
        </div>
      </div>

      <span
        className="text-[12px] font-medium transition-colors duration-200 text-zinc-300 group-hover:text-white"
      >
        {label}
      </span>
    </label>
  );
}
