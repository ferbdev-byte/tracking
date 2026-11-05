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

/**
 * Tách chuỗi theo grapheme cluster chuẩn xác (hỗ trợ tiếng Việt có dấu kết hợp, emoji, Unicode)
 */
function splitGraphemes(str: string): string[] {
  if (typeof Intl !== 'undefined' && (Intl as any).Segmenter) {
    try {
      const segmenter = new (Intl as any).Segmenter('vi', { granularity: 'grapheme' });
      return Array.from(segmenter.segment(str), (s: any) => s.segment);
    } catch {
      // fallback to Array.from
    }
  }
  return Array.from(str);
}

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

  // Instance-specific execution refs (strict-mode & leak safe)
  const isRunningRef = useRef(false);
  const rafIdRef = useRef<number | null>(null);
  const watchdogTimerRef = useRef<NodeJS.Timeout | null>(null);
  const loopTimerRef = useRef<NodeJS.Timeout | null>(null);
  const cellSettleTimersRef = useRef<Map<number, NodeJS.Timeout>>(new Map());
  const lastTickRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);

  const { tier } = useGfxQuality();
  const prefersReduced = useReducedMotion();

  // Split string into Unicode grapheme clusters
  const characters = useMemo(() => splitGraphemes(text), [text]);

  const getRandomChar = useCallback(() => {
    return charset[Math.floor(Math.random() * charset.length)];
  }, [charset]);

  /**
   * Settle toàn bộ mọi ô về chữ thật ngay lập tức (idempotent, an toàn tuyệt đối)
   */
  const settleAllImmediately = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (watchdogTimerRef.current !== null) {
      clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
    cellSettleTimersRef.current.forEach((t) => clearTimeout(t));
    cellSettleTimersRef.current.clear();

    characters.forEach((char, idx) => {
      const span = spanRefs.current[idx];
      if (span) {
        gsap.killTweensOf(span);
        span.textContent = char === ' ' ? '\u00A0' : char;
        span.style.opacity = '1';
        span.style.transform = 'none';
        span.style.filter = 'none';
        if (settledColor) {
          span.style.color = settledColor;
        } else {
          span.style.color = '';
        }
        span.dataset.settled = 'true';
      }
    });

    isRunningRef.current = false;
  }, [characters, settledColor]);

  /**
   * Chạy scramble engine dựa trên performance.now()
   */
  const runScramble = useCallback(
    (partialIndices?: number[]) => {
      const totalChars = characters.length;
      if (totalChars === 0) return;

      // Không chạy hiệu ứng nếu người dùng giảm chuyển động hoặc cấu hình đồ họa thấp
      if (prefersReduced || tier === 'off' || tier === 'low') {
        settleAllImmediately();
        return;
      }

      // Hủy mọi timer và animation cũ trước khi bắt đầu đợt mới
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (watchdogTimerRef.current !== null) {
        clearTimeout(watchdogTimerRef.current);
        watchdogTimerRef.current = null;
      }
      cellSettleTimersRef.current.forEach((t) => clearTimeout(t));
      cellSettleTimersRef.current.clear();

      isRunningRef.current = true;

      const targetIndices = partialIndices || characters.map((_, i) => i);
      const isFullRun = targetIndices.length === totalChars;

      // Khởi tạo visual state ban đầu cho các ô scramble
      targetIndices.forEach((idx) => {
        const span = spanRefs.current[idx];
        const originalChar = characters[idx];
        if (span && originalChar !== ' ') {
          span.dataset.settled = 'false';
          span.style.opacity = '0.7';
          if (scrambleColor) span.style.color = scrambleColor;
        }
      });

      // Nếu là partial scramble (mode continuous), mỗi ô có hẹn giờ chốt tối đa 800ms
      if (!isFullRun) {
        targetIndices.forEach((idx) => {
          const timer = setTimeout(() => {
            const span = spanRefs.current[idx];
            if (span && characters[idx]) {
              gsap.killTweensOf(span);
              span.textContent = characters[idx] === ' ' ? '\u00A0' : characters[idx];
              span.style.opacity = '1';
              span.style.transform = 'none';
              span.style.filter = 'none';
              if (settledColor) span.style.color = settledColor;
              span.dataset.settled = 'true';
            }
            cellSettleTimersRef.current.delete(idx);
          }, 800);
          cellSettleTimersRef.current.set(idx, timer);
        });
      }

      const startTime = performance.now();
      startTimeRef.current = startTime;
      lastTickRef.current = startTime;
      let lastGlyphChange = startTime;

      // Watchdog độc lập: sau (duration + 300ms) ép ghi thẳng chữ thật và dừng mode "once"
      watchdogTimerRef.current = setTimeout(() => {
        settleAllImmediately();
        if (loop && !document.hidden) {
          scheduleNextLoop();
        }
      }, (isFullRun ? duration : 800) + 300);

      const tick = (now: number) => {
        const delta = now - lastTickRef.current;
        lastTickRef.current = now;

        // Chống nghẽn WebGL: nếu 2 tick cách nhau > 250ms -> bỏ qua animation, chốt ngay chữ thật
        if (delta > 250 && now - startTime > 80) {
          settleAllImmediately();
          if (loop && !document.hidden) {
            scheduleNextLoop();
          }
          return;
        }

        const elapsed = now - startTime;
        const currentDuration = isFullRun ? duration : 750;
        const progress = Math.min(1, elapsed / currentDuration);

        // Đổi glyph ngẫu nhiên mỗi ~40ms
        const shouldChangeGlyph = now - lastGlyphChange >= 40;
        if (shouldChangeGlyph) {
          lastGlyphChange = now;
        }

        let allSettled = true;

        targetIndices.forEach((idx, order) => {
          const span = spanRefs.current[idx];
          const originalChar = characters[idx];
          if (!span || originalChar === ' ') return;

          // Mốc tiến độ để chốt ký tự này (staggered từ trái sang phải)
          const charThreshold = isFullRun
            ? ((order + 1) / (targetIndices.length + 1)) * 0.95
            : (order + 1) / (targetIndices.length + 1);

          if (progress >= charThreshold || elapsed >= currentDuration) {
            if (span.dataset.settled !== 'true') {
              span.dataset.settled = 'true';
              span.textContent = originalChar;

              // Split-flap flip effect: 90deg -> 0deg với highlight flash
              gsap.killTweensOf(span);
              gsap.fromTo(
                span,
                {
                  rotateX: 90,
                  filter: 'brightness(1.8)',
                  color: flashColor || '#ffedd5',
                  opacity: 0.9,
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
                    span.style.transform = 'none';
                    span.style.filter = 'none';
                  },
                }
              );
            }
          } else {
            allSettled = false;
            if (shouldChangeGlyph && span.dataset.settled !== 'true') {
              span.textContent = getRandomChar();
            }
          }
        });

        if (progress >= 1 || allSettled) {
          settleAllImmediately();
          if (loop && !document.hidden) {
            scheduleNextLoop();
          }
          return;
        }

        rafIdRef.current = requestAnimationFrame(tick);
      };

      rafIdRef.current = requestAnimationFrame(tick);
    },
    [
      characters,
      duration,
      getRandomChar,
      loop,
      prefersReduced,
      tier,
      scrambleColor,
      settledColor,
      flashColor,
      settleAllImmediately,
    ]
  );

  const scheduleNextLoop = useCallback(() => {
    if (loopTimerRef.current) clearTimeout(loopTimerRef.current);
    loopTimerRef.current = setTimeout(() => {
      if (document.hidden) return;
      const nonSpaceIndices = characters
        .map((char, i) => (char !== ' ' ? i : -1))
        .filter((i) => i !== -1);
      if (nonSpaceIndices.length === 0) return;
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
  }, [characters, loopDelay, runScramble]);

  // Lifecycle & event listeners
  useEffect(() => {
    // Chạy scramble lần đầu sau 80ms delay ngắn
    const initialTimer = setTimeout(() => {
      runScramble();
    }, 80);

    // Xử lý visibilitychange chuẩn xác
    const handleVisibility = () => {
      if (document.hidden) {
        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }
        if (watchdogTimerRef.current !== null) {
          clearTimeout(watchdogTimerRef.current);
          watchdogTimerRef.current = null;
        }
        if (loopTimerRef.current !== null) {
          clearTimeout(loopTimerRef.current);
          loopTimerRef.current = null;
        }
        cellSettleTimersRef.current.forEach((t) => clearTimeout(t));
        cellSettleTimersRef.current.clear();
      } else {
        if (!loop) {
          // Mode "once": chốt NGAY chữ thật khi tab hiện lại
          settleAllImmediately();
        } else {
          // Mode "continuous": reset mọi ô về chữ thật rồi lên lịch lại sạch
          settleAllImmediately();
          scheduleNextLoop();
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearTimeout(initialTimer);
      if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
      if (watchdogTimerRef.current !== null) clearTimeout(watchdogTimerRef.current);
      if (loopTimerRef.current !== null) clearTimeout(loopTimerRef.current);
      cellSettleTimersRef.current.forEach((t) => clearTimeout(t));
      cellSettleTimersRef.current.clear();
      document.removeEventListener('visibilitychange', handleVisibility);

      characters.forEach((_, idx) => {
        const span = spanRefs.current[idx];
        if (span) gsap.killTweensOf(span);
      });
    };
  }, [text, runScramble, settleAllImmediately, scheduleNextLoop, loop, characters]);

  // Mouse hover trigger (chỉ chạy lại khi không giảm chuyển động)
  const handleMouseEnter = () => {
    if (!triggerOnHover || prefersReduced || tier === 'off' || tier === 'low') return;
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
