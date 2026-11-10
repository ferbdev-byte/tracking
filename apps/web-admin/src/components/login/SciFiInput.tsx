'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import ScrambleText from '../fx/ScrambleText';
import { useGfxQuality } from '../three/hooks/useGfxQuality';
import { useReducedMotion } from '../three/hooks/useReducedMotion';

interface SciFiInputProps {
  id: string;
  type?: 'text' | 'password';
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  icon: React.ReactNode;
  autoComplete?: string;
  required?: boolean;
  hasError?: boolean;
  className?: string;
  onFocusChange?: (focused: boolean) => void;
}

interface Spark {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
}

const ENCRYPT_CHARS = ['ｶ', 'ﾀ', 'ﾅ', '7', 'X', 'Ø', '9', 'λ', '§', 'Ψ', 'Δ', '8', 'Z', '0'];
const SPARK_COLORS = ['#0F766E', '#14A08F', '#5EEAD4', '#FFFFFF'];
const BEAM_NORMAL = 'conic-gradient(from 0deg, transparent 0%, transparent 65%, rgba(20,160,143,0.4) 80%, #14A08F 94%, #ffffff 98%, transparent 100%)';
const BEAM_ERROR = 'conic-gradient(from 0deg, transparent 0%, transparent 65%, rgba(168,38,31,0.4) 80%, #A8261F 94%, #ffffff 98%, transparent 100%)';

/**
 * Ô nhập của trang đăng nhập (SH-031…SH-033, SH-045) — trình bày Calm Enterprise (sáng, viền navy),
 * giữ nguyên: nhãn scramble khi focus, tia lửa khi gõ (tier ≥ medium), rung nhẹ khi backspace,
 * lớp phủ chấm + glyph "mã hoá" 120 ms, nút mắt lật 3D, input password thật bên dưới (autofill, password manager).
 * Tier "off" / reduced-motion → tĩnh.
 */
export default function SciFiInput({
  id,
  type = 'text',
  label,
  value,
  onChange,
  placeholder,
  icon,
  autoComplete,
  required = false,
  hasError = false,
  className = '',
  onFocusChange,
}: SciFiInputProps) {
  const { tier } = useGfxQuality();
  const prefersReduced = useReducedMotion();
  const isMinimalFx = tier === 'off' || prefersReduced;
  const isLowTier = tier === 'low';

  const [isFocused, setIsFocused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isEyeFlipping, setIsEyeFlipping] = useState(false);
  const [showEyePulse, setShowEyePulse] = useState(false);
  const [scrambleKey, setScrambleKey] = useState(0);
  const [isShaking, setIsShaking] = useState(false);

  // Sparks state
  const [sparks, setSparks] = useState<Spark[]>([]);
  const sparkIdCounter = useRef(0);

  // Transient encryption character display for password typing
  const [transientChar, setTransientChar] = useState<string | null>(null);
  const [transientIndex, setTransientIndex] = useState<number>(-1);
  const transientTimerRef = useRef<NodeJS.Timeout | null>(null);

  const isPassword = type === 'password';
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Handle focus
  const handleFocus = useCallback(() => {
    setIsFocused(true);
    setScrambleKey((prev) => prev + 1);
    onFocusChange?.(true);
  }, [onFocusChange]);

  const handleBlur = useCallback(() => {
    setIsFocused(false);
    onFocusChange?.(false);
  }, [onFocusChange]);

  // Handle key typing effects (sparks & backspace shake)
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Backspace' || e.key === 'Delete') {
        if (!isMinimalFx) {
          setIsShaking(true);
          setTimeout(() => setIsShaking(false), 70);
        }
        return;
      }

      // Generate 2 sparks at cursor position
      if (!isMinimalFx && !isLowTier && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        const input = inputRef.current;
        const cursorPos = input?.selectionStart ?? value.length;
        const charWidth = 8.5;
        const originX = Math.min(38 + cursorPos * charWidth, 240);

        const newSparks: Spark[] = [];

        for (let i = 0; i < 2; i++) {
          newSparks.push({
            id: ++sparkIdCounter.current,
            x: originX + (Math.random() * 8 - 4),
            y: 20 + (Math.random() * 6 - 3),
            vx: (Math.random() - 0.5) * 16,
            vy: -(Math.random() * 14 + 10),
            size: Math.random() * 2 + 1.5,
            color: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
          });
        }

        setSparks((prev) => [...prev.slice(-4), ...newSparks]);

        setTimeout(() => {
          setSparks((prev) => prev.filter((s) => !newSparks.some((ns) => ns.id === s.id)));
        }, 280);
      }
    },
    [isMinimalFx, isLowTier, value.length]
  );

  // Handle password transient encrypted character display
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVal = e.target.value;
    const isAddingChar = nextVal.length > value.length;

    if (isPassword && !showPassword && isAddingChar && !isMinimalFx) {
      const addedIndex = nextVal.length - 1;
      const randChar = ENCRYPT_CHARS[Math.floor(Math.random() * ENCRYPT_CHARS.length)];
      setTransientChar(randChar);
      setTransientIndex(addedIndex);

      if (transientTimerRef.current) {
        clearTimeout(transientTimerRef.current);
      }
      transientTimerRef.current = setTimeout(() => {
        setTransientChar(null);
        setTransientIndex(-1);
      }, 120);
    }

    onChange(nextVal);
  };

  // Toggle password visibility with 3D Y-axis flip
  const handleTogglePassword = () => {
    if (isEyeFlipping) return;
    setIsEyeFlipping(true);
    setShowEyePulse(true);

    setTimeout(() => {
      setShowPassword((prev) => !prev);
    }, 120);

    setTimeout(() => {
      setIsEyeFlipping(false);
      setShowEyePulse(false);
    }, 280);
  };

  useEffect(() => {
    return () => {
      if (transientTimerRef.current) {
        clearTimeout(transientTimerRef.current);
      }
    };
  }, []);

  const isMasked = isPassword && !showPassword && value.length > 0;
  const baseState = hasError ? ' is-error' : isFocused ? ' is-focused' : isHovered ? ' is-hover' : '';

  return (
    <div className={`cl-field ${className}`}>
      {/* 1. Decoded Scramble Label */}
      <label htmlFor={id} className="cl-lbl">
        {isMinimalFx ? (
          <span style={{ color: isFocused ? 'var(--calm-navy)' : 'var(--calm-ink-muted)' }}>{label}</span>
        ) : (
          <ScrambleText
            key={scrambleKey}
            text={label}
            duration={650}
            loop={false}
            monospace={false}
            settledColor={isFocused ? 'var(--calm-navy)' : 'var(--calm-ink-muted)'}
            scrambleColor="#8A94A3"
            flashColor="#14A08F"
          />
        )}
      </label>

      {/* 2. Input Frame with masked beam border & sparks */}
      <div
        ref={containerRef}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`cl-frame${isShaking ? ' is-shaking' : ''}`}
      >
        {/* Static base */}
        <div aria-hidden="true" className={`cl-base${baseState}`} />

        {/* 3. Border-only beam (CSS masked) */}
        {(isFocused || (isHovered && !isMinimalFx)) && !isMinimalFx && (
          <div
            aria-hidden="true"
            className="cl-beam"
            style={{
              WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
              WebkitMaskComposite: 'xor',
              mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
              maskComposite: 'exclude',
            }}
          >
            <div className="cl-beam-spin animate-fp-conic" style={{ background: hasError ? BEAM_ERROR : BEAM_NORMAL, animationDuration: '3.2s' }} />
          </div>
        )}

        {/* Static focus ring for minimal / reduced motion */}
        {isFocused && isMinimalFx && <div aria-hidden="true" className="cl-base-static" />}

        {/* 4. Left icon */}
        <div aria-hidden="true" className={`cl-icon${isFocused ? ' is-focused' : hasError ? ' is-error' : ''}`}>{icon}</div>

        {/* 5. Encrypted typing overlay for password (only when masked) */}
        {isMasked && (
          <div aria-hidden="true" className="cl-mask">
            {value.split('').map((_, idx) => {
              const isTransient = idx === transientIndex && transientChar !== null;
              return (
                <span key={idx} className={`cl-mask-ch${isTransient ? ' is-transient' : ''}`}>
                  {isTransient ? transientChar : '•'}
                </span>
              );
            })}
          </div>
        )}

        {/* 6. Real native HTML input (preserves autofill, password manager, copy-paste) */}
        <input
          ref={inputRef}
          id={id}
          type={isPassword ? (showPassword ? 'text' : 'password') : type}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={handleFocus}
          onBlur={handleBlur}
          required={required}
          autoComplete={autoComplete}
          placeholder={isMasked ? '' : placeholder}
          className={`cl-input${isMasked ? ' is-masked' : ''}${isPassword ? ' has-eye' : ''}`}
          aria-invalid={hasError || undefined}
        />

        {/* 7. Typing sparks layer */}
        {sparks.map((spark) => (
          <span
            key={spark.id}
            aria-hidden="true"
            className="cl-spark"
            style={{
              left: `${spark.x}px`,
              top: `${spark.y}px`,
              width: `${spark.size}px`,
              height: `${spark.size}px`,
              backgroundColor: spark.color,
              boxShadow: `0 0 4px ${spark.color}`,
              transform: `translate(${spark.vx}px, ${spark.vy}px) scale(0)`,
            }}
          />
        ))}

        {/* 8. Password toggle with 3D Y-axis flip */}
        {isPassword && (
          <button
            type="button"
            onClick={handleTogglePassword}
            aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            aria-pressed={showPassword}
            className="cl-eye"
          >
            {showEyePulse && <span aria-hidden="true" className="cl-eye-pulse" />}
            <span className={`cl-eye-inner${isEyeFlipping ? ' is-flipping' : ''}${showPassword ? ' is-shown' : ''}`}>
              {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
