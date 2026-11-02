'use client';

import { useState, useEffect } from 'react';
import { getGfxState, subscribeGfx, GfxState, setGfxSetting, GfxSetting, createFpsWatchdog } from '@/lib/gfx';
import { useForceMotion } from './useReducedMotion';

export function useGfxQuality(): {
  state: GfxState;
  tier: GfxState['tier'];
  setSetting: (setting: GfxSetting) => void;
  isEnabled: boolean;
  isHigh: boolean;
  isLow: boolean;
} {
  const forceMotion = useForceMotion();
  const [state, setState] = useState<GfxState>(() => getGfxState(forceMotion));

  useEffect(() => {
    // Cập nhật state ban đầu trên client
    setState(getGfxState(forceMotion));

    // Lắng nghe thay đổi setting
    const unsubscribe = subscribeGfx((newState) => {
      setState(forceMotion ? getGfxState(true) : newState);
    });

    // Kích hoạt FPS watchdog trong 2s đầu nếu đang bật 3D
    const cancelWatchdog = createFpsWatchdog();

    return () => {
      unsubscribe();
      cancelWatchdog();
    };
  }, [forceMotion]);

  return {
    state,
    tier: state.tier,
    setSetting: setGfxSetting,
    isEnabled: state.tier !== 'off',
    isHigh: state.tier === 'high',
    isLow: state.tier === 'low',
  };
}
