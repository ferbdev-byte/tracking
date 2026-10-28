'use client';

import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

// Đăng ký useGSAP plugin an toàn cho môi trường client
if (typeof window !== 'undefined') {
  gsap.registerPlugin(useGSAP);
}

// Cấu hình mặc định theo quy chuẩn GSAP Performance
export const MOTION_CONFIG = {
  duration: 0.28,
  quickDuration: 0.2,
  ease: 'power2.out',
  easeExit: 'power2.in',
  stagger: 0.018,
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
      y: 8,
      opacity: 0.65,
    },
    {
      y: 0,
      opacity: 1,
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

  const bounded = gsap.utils.toArray<Element>(targets).slice(0, 12);
  if (!bounded.length) return null;
  return gsap.fromTo(
    bounded,
    {
      y: 6,
      opacity: 0.65,
    },
    {
      y: 0,
      opacity: 1,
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
 * Hiệu ứng mở modal ngắn bằng scale/translate/opacity; không tạo phối cảnh 3D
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

  return gsap.fromTo(
    target,
    {
      scale: 0.985,
      opacity: 0.65,
      y: 8,
    },
    {
      scale: 1,
      opacity: 1,
      y: 0,
      duration: vars?.duration ?? 0.24,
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

  const bounded = gsap.utils.toArray<Element>(targets).slice(0, 12);
  if (!bounded.length) return null;
  return gsap.fromTo(
    bounded,
    {
      y: 8,
      opacity: 0.65,
    },
    {
      y: 0,
      opacity: 1,
      duration: 0.22,
      ease: 'power2.out',
      stagger: 0.018, // bounded to the first 12 rows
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
      opacity: 0.65,
    },
    {
      y: 0,
      opacity: 1,
      duration: vars?.duration ?? MOTION_CONFIG.quickDuration,
      ease: MOTION_CONFIG.ease,
      overwrite: 'auto',
      clearProps: 'transform,opacity,visibility',
      ...vars,
    }
  );
}

export { gsap, useGSAP };
