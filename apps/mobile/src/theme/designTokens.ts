// Canonical values for apps/mobile/DESIGN.md. RN dimensions use logical pixels.
export const palette = {
  workSurface: '#242C40', workSurfaceDeep: '#1A2030', workBorder: '#343E56', workText: '#F5F6FB', workMuted: '#ABB4CB', workSecondary: '#ABB4CB',
  background: '#0E1119', backgroundSubtle: '#141925',
  surface: '#1A2030', surfaceElevated: '#242C40', surfaceCard: '#1A2030', surfaceHover: '#2D3650',
  primary: '#FF986A', primaryLight: '#FFB78A', primaryDark: '#FF8754', primaryGlow: 'rgba(255, 130, 72, 0.16)',
  accent: '#FF8754', accentHover: '#E65116', accentGlow: 'rgba(250, 93, 25, 0.18)', accentSubtle: '#2C2529',
  secondary: '#ABB4CB', secondaryLight: '#D5DEEB',
  success: '#7AE2B0', successLight: '#1B312F', successDark: '#17996A', live: '#7AE2B0', liveGlow: 'rgba(82, 214, 160, 0.18)',
  warning: '#F5CF88', warningLight: 'rgba(244, 196, 106, 0.12)', warningDark: '#A96E0B',
  danger: '#FF7C8A', dangerLight: '#30272F', dangerDark: '#C9324A',
  info: '#67D5E9', infoLight: 'rgba(103, 213, 233, 0.12)',
  textPrimary: '#F5F6FB', textSecondary: '#ABB4CB', textTertiary: '#ABB4CB', textMuted: '#A3AEC5', textInverted: '#0E1119',
  border: '#343E56', borderStrong: '#46516C', borderActive: '#FF986A', divider: '#243044',
  transparent: 'transparent', overlay: 'rgba(3, 7, 14, 0.78)', overlayLight: 'rgba(20, 27, 38, 0.96)',
  skeletonBase: '#242C40', skeletonHighlight: '#29384D',
} as const;

export const layout = { screenInset: 20, editorialInset: 24, compactInset: 16, controlHeight: 52, minTouch: 48, cardRadius: 26, controlRadius: 17 } as const;
export const motionSpec = { pressScale: 0.96, revealOffset: 10, revealDuration: 380, tabDuration: 260 } as const;
