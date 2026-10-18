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

export const darkColors: typeof lightColors = {
  // Base Backgrounds (Deep dark zinc aesthetic matching web-admin)
  background: '#09090b', // zinc-950
  backgroundSubtle: '#18181b', // zinc-900
  surface: '#18181b', // zinc-900
  surfaceElevated: '#27272a', // zinc-800
  surfaceCard: '#18181b',
  surfaceHover: 'rgba(255, 255, 255, 0.06)',

  // Brand Accents
  primary: '#38bdf8', // sky-400 for dark mode clarity
  primaryLight: '#7dd3fc',
  primaryDark: '#0284c7',
  primaryGlow: 'rgba(56, 189, 248, 0.22)',

  // Heat Accent (Aligned with web-admin)
  accent: '#fa5d19',
  accentHover: '#ea580c',
  accentGlow: 'rgba(250, 93, 25, 0.30)',
  accentSubtle: 'rgba(250, 93, 25, 0.15)',

  // Secondary
  secondary: '#94a3b8',
  secondaryLight: '#cbd5e1',

  // Status & Telemetry
  success: '#22c55e',
  successLight: 'rgba(34, 197, 94, 0.18)',
  successDark: '#16a34a',
  live: '#22c55e',
  liveGlow: 'rgba(34, 197, 94, 0.30)',

  warning: '#f59e0b',
  warningLight: 'rgba(245, 158, 11, 0.18)',
  warningDark: '#d97706',

  danger: '#ef4444',
  dangerLight: 'rgba(239, 68, 68, 0.18)',
  dangerDark: '#dc2626',

  info: '#3b82f6',
  infoLight: 'rgba(59, 130, 246, 0.18)',

  // High-contrast Typography for dark mode
  textPrimary: '#fafafa', // zinc-50
  textSecondary: '#d4d4d8', // zinc-300
  textTertiary: '#a1a1aa', // zinc-400
  textMuted: '#71717a', // zinc-500
  textInverted: '#09090b',

  // Structural & Borders
  border: '#27272a', // zinc-800
  borderStrong: '#3f3f46', // zinc-700
  borderActive: '#38bdf8',
  divider: '#27272a',
  transparent: 'transparent',
  overlay: 'rgba(0, 0, 0, 0.80)',
  overlayLight: 'rgba(24, 24, 27, 0.85)',
  skeletonBase: '#27272a',
  skeletonHighlight: '#3f3f46',
};

export type ThemeColors = typeof lightColors;
