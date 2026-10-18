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
        const sparkColors = ['#fa5d19', '#fb923c', '#fdba74', '#ffffff'];

        for (let i = 0; i < 2; i++) {
          newSparks.push({
            id: ++sparkIdCounter.current,
            x: originX + (Math.random() * 8 - 4),
            y: 20 + (Math.random() * 6 - 3),
            vx: (Math.random() - 0.5) * 16,
            vy: -(Math.random() * 14 + 10),
            size: Math.random() * 2 + 1.5,
            color: sparkColors[Math.floor(Math.random() * sparkColors.length)],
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

  return (
    <div className={`space-y-1.5 ${className}`}>
      {/* 1. Decoded Scramble Label & Dynamic Icon */}
      <div className="flex items-center justify-between select-none">
        <label
          htmlFor={id}
          className="text-[11px] font-bold uppercase tracking-widest flex items-center gap-1.5 cursor-pointer"
        >
          {isMinimalFx ? (
            <span
              className="text-[11px] font-bold uppercase tracking-widest transition-colors duration-200"
              style={{ color: isFocused ? 'var(--fp-accent,#fa5d19)' : 'var(--fp-text-muted)' }}
            >
              {label}
            </span>
          ) : (
            <ScrambleText
              key={scrambleKey}
              text={label}
              duration={650}
              loop={false}
              monospace={false}
              settledColor={isFocused ? 'var(--fp-accent,#fa5d19)' : 'var(--fp-text-muted)'}
              scrambleColor="#fdba74"
              flashColor="#ffffff"
              className="text-[11px] font-bold uppercase tracking-widest transition-colors duration-200"
            />
          )}
        </label>
      </div>

      {/* 2. Input Frame with Clean MASKED Beam Border & Sparks */}
      <div
        ref={containerRef}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`relative w-full rounded-xl transition-transform duration-75 ${
          isShaking ? 'translate-x-[-1.5px]' : 'translate-x-0'
        }`}
      >
        {/* Clean Static Glass Base Background (Solid & Smooth) */}
        <div
          aria-hidden="true"
          className={`absolute inset-0 rounded-xl pointer-events-none border transition-all duration-200 ${
            hasError
              ? 'border-red-500/80 bg-red-950/30 shadow-[0_0_12px_rgba(239,68,68,0.3)]'
              : isFocused
              ? 'border-transparent bg-zinc-950/95 shadow-[0_0_20px_rgba(250,93,25,0.25)]'
              : isHovered
              ? 'border-zinc-600 bg-zinc-950/80'
              : 'border-[var(--fp-border-mid)] bg-zinc-950/70'
          }`}
        />

        {/* 3. True Border-Only Beam (CSS Masked - Zero internal artifacts/rectangles) */}
        {(isFocused || (isHovered && !isMinimalFx)) && !isMinimalFx && (
          <div
            aria-hidden="true"
            className="absolute -inset-[1.5px] rounded-[13.5px] pointer-events-none p-[1.5px] overflow-hidden"
            style={{
              WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
              WebkitMaskComposite: 'xor',
              mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
              maskComposite: 'exclude',
            }}
          >
            <div
              className="absolute -inset-[100%] animate-fp-conic"
              style={{
                background: hasError
                  ? 'conic-gradient(from 0deg, transparent 0%, transparent 65%, rgba(239,68,68,0.4) 80%, #ef4444 94%, #ffffff 98%, transparent 100%)'
                  : 'conic-gradient(from 0deg, transparent 0%, transparent 65%, rgba(250,93,25,0.4) 80%, #fa5d19 94%, #ffffff 98%, transparent 100%)',
                animationDuration: '3.2s',
              }}
            />
          </div>
        )}

        {/* Static Accent Border for Minimal/Reduced Motion */}
        {isFocused && isMinimalFx && (
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-xl pointer-events-none border-2 border-[var(--fp-accent,#fa5d19)]"
          />
        )}

        {/* 4. Left Brand / Role Icon */}
        <div
          aria-hidden="true"
          className="absolute left-3.5 top-1/2 -translate-y-1/2 z-20 pointer-events-none transition-all duration-200"
          style={{
            color: isFocused
              ? 'var(--fp-accent,#fa5d19)'
              : hasError
              ? '#ef4444'
              : 'var(--fp-text-muted)',
            transform: isFocused
              ? 'translateY(-50%) rotate(-8deg) scale(1.15)'
              : 'translateY(-50%) rotate(0deg) scale(1)',
          }}
        >
          {icon}
        </div>

        {/* 5. Encrypted Typing Visual Overlay for Password (only when password is masked) */}
        {isPassword && !showPassword && value.length > 0 && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pl-[38px] pr-[42px] flex items-center pointer-events-none select-none z-10 font-mono text-sm tracking-[0.28em] overflow-hidden"
          >
            {value.split('').map((_, idx) => {
              const isTransient = idx === transientIndex && transientChar !== null;
              return (
                <span
                  key={idx}
                  className={`inline-block transition-transform duration-100 ${
                    isTransient
                      ? 'text-[var(--fp-accent,#fa5d19)] font-bold scale-125'
                      : 'text-zinc-200 scale-100'
                  }`}
                  style={{
                    textShadow: isTransient ? '0 0 8px rgba(250,93,25,0.8)' : 'none',
                  }}
                >
                  {isTransient ? transientChar : '•'}
                </span>
              );
            })}
          </div>
        )}

        {/* 6. Real Native HTML Input (preserves 100% autofill, password manager, copy-paste) */}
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
          placeholder={isPassword && !showPassword && value.length > 0 ? '' : placeholder}
          className={`relative z-10 w-full px-3 py-2.5 rounded-xl text-sm transition-colors outline-none bg-transparent ${
            isPassword && !showPassword && value.length > 0 ? 'text-transparent' : 'text-zinc-100'
          }`}
          style={{
            paddingLeft: '38px',
            paddingRight: isPassword ? '42px' : '14px',
            caretColor: 'var(--fp-accent,#fa5d19)',
          }}
        />

        {/* 7. Typing Sparks Layer */}
        {sparks.map((spark) => (
          <span
            key={spark.id}
            aria-hidden="true"
            className="absolute rounded-full pointer-events-none z-30 transition-all ease-out"
            style={{
              left: `${spark.x}px`,
              top: `${spark.y}px`,
              width: `${spark.size}px`,
              height: `${spark.size}px`,
              backgroundColor: spark.color,
              boxShadow: `0 0 4px ${spark.color}`,
              transform: `translate(${spark.vx}px, ${spark.vy}px) scale(0)`,
              opacity: 0,
              transitionDuration: '280ms',
            }}
          />
        ))}

        {/* 8. Password Toggle Button with 3D Y-axis Flip */}
        {isPassword && (
          <button
            type="button"
            onClick={handleTogglePassword}
            aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 z-20 text-zinc-400 hover:text-white transition-colors cursor-pointer rounded-lg focus-visible:ring-1 focus-visible:ring-[var(--fp-accent,#fa5d19)] outline-none"
            style={{ perspective: 600 }}
          >
            {/* Eye Pulse Ripple on Click */}
            {showEyePulse && (
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full border border-orange-500/80 animate-ping pointer-events-none"
                style={{ animationDuration: '300ms' }}
              />
            )}

            <div
              className="transition-transform duration-250 ease-out"
              style={{
                transform: isEyeFlipping ? 'rotateY(180deg) scale(0.9)' : 'rotateY(0deg) scale(1)',
                transformStyle: 'preserve-3d',
              }}
            >
              {showPassword ? (
                <EyeOff size={15} aria-hidden="true" className="text-orange-400" />
              ) : (
                <Eye size={15} aria-hidden="true" />
              )}
            </div>
          </button>
        )}
      </div>
    </div>
  );
}
