import { palette } from './designTokens';
// Calm Enterprise (light) is the only designed theme; legacy keys map onto it in designTokens.palette.

export const lightColors: { [K in keyof typeof palette]: string } = { ...palette };

// Dark theme is deferred by the design system; dark-mode devices keep the readable Calm light values.
export const darkColors: typeof lightColors & Record<keyof typeof palette, string> = lightColors;

export type ThemeColors = typeof lightColors;
