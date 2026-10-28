'use client';
import type { RefObject } from 'react';
import { gsap, useGSAP } from '@/lib/motion';

/** Delegated feedback only; native clicks, keyboard activation and focus stay unchanged. */
export function useControlMotion(scope: RefObject<HTMLElement | null>, enabled: boolean, route: string) {
  useGSAP((_context, contextSafe) => {
    const root = scope.current;
    if (!root || !enabled || !contextSafe) return;
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      let pressed: HTMLButtonElement | null = null;
      const touched = new Set<HTMLButtonElement>();
      const release = contextSafe(() => {
        if (!pressed) return;
        gsap.to(pressed, { scale: 1, duration: 0.16, ease: 'power2.out', overwrite: 'auto', clearProps: 'transform' });
        pressed = null;
      });
      const press = contextSafe((event: Event) => {
        if (event instanceof KeyboardEvent && (event.repeat || !['Enter', ' '].includes(event.key))) return;
        if (event instanceof PointerEvent && event.button !== 0) return;
        const button = event.target instanceof Element ? event.target.closest('button') : null;
        if (!button || !root.contains(button) || button.disabled || button.getAttribute('aria-disabled') === 'true' || button.matches('[role="tab"], [role="radio"]') || button.closest('.leaflet-container, .maplibregl-map, [data-fp-motion-skip]') || getComputedStyle(button).transform !== 'none') return;
        release(); pressed = button; touched.add(button);
        gsap.to(button, { scale: 0.975, duration: 0.09, ease: 'power1.out', overwrite: 'auto' });
      });
      root.addEventListener('pointerdown', press);
      root.addEventListener('keydown', press);
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
      window.addEventListener('keyup', release);
      window.addEventListener('blur', release);
      return () => {
        root.removeEventListener('pointerdown', press); root.removeEventListener('keydown', press);
        window.removeEventListener('pointerup', release); window.removeEventListener('pointercancel', release);
        window.removeEventListener('keyup', release); window.removeEventListener('blur', release);
        if (touched.size) { const targets = [...touched]; gsap.killTweensOf(targets); gsap.set(targets, { clearProps: 'transform' }); }
      };
    });
    return () => media.revert();
  }, { scope, dependencies: [enabled, route], revertOnUpdate: true });
}
