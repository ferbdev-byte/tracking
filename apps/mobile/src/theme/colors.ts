import { palette } from './designTokens';
// Design Tokens - Color Palette aligned with web-admin & enterprise field needs

export const lightColors = {
  // Base Backgrounds (Clean, high daylight contrast)
  background: '#f1f5f9', // slate-100
  backgroundSubtle: '#e2e8f0', // slate-200
  surface: '#ffffff', // pure white
  surfaceElevated: '#f8fafc', // slate-50
  surfaceCard: '#ffffff',
  surfaceHover: '#f1f5f9',

  // Brand Accents
  primary: '#0284c7', // sky-600
  primaryLight: '#38bdf8', // sky-400
  primaryDark: '#0369a1', // sky-700
  primaryGlow: 'rgba(2, 132, 199, 0.16)',

  // Heat Accent (Aligned with web-admin)
  accent: '#fa5d19',
  accentHover: '#ea580c',
  accentGlow: 'rgba(250, 93, 25, 0.20)',
  accentSubtle: 'rgba(250, 93, 25, 0.10)',

  // Secondary Accent
  secondary: '#475569', // slate-600
  secondaryLight: '#94a3b8',

  // Status & Telemetry
  success: '#16a34a', // green-600
  successLight: 'rgba(22, 163, 74, 0.12)',
  successDark: '#15803d',
  live: '#22c55e',
  liveGlow: 'rgba(34, 197, 94, 0.22)',

  warning: '#d97706', // amber-600
  warningLight: 'rgba(217, 119, 6, 0.12)',
  warningDark: '#b45309',

  danger: '#dc2626', // red-600
  dangerLight: 'rgba(220, 38, 38, 0.12)',
  dangerDark: '#b91c1c',

  info: '#2563eb', // blue-600
  infoLight: 'rgba(37, 99, 235, 0.12)',

  // High-contrast Typography
  textPrimary: '#0f172a', // slate-900
  textSecondary: '#334155', // slate-700
  textTertiary: '#64748b', // slate-500
  textMuted: '#94a3b8', // slate-400
  textInverted: '#ffffff',

  // Structural & Borders
  border: 'rgba(15, 23, 42, 0.08)',
  borderStrong: 'rgba(15, 23, 42, 0.16)',
  borderActive: '#0284c7',
  divider: 'rgba(15, 23, 42, 0.06)',
  transparent: 'transparent',
  overlay: 'rgba(15, 23, 42, 0.65)',
  overlayLight: 'rgba(255, 255, 255, 0.85)',
  skeletonBase: '#e2e8f0',
  skeletonHighlight: '#f8fafc',
};

export const darkColors: typeof lightColors & Record<keyof typeof palette, string> = { ...lightColors, ...palette };

export type ThemeColors = typeof lightColors;
