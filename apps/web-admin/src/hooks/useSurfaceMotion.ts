'use client';

import { useRef, type RefObject } from 'react';
import { gsap, useGSAP } from '@/lib/motion';

export const SURFACE_MOTION_LIMIT = 12;

export function collectSurfaceTargets(root: HTMLElement): HTMLElement[] {
  const candidates: HTMLElement[] = [];
  for (const element of root.querySelectorAll<HTMLElement>('h1, [data-fp-motion], tbody')) {
    if (element.closest('[data-fp-motion-scope]') !== root || element.closest('[data-fp-motion-skip], .leaflet-container, .maplibregl-map, .animate-pulse')) continue;
    const children = element.tagName === 'TBODY' ? [...element.children].slice(0, 8) : element.dataset.fpMotion === 'cards' ? [...element.children].slice(0, 8) : [element];
    for (const child of children) {
      if (!(child instanceof HTMLElement) || child.querySelector('canvas, .leaflet-container, .maplibregl-map, [data-fp-motion-skip]')) continue;
      const rect = child.getBoundingClientRect();
      if (rect.width && rect.height && rect.bottom > 0 && rect.top < window.innerHeight && !candidates.some(parent => parent.contains(child))) candidates.push(child);
      if (candidates.length === SURFACE_MOTION_LIMIT) return candidates;
    }
  }
  return candidates;
}

/** Reveal each visible surface once; data refreshes never replay existing rows. */
export function useSurfaceMotion(scope: RefObject<HTMLElement | null>, ready = true, contextKey: string | number = '') {
  const seen = useRef(new WeakSet<HTMLElement>());
  useGSAP(() => {
    const root = scope.current;
    if (!root || document.hidden) return;
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const targets = collectSurfaceTargets(root).filter(element => !seen.current.has(element));
      targets.forEach(element => seen.current.add(element));
      if (!targets.length) return;
      gsap.fromTo(targets, { y: 6, opacity: 0.65 }, {
        y: 0, opacity: 1, duration: 0.24, stagger: 0.018,
        ease: 'power2.out', overwrite: 'auto', clearProps: 'transform,opacity',
      });
    });
    return () => media.revert();
  }, { scope, dependencies: [ready, contextKey], revertOnUpdate: true });
  return scope;
}
