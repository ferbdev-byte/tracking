import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useReduceMotion } from '../theme/motion';

// Decorative effects only. This never controls location tracking or sync tasks.
export function useVisualMotion() {
  const focused = useIsFocused();
  const reduceMotion = useReduceMotion();
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  return focused && active && !reduceMotion;
}
