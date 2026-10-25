import React, { useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { useReduceMotion } from '../../theme/motion';
export interface ParticleNetworkProps { style?: StyleProp<ViewStyle>; isSuccess?: boolean; onSuccessAnimationDone?: () => void }
export default function ParticleNetwork({ style, isSuccess = false, onSuccessAnimationDone }: ParticleNetworkProps) {
  const reduceMotion = useReduceMotion();
  useEffect(() => {
    if (!isSuccess || !onSuccessAnimationDone) return;
    const timer = setTimeout(onSuccessAnimationDone, reduceMotion ? 0 : 550);
    return () => clearTimeout(timer);
  }, [isSuccess, onSuccessAnimationDone, reduceMotion]);
  // The navigator owns the single shared animated background.
  return null;
}
