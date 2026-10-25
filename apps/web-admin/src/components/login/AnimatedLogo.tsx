'use client';

import React, { useRef, useEffect, useState } from 'react';
import gsap from 'gsap';
import { Radar } from 'lucide-react';
import { useGfxQuality } from '../three/hooks/useGfxQuality';
import { useReducedMotion } from '../three/hooks/useReducedMotion';

interface AnimatedLogoProps {
  isPasswordFocused?: boolean;
  isSuccess?: boolean;
  isError?: boolean;
  mousePosRef?: React.RefObject<{ x: number; y: number }>;
  className?: string;
}

export default function AnimatedLogo({
  isPasswordFocused = false,
  isSuccess = false,
  isError = false,
  mousePosRef = { current: { x: 0, y: 0 } },
  className = '',
}: AnimatedLogoProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const ring1Ref = useRef<HTMLSpanElement>(null);
  const ring2Ref = useRef<HTMLSpanElement>(null);
  const successRingRef = useRef<HTMLSpanElement>(null);
  const sweepRef = useRef<HTMLDivElement>(null);
  const shineBarRef = useRef<HTMLDivElement>(null);
  const iconWrapperRef = useRef<HTMLDivElement>(null);

  const [isHovered, setIsHovered] = useState(false);

  const { tier } = useGfxQuality();
  const prefersReduced = useReducedMotion();

  // Tier capabilities
  const isOff = prefersReduced || tier === 'off';
  const isLow = tier === 'low';
  const canTilt = !isOff && !isLow;
  const canPulse = !isOff;
  const canSweep = !isOff;
  const canShine = !isOff;

  // Stored tweens for dynamic rate control & cleanup
  const sweepTweenRef = useRef<gsap.core.Tween | null>(null);
  const pulse1TweenRef = useRef<gsap.core.Tween | null>(null);
  const pulse2TweenRef = useRef<gsap.core.Tween | null>(null);
  const floatTweenRef = useRef<gsap.core.Tween | null>(null);
  const glowTweenRef = useRef<gsap.core.Tween | null>(null);
  const shineTlRef = useRef<gsap.core.Timeline | null>(null);

  // QuickTo setters for mouse tilt
  const rotXToRef = useRef<((value: number) => void) | null>(null);
  const rotYToRef = useRef<((value: number) => void) | null>(null);
  const iconXToRef = useRef<((value: number) => void) | null>(null);
  const iconYToRef = useRef<((value: number) => void) | null>(null);

  // 1. Initial entrance animation & persistent loops
  useEffect(() => {
    if (isOff) return;

    const ctx = gsap.context(() => {
      // 1.1 Intro entrance animation (scale 0.6 -> 1 + fade + rotate -8deg -> 0deg)
      if (cardRef.current) {
        gsap.fromTo(
          cardRef.current,
          { scale: 0.6, opacity: 0, rotation: -8 },
          {
            scale: 1,
            opacity: 1,
            rotation: 0,
            duration: 0.6,
            ease: 'back.out(1.7)',
          }
        );
      }

      // Icon radar scale+fade delay 200ms
      if (iconWrapperRef.current) {
        gsap.fromTo(
          iconWrapperRef.current,
          { scale: 0.4, opacity: 0 },
          {
            scale: 1,
            opacity: 1,
            duration: 0.45,
            delay: 0.2,
            ease: 'power2.out',
          }
        );
      }

      // 1.2 Radar sweep continuous rotation (~3s per 360deg)
      if (sweepRef.current && canSweep) {
        sweepTweenRef.current = gsap.to(sweepRef.current, {
          rotation: 360,
          duration: 3.0,
          ease: 'none',
          repeat: -1,
        });
      }

      // 1.3 Pulse waves (scale 1 -> 1.42, opacity 0.45 -> 0, dissipating safely before bottom text)
      if (canPulse) {
        if (ring1Ref.current) {
          pulse1TweenRef.current = gsap.fromTo(
            ring1Ref.current,
            { scale: 1, opacity: 0.45 },
            {
              scale: 1.42,
              opacity: 0,
              duration: 2.4,
              ease: 'power1.out',
              repeat: -1,
            }
          );
        }

        if (ring2Ref.current && !isLow) {
          pulse2TweenRef.current = gsap.fromTo(
            ring2Ref.current,
            { scale: 1, opacity: 0.45 },
            {
              scale: 1.42,
              opacity: 0,
              duration: 2.4,
              delay: 1.2,
              ease: 'power1.out',
              repeat: -1,
            }
          );
        }
      }

      // 1.4 Ambient breathing glow around logo (cycle ~3s)
      if (glowRef.current) {
        glowTweenRef.current = gsap.to(glowRef.current, {
          opacity: 0.75,
          scale: 1.15,
          duration: 1.5,
          ease: 'sine.inOut',
          yoyo: true,
          repeat: -1,
        });
      }

      // 1.5 Gentle floating up and down by 3px (~4s sine)
      if (cardRef.current) {
        floatTweenRef.current = gsap.to(cardRef.current, {
          y: -3,
          duration: 2.0,
          ease: 'sine.inOut',
          yoyo: true,
          repeat: -1,
        });
      }

      // 1.6 Diagonal shine light sweep across face every ~5s
      if (shineBarRef.current && canShine) {
        shineTlRef.current = gsap.timeline({ repeat: -1, repeatDelay: 4.3 });
        shineTlRef.current.fromTo(
          shineBarRef.current,
          { xPercent: -150 },
          {
            xPercent: 150,
            duration: 0.7,
            ease: 'power2.inOut',
          }
        );
      }

      // 1.7 Setup QuickTo handlers for mouse parallax tilt
      if (cardRef.current && iconWrapperRef.current && canTilt) {
        rotXToRef.current = gsap.quickTo(cardRef.current, 'rotationX', {
          duration: 0.35,
          ease: 'power2.out',
        });
        rotYToRef.current = gsap.quickTo(cardRef.current, 'rotationY', {
          duration: 0.35,
          ease: 'power2.out',
        });
        iconXToRef.current = gsap.quickTo(iconWrapperRef.current, 'x', {
          duration: 0.35,
          ease: 'power2.out',
        });
        iconYToRef.current = gsap.quickTo(iconWrapperRef.current, 'y', {
          duration: 0.35,
          ease: 'power2.out',
        });
      }
    }, containerRef);

    // Pause/resume when tab is hidden to conserve GPU/CPU
    const handleVisibility = () => {
      const isHidden = document.hidden;
      if (isHidden) {
        sweepTweenRef.current?.pause();
        pulse1TweenRef.current?.pause();
        pulse2TweenRef.current?.pause();
        floatTweenRef.current?.pause();
        glowTweenRef.current?.pause();
        shineTlRef.current?.pause();
      } else {
        sweepTweenRef.current?.resume();
        pulse1TweenRef.current?.resume();
        pulse2TweenRef.current?.resume();
        floatTweenRef.current?.resume();
        glowTweenRef.current?.resume();
        shineTlRef.current?.resume();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      ctx.revert();
    };
  }, [isOff, isLow, canSweep, canPulse, canShine, canTilt]);

  // 2. Mouse position 3D tilt update
  useEffect(() => {
    if (!canTilt || !rotXToRef.current || !rotYToRef.current) return;

    let previousX = NaN;
    let previousY = NaN;
    const updateTilt = () => {
      if (document.hidden || (mousePosRef.current.x === previousX && mousePosRef.current.y === previousY)) return;
      previousX = mousePosRef.current.x;
      previousY = mousePosRef.current.y;
      // Max 12deg tilt
      const targetRotX = -mousePosRef.current.y * 12;
      const targetRotY = mousePosRef.current.x * 12;

      rotXToRef.current?.(targetRotX);
      rotYToRef.current?.(targetRotY);

      // Subtle opposite translation on icon for parallax depth
      if (iconXToRef.current && iconYToRef.current) {
        iconXToRef.current(-mousePosRef.current.x * 3.5);
        iconYToRef.current(-mousePosRef.current.y * 3.5);
      }
    };
    gsap.ticker.add(updateTilt);
    return () => gsap.ticker.remove(updateTilt);
  }, [mousePosRef, canTilt]);

  // 3. Interactive state responses (Hover, Password focus, Success, Error)
  useEffect(() => {
    if (isOff) return;

    // Sweep speed adjustment:
    // Normal = 1.0, Hovered = 2.0x, PasswordFocused = 2.4x
    const sweepSpeed = isPasswordFocused ? 2.4 : isHovered ? 2.0 : 1.0;
    if (sweepTweenRef.current) {
      sweepTweenRef.current.timeScale(sweepSpeed);
    }

    // Pulse wave frequency adjustment
    const pulseSpeed = isPasswordFocused ? 1.6 : 1.0;
    if (pulse1TweenRef.current) pulse1TweenRef.current.timeScale(pulseSpeed);
    if (pulse2TweenRef.current) pulse2TweenRef.current.timeScale(pulseSpeed);

    // Hover scale bounce
    if (cardRef.current && !isSuccess && !isError) {
      gsap.to(cardRef.current, {
        scale: isHovered ? 1.06 : 1.0,
        duration: 0.25,
        ease: 'power2.out',
      });
    }
  }, [isHovered, isPasswordFocused, isSuccess, isError, isOff]);

  // 4. Login error trigger
  useEffect(() => {
    if (!isError || !cardRef.current || isOff) return;

    // Red tint and horizontal shake over ~400ms then restore orange
    gsap
      .timeline()
      .to(cardRef.current, {
        filter: 'hue-rotate(150deg) saturate(2.5)',
        x: -6,
        duration: 0.08,
      })
      .to(cardRef.current, { x: 6, duration: 0.08 })
      .to(cardRef.current, { x: -4, duration: 0.08 })
      .to(cardRef.current, { x: 4, duration: 0.08 })
      .to(cardRef.current, {
        x: 0,
        filter: 'none',
        duration: 0.12,
        ease: 'power2.out',
      });
  }, [isError, isOff]);

  // 5. Login success trigger
  useEffect(() => {
    if (!isSuccess || !cardRef.current || isOff) return;

    // Flash bright white-orange + scale 1.15
    gsap.to(cardRef.current, {
      scale: 1.15,
      filter: 'brightness(2.2)',
      duration: 0.35,
      ease: 'back.out(2)',
    });

    // Expanding major success shockwave
    if (successRingRef.current) {
      gsap.fromTo(
        successRingRef.current,
        { scale: 1, opacity: 0.8 },
        { scale: 2.2, opacity: 0, duration: 0.75, ease: 'power2.out' }
      );
    }
  }, [isSuccess, isOff]);

  return (
    <div
      ref={containerRef}
      className={`relative flex items-center justify-center w-14 h-14 mb-3 select-none ${className}`}
      style={{ perspective: '600px' }}
      role="img"
      aria-label="FieldPulse Logo"
    >
      {/* Sóng xung (Pulse Rings) - Đặt phía sau, tan trước khi chạm chữ bên dưới */}
      {canPulse && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center pointer-events-none z-0"
        >
          {/* Ring 1 */}
          <span
            ref={ring1Ref}
            className="absolute rounded-2xl border border-orange-500/40 pointer-events-none"
            style={{
              width: '100%',
              height: '100%',
              willChange: 'transform, opacity',
            }}
          />
          {/* Ring 2 (Skip on low-tier) */}
          {!isLow && (
            <span
              ref={ring2Ref}
              className="absolute rounded-2xl border border-orange-500/30 pointer-events-none"
              style={{
                width: '100%',
                height: '100%',
                willChange: 'transform, opacity',
              }}
            />
          )}
          {/* Success Shockwave Ring */}
          <span
            ref={successRingRef}
            className="absolute rounded-2xl border-2 border-orange-400 pointer-events-none opacity-0"
            style={{
              width: '100%',
              height: '100%',
              willChange: 'transform, opacity',
            }}
          />
        </div>
      )}

      {/* Breathing Ambient Glow */}
      <div
        ref={glowRef}
        aria-hidden="true"
        className="absolute -inset-1 rounded-2xl bg-orange-500/30 blur-md pointer-events-none z-0"
        style={{ willChange: 'opacity, transform' }}
      />

      {/* Main 3D Card (56px x 56px, rounded-2xl) */}
      <div
        ref={cardRef}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="relative z-10 w-14 h-14 rounded-2xl flex items-center justify-center overflow-hidden cursor-pointer"
        style={{
          background: 'linear-gradient(135deg, #fa5d19 0%, #ea580c 100%)',
          boxShadow: '0 10px 25px rgba(250, 93, 25, 0.4), inset 0 1px 1px rgba(255, 255, 255, 0.4)',
          transformStyle: 'preserve-3d',
          willChange: 'transform, filter',
        }}
      >
        {/* Radar Sweep Beam (Conic gradient spinning inside rounded box) */}
        {canSweep && (
          <div
            ref={sweepRef}
            aria-hidden="true"
            className="absolute inset-[-50%] pointer-events-none rounded-full"
            style={{
              background:
                'conic-gradient(from 0deg, rgba(255, 255, 255, 0.35) 0deg, rgba(255, 255, 255, 0.05) 50deg, transparent 75deg, transparent 360deg)',
              willChange: 'transform',
            }}
          />
        )}

        {/* Diagonal Shine Light Sweep */}
        {canShine && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none overflow-hidden rounded-2xl"
          >
            <div
              ref={shineBarRef}
              className="absolute -inset-full w-[200%] h-[200%] bg-gradient-to-r from-transparent via-white/30 to-transparent transform -rotate-45"
              style={{ willChange: 'transform' }}
            />
          </div>
        )}

        {/* Radar Icon with Parallax Depth */}
        <div
          ref={iconWrapperRef}
          className="relative z-20 flex items-center justify-center"
          style={{
            transformStyle: 'preserve-3d',
            willChange: 'transform',
          }}
        >
          <Radar
            size={28}
            className="text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.3)] animate-spin-slow"
            strokeWidth={2.4}
            aria-hidden="true"
          />
        </div>

        {/* Subtle Inner Highlight Border */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-2xl border border-white/20 pointer-events-none z-30"
        />
      </div>
    </div>
  );
}
