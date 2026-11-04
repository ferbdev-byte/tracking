'use client';

import type { RefObject } from 'react';
import { gsap, useGSAP } from '@/lib/motion';

const profiles = {
  crate: { y: 10, rotation: -3, scale: 0.96 },
  chair: { x: -8, rotation: -5, scale: 0.97 },
  hologram: { y: 8, scale: 0.9 },
  panel: { x: 8, rotation: 3, scale: 0.96 },
};

export function useIllustrationMotion(scope: RefObject<HTMLDivElement | null>, source: string | undefined) {
  useGSAP((_, contextSafe) => {
    const root = scope.current;
    const art = root?.querySelector<HTMLElement>('[data-illustration-art]');
    if (!root || !art || !source || !contextSafe) return;
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const profile = source.includes('DeskChair') ? profiles.chair : source.includes('Hologram') ? profiles.hologram : source.includes('ControlPanel') ? profiles.panel : profiles.crate;
      let visible = false;
      let revealed = false;
      let tween: gsap.core.Tween | undefined;
      const stop = () => { tween?.kill(); gsap.set(art, { clearProps: 'transform,opacity' }); };
      const reveal = contextSafe(() => {
        if (!visible || document.hidden || revealed) return;
        revealed = true;
        tween = gsap.fromTo(art, { ...profile, opacity: 0.7 }, { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, duration: 0.65, ease: 'power3.out', overwrite: 'auto', clearProps: 'transform,opacity' });
      });
      const enter = contextSafe(() => {
        if (!visible || document.hidden || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        tween?.kill();
        tween = gsap.to(art, { y: -4, rotation: source.includes('DeskChair') ? 2 : -1, scale: 1.025, opacity: 1, duration: 0.24, ease: 'power2.out', overwrite: 'auto' });
      });
      const leave = contextSafe(() => {
        if (!visible || document.hidden) return;
        tween?.kill();
        tween = gsap.to(art, { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, duration: 0.28, ease: 'power2.out', overwrite: 'auto', clearProps: 'transform,opacity' });
      });
      const visibility = () => { if (document.hidden) stop(); else reveal(); };
      const observer = new IntersectionObserver(entries => {
        visible = entries.some(entry => entry.isIntersecting);
        if (visible) reveal(); else stop();
      }, { threshold: 0.15 });
      observer.observe(art);
      root.addEventListener('pointerenter', enter);
      root.addEventListener('pointerleave', leave);
      document.addEventListener('visibilitychange', visibility);
      return () => {
        observer.disconnect();
        root.removeEventListener('pointerenter', enter);
        root.removeEventListener('pointerleave', leave);
        document.removeEventListener('visibilitychange', visibility);
        stop();
      };
    });
    return () => media.revert();
  }, { scope, dependencies: [source], revertOnUpdate: true });
}
