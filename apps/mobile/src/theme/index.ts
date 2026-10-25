import { Platform, useColorScheme } from 'react-native';
import { lightColors, darkColors, ThemeColors } from './colors';
import { spacing, Spacing } from './spacing';
import { radius, Radius } from './radius';
import { typography, Typography } from './typography';
import { shadows, Shadows } from './shadows';
import { motion } from './motion';

export const TAB_BAR_HEIGHT = Platform.OS === 'ios' ? 88 : 76;

export const theme = {
  colors: darkColors,
  spacing,
  radius,
  typography,
  shadows,
  motion,
  touchTarget: {
    minHeight: 48,
    buttonHeight: 52,
    largeButtonHeight: 60,
    iconButtonSize: 48,
  },
};

export const darkTheme = {
  ...theme,
  colors: darkColors,
};

export function getTheme(mode: 'light' | 'dark' = 'light') {
  return mode === 'dark' ? darkTheme : { ...theme, colors: lightColors };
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

export * from './designTokens';
