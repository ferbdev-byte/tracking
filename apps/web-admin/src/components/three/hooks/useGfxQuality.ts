'use client';

import { useState, useEffect } from 'react';
import { getGfxState, subscribeGfx, GfxState, setGfxSetting, GfxSetting, createFpsWatchdog } from '@/lib/gfx';

export function useGfxQuality(): {
  state: GfxState;
  tier: GfxState['tier'];
  setSetting: (setting: GfxSetting) => void;
  isEnabled: boolean;
  isHigh: boolean;
  isLow: boolean;
} {
  const [state, setState] = useState<GfxState>(getGfxState);

  useEffect(() => {
    // Cập nhật state ban đầu trên client
    setState(getGfxState());

    // Lắng nghe thay đổi setting
    const unsubscribe = subscribeGfx((newState) => {
      setState(newState);
    });

    // Kích hoạt FPS watchdog trong 2s đầu nếu đang bật 3D
    const cancelWatchdog = createFpsWatchdog();

    return () => {
      unsubscribe();
      cancelWatchdog();
    };
  }, []);

  return {
    state,
    tier: state.tier,
    setSetting: setGfxSetting,
    isEnabled: state.tier !== 'off',
    isHigh: state.tier === 'high',
    isLow: state.tier === 'low',
  };
}

