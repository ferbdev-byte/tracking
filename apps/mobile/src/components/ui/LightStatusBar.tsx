import React from 'react';
import { useIsFocused } from '@react-navigation/native';

/**
 * White status-bar content while this screen is in front (its navy band sits under the bar). It joins React Native's
 * status-bar stack only while focused, so leaving the screen falls back to the app's dark default on its own.
 */
export default function LightStatusBar() {
  const focused = useIsFocused();
  if (!focused) return null;
  // Required here, not at the top: Node tests load the screens without the native status-bar module.
  const { StatusBar } = require('expo-status-bar');
  return <StatusBar style="light" />;
}
