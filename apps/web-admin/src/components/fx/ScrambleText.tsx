'use client';

import React, { useRef, useEffect, useCallback, useMemo } from 'react';
import gsap from 'gsap';
import { useGfxQuality } from '../three/hooks/useGfxQuality';
import { useReducedMotion } from '../three/hooks/useReducedMotion';

interface ScrambleTextProps {
  text: string;
  className?: string;
  duration?: number; // Total duration to settle (ms), default 1400
  loop?: boolean; // Repeat partial scramble periodically, default false
  loopDelay?: number; // Delay between loop cycles (ms), default 7000
  charset?: string;
  settledColor?: string;
  scrambleColor?: string;
  flashColor?: string;
  triggerOnHover?: boolean;
  monospace?: boolean;
}

const DEFAULT_CHARSET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ<>/\\|=+*#$%&@';

export default function ScrambleText({
  text,
  className = '',
  duration = 1400,
  loop = false,
  loopDelay = 7000,
  charset = DEFAULT_CHARSET,
  settledColor,
  scrambleColor,
  flashColor,
  triggerOnHover = true,
  monospace = true,
}: ScrambleTextProps) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const spanRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const isRunningRef = useRef(false);
  const loopTimerRef = useRef<NodeJS.Timeout | null>(null);
  const frameIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const { tier } = useGfxQuality();
  const prefersReduced = useReducedMotion();

  // Split string into Unicode array (handles Vietnamese characters with diacritics cleanly)
  const characters = useMemo(() => Array.from(text), [text]);

  const getRandomChar = useCallback(() => {
    return charset[Math.floor(Math.random() * charset.length)];
  }, [charset]);

  // Main Scramble & Settle Engine
  const runScramble = useCallback(
    (partialIndices?: number[]) => {
      if (isRunningRef.current && !partialIndices) return;

      const totalChars = characters.length;
      if (totalChars === 0) return;

      // Check accessibility & power saving: show static text immediately
      if (prefersReduced || tier === 'off') {
        characters.forEach((char, idx) => {
          const span = spanRefs.current[idx];
          if (span) {
            span.textContent = char;
            span.style.opacity = '1';
            span.style.transform = 'none';
            if (settledColor) span.style.color = settledColor;
          }
        });
        return;
      }

      isRunningRef.current = true;

      // Determine target indices to scramble
      const targetIndices = partialIndices || characters.map((_, i) => i);
      const isFullRun = targetIndices.length === totalChars;

      // Initial visual state for scrambling characters
      targetIndices.forEach((idx) => {
        const span = spanRefs.current[idx];
        const originalChar = characters[idx];
        if (span && originalChar !== ' ') {
          span.dataset.settled = 'false';
          span.style.opacity = '0.65';
          if (scrambleColor) span.style.color = scrambleColor;
        }
      });

      const startTime = performance.now();
      const scrambleDuration = duration;
      // Stagger settle interval ~45-60ms per character
      const staggerTime = Math.max(45, Math.min(60, (scrambleDuration * 0.75) / totalChars));

      // Clear any prior running interval
      if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);

      // Frame loop changing random characters every ~45ms
      frameIntervalRef.current = setInterval(() => {
        const now = performance.now();
        const elapsed = now - startTime;

        targetIndices.forEach((idx, order) => {
          const span = spanRefs.current[idx];
          const originalChar = characters[idx];
          if (!span || originalChar === ' ') return;

          // Settle time for this specific character (left-to-right)
          const settleTime = isFullRun
            ? order * staggerTime + 280
            : 350 + order * 75;

          if (elapsed < settleTime) {
            // Still scrambling through random glyphs
            span.textContent = getRandomChar();
          } else if (span.dataset.settled !== 'true') {
            // Settle this character now!
            span.dataset.settled = 'true';
            span.textContent = originalChar;

            // Split-flap flip effect: rotateX 90deg -> 0deg (~120ms) with brief highlight flash
            gsap.killTweensOf(span);
            gsap.fromTo(
              span,
              {
                rotateX: 90,
                filter: 'brightness(1.9)',
                color: flashColor || '#ffedd5',
                opacity: 0.85,
              },
              {
                rotateX: 0,
                filter: 'brightness(1)',
                color: settledColor || '',
                opacity: 1,
                duration: 0.12,
                ease: 'power2.out',
                onComplete: () => {
                  if (settledColor) span.style.color = settledColor;
                  span.style.opacity = '1';
                },
              }
            );
          }
        });

        // Check if all target characters have settled
        const allSettled = targetIndices.every((idx) => {
          const span = spanRefs.current[idx];
          return !span || characters[idx] === ' ' || span.dataset.settled === 'true';
        });

        if (allSettled || elapsed > scrambleDuration + 800) {
          if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
          frameIntervalRef.current = null;
          isRunningRef.current = false;

          // Ensure all characters display exact original text
          targetIndices.forEach((idx) => {
            const span = spanRefs.current[idx];
            if (span) {
              span.textContent = characters[idx];
              span.style.opacity = '1';
              span.dataset.settled = 'false';
              if (settledColor) span.style.color = settledColor;
            }
          });

          // Schedule next periodic loop if enabled (re-scrambles 3-5 random characters every 6-8s)
          if (loop && !document.hidden) {
            if (loopTimerRef.current) clearTimeout(loopTimerRef.current);
            loopTimerRef.current = setTimeout(() => {
              const nonSpaceIndices = characters
                .map((char, i) => (char !== ' ' ? i : -1))
                .filter((i) => i !== -1);
              const pickCount = Math.min(nonSpaceIndices.length, Math.floor(Math.random() * 3) + 3);
              const picked: number[] = [];
              while (picked.length < pickCount && picked.length < nonSpaceIndices.length) {
                const r = nonSpaceIndices[Math.floor(Math.random() * nonSpaceIndices.length)];
                if (!picked.includes(r)) {
                  picked.push(r);
                }
              }
              runScramble(picked.sort((a, b) => a - b));
            }, loopDelay);
          }
        }
      }, 45);
    },
    [
      characters,
      duration,
      getRandomChar,
      loop,
      loopDelay,
      prefersReduced,
      tier,
      scrambleColor,
      settledColor,
      flashColor,
    ]
  );

  // Initial trigger and lifecycle cleanup
  useEffect(() => {
    // Initial entrance scramble after short mounting delay
    const initialDelayTimer = setTimeout(() => {
      runScramble();
    }, 120);

    // Pause / resume on visibilitychange
    const handleVisibility = () => {
      if (document.hidden) {
        if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
        if (loopTimerRef.current) clearTimeout(loopTimerRef.current);
      } else if (loop) {
        runScramble();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearTimeout(initialDelayTimer);
      if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
      if (loopTimerRef.current) clearTimeout(loopTimerRef.current);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [runScramble, loop]);

  // Full re-scramble on mouse hover
  const handleMouseEnter = () => {
    if (!triggerOnHover || prefersReduced || tier === 'off') return;
    if (loopTimerRef.current) clearTimeout(loopTimerRef.current);
    runScramble();
  };

  return (
    <span
      ref={containerRef}
      onMouseEnter={handleMouseEnter}
      aria-label={text}
      className={`inline-flex items-center flex-nowrap ${monospace ? 'font-mono' : ''} cursor-default select-none ${className}`}
      style={{
        perspective: '500px',
        WebkitPerspective: '500px',
      }}
    >
      {characters.map((char, idx) => {
        const isSpace = char === ' ';
        return (
          <span
            key={`${idx}-${char}`}
            ref={(el) => {
              spanRefs.current[idx] = el;
            }}
            aria-hidden="true"
            className="inline-block transition-colors"
            style={{
              width: monospace ? (isSpace ? '0.36em' : '1ch') : isSpace ? '0.28em' : undefined,
              minWidth: monospace ? (isSpace ? '0.36em' : '1ch') : isSpace ? '0.28em' : undefined,
              textAlign: 'center',
              transformStyle: 'preserve-3d',
              WebkitTransformStyle: 'preserve-3d',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              color: settledColor || undefined,
            }}
          >
            {char === ' ' ? '\u00A0' : char}
          </span>
        );
      })}
    </span>
  );
}
