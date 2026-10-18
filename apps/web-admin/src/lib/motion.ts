'use client';

import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

// Đăng ký useGSAP plugin an toàn cho môi trường client
if (typeof window !== 'undefined') {
  gsap.registerPlugin(useGSAP);
}

// Cấu hình mặc định theo quy chuẩn GSAP Performance
export const MOTION_CONFIG = {
  duration: 0.35,
  quickDuration: 0.2,
  ease: 'power2.out',
  easeExit: 'power2.in',
  stagger: 0.04,
} as const;

/**
 * Kiểm tra người dùng có bật tùy chọn giảm chuyển động (prefers-reduced-motion) không
 */
export function isReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Đảm bảo phần tử luôn hiển thị an toàn, xóa bỏ inline styles che khuất
 */
export function ensureVisible(target: gsap.TweenTarget): void {
  if (typeof window === 'undefined' || !target) return;
  gsap.set(target, { autoAlpha: 1, clearProps: 'transform,opacity,visibility' });
}

/**
 * Hiệu ứng xuất hiện từ dưới lên an toàn (fade + translateY)
 * Nếu bật reduced-motion hoặc target không hợp lệ -> nội dung luôn hiển thị 100%, không bao giờ kẹt autoAlpha: 0
 */
export function animateFadeUp(
  target: gsap.TweenTarget,
  vars?: gsap.TweenVars
): gsap.core.Tween | null {
  if (typeof window === 'undefined' || !target) return null;

  if (isReducedMotion()) {
    ensureVisible(target);
    return null;
  }

  return gsap.fromTo(
    target,
    {
      y: 12,
      autoAlpha: 0,
    },
    {
      y: 0,
      autoAlpha: 1,
      duration: vars?.duration ?? MOTION_CONFIG.duration,
      ease: vars?.ease ?? MOTION_CONFIG.ease,
      overwrite: 'auto',
      clearProps: 'transform,opacity,visibility',
      ...vars,
    }
  );
}

/**
 * Hiệu ứng stagger an toàn cho danh sách phần tử (cards, table rows)
 * Nếu reduced-motion -> hiện ngay tức khắc, không giấu nội dung
 */
export function animateStagger(
  targets: gsap.TweenTarget,
  vars?: gsap.TweenVars,
  staggerInterval: number = MOTION_CONFIG.stagger
): gsap.core.Tween | null {
  if (typeof window === 'undefined' || !targets) return null;

  if (isReducedMotion()) {
    ensureVisible(targets);
    return null;
  }

  return gsap.fromTo(
    targets,
    {
      y: 10,
      autoAlpha: 0,
    },
    {
      y: 0,
      autoAlpha: 1,
      duration: vars?.duration ?? MOTION_CONFIG.duration,
      ease: vars?.ease ?? MOTION_CONFIG.ease,
      stagger: staggerInterval,
      overwrite: 'auto',
      clearProps: 'transform,opacity,visibility',
      ...vars,
    }
  );
}

/**
 * Hiệu ứng số đếm tăng dần (Count Up) mượt mà cho KPI Dashboard
 */
export function animateCountUp(
  currentValue: number,
  targetValue: number,
  onUpdate: (value: number) => void,
  duration: number = 0.45
): gsap.core.Tween | null {
  if (typeof window === 'undefined') {
    onUpdate(targetValue);
    return null;
  }

  if (isReducedMotion() || currentValue === targetValue) {
    onUpdate(targetValue);
    return null;
  }

  const obj = { val: currentValue };
  return gsap.to(obj, {
    val: targetValue,
    duration: Math.min(duration, 0.5),
    ease: 'power1.out',
    onUpdate: () => {
      onUpdate(Math.round(obj.val));
    },
    overwrite: 'auto',
  });
}

/**
 * Hiệu ứng mở Modal kiểu "Lật nhẹ 3D" (rotateX 8° -> 0 + scale 0.96 -> 1 + autoAlpha 0 -> 1, <= 280ms)
 */
export function animateModalEnter(
  target: gsap.TweenTarget,
  vars?: gsap.TweenVars
): gsap.core.Tween | null {
  if (typeof window === 'undefined' || !target) return null;

  if (isReducedMotion()) {
    ensureVisible(target);
    return null;
  }

  gsap.set(target, { transformPerspective: 900, transformOrigin: '50% 20%' });

  return gsap.fromTo(
    target,
    {
      rotateX: 8,
      scale: 0.96,
      autoAlpha: 0,
      y: -8,
    },
    {
      rotateX: 0,
      scale: 1,
      autoAlpha: 1,
      y: 0,
      duration: vars?.duration ?? 0.28,
      ease: 'power2.out',
      overwrite: 'auto',
      clearProps: 'transform,opacity,visibility',
      ...vars,
    }
  );
}

/**
 * Hiệu ứng xuất hiện stagger cho các hàng trong bảng dữ liệu (tối đa 12 hàng đầu, 30ms/hàng)
 */
export function animateTableRows(
  targets: gsap.TweenTarget,
  vars?: gsap.TweenVars
): gsap.core.Tween | null {
  if (typeof window === 'undefined' || !targets) return null;

  if (isReducedMotion()) {
    ensureVisible(targets);
    return null;
  }

  return gsap.fromTo(
    targets,
    {
      y: 8,
      autoAlpha: 0,
    },
    {
      y: 0,
      autoAlpha: 1,
      duration: 0.25,
      ease: 'power2.out',
      stagger: 0.03, // 30ms per row
      overwrite: 'auto',
      clearProps: 'transform,opacity,visibility',
      ...vars,
    }
  );
}

/**
 * Hiệu ứng mở Dropdown Menu an toàn (translateY -6px -> 0, autoAlpha 0 -> 1)
 */
export function animateDropdownEnter(
  target: gsap.TweenTarget,
  vars?: gsap.TweenVars
): gsap.core.Tween | null {
  if (typeof window === 'undefined' || !target) return null;

  if (isReducedMotion()) {
    ensureVisible(target);
    return null;
  }

  return gsap.fromTo(
    target,
    {
      y: -6,
      autoAlpha: 0,
    },
    {
      y: 0,
      autoAlpha: 1,
      duration: vars?.duration ?? MOTION_CONFIG.quickDuration,
      ease: MOTION_CONFIG.ease,
      overwrite: 'auto',
      clearProps: 'transform,opacity,visibility',
      ...vars,
    }
  );
}

export { gsap, useGSAP };
