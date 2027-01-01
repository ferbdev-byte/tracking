import { Platform, useColorScheme } from 'react-native';
import { lightColors, darkColors, ThemeColors } from './colors';
import { spacing, Spacing } from './spacing';
import { radius, Radius } from './radius';
import { typography, Typography } from './typography';
import { shadows, Shadows } from './shadows';
import { motion } from './motion';
import { brand, tints, hero } from './designTokens';
import { UI_KIEU } from './uiKieu';

// The ink dock (navigation/TabBar): its height, and how far its top edge stands above the screen bottom for a gesture
// inset. The action stub of Hôm nay and Ca làm sits on that edge. Kiểu A (đề xuất B240b) floats a taller pill; kiểu C
// (B240c) lays a full-width forest slab on the bottom edge, its top at the same height.
// Kiểu D (B270) floats an ink pill of A's height.
export const DOCK_HEIGHT = UI_KIEU === 'a' || UI_KIEU === 'd' ? 72 : UI_KIEU === 'c' ? 68 : 66;
// Single bottom-padding token for screens above the tab bar (AppNavigator re-exports it as CUSTOM_TAB_BAR_HEIGHT):
// the flat bar (60 + its 1 px line) plus the phone's gesture inset and a little air for the last card.
export const TAB_BAR_HEIGHT = (Platform.OS === 'ios' ? 104 : 92) + DOCK_HEIGHT - 66;
export const dockTop = (insetBottom: number) => Math.max(insetBottom, 10) + DOCK_HEIGHT;

export const theme = {
  colors: lightColors,
  brand,
  // figure tiles only, by meaning (see designTokens.tints)
  tints,
  // the navy band at the top of Hôm nay, Ca làm and Đăng nhập
  hero,
  spacing,
  radius,
  typography,
  shadows,
  motion,
  touchTarget: {
    minHeight: 44,
    buttonHeight: 48,
    largeButtonHeight: 56,
    iconButtonSize: 44,
  },
};

// Dark theme is deferred (design system README); it resolves to the same Calm light values.
export const darkTheme = {
  ...theme,
  colors: darkColors,
};

export function getTheme(mode: 'light' | 'dark' = 'light') {
  return mode === 'dark' ? darkTheme : theme;
}

export function useAppTheme() {
  const scheme = useColorScheme();
  return scheme === 'dark' ? darkTheme : theme;
}

export * from './colors';
export * from './spacing';
export * from './radius';
export * from './typography';
export * from './shadows';
export * from './motion';
export * from './fonts';

export * from './designTokens';
export * from './uiKieu';
export * from './uiSac';
// hướng H for files the tests load with a mocked '../theme' only (TermsGate): the switch and H's own values
export { UI_HUONG } from './uiHuong';
export { bloomLook, bloomSky } from './bloom';
