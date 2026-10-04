import { TextStyle } from 'react-native';

export const theme = {
  colors: {
    // Evondev Premium Dark Theme
    background: '#09090b', // zinc-950
    surface: '#18181b', // zinc-900 (panel/card base)
    surfaceElevated: '#27272a', // zinc-800
    
    // Brand Accent
    primary: '#fa5d19', // Vibrant orange
    primaryLight: '#ff7a3e', 
    primaryDark: '#d9470a',
    
    // Semantic States
    success: '#10b981', // Emerald 500
    successLight: 'rgba(16, 185, 129, 0.1)',
    warning: '#f59e0b', // Amber 500
    warningLight: 'rgba(245, 158, 11, 0.1)',
    danger: '#ef4444', // Red 500
    dangerLight: 'rgba(239, 68, 68, 0.1)',

    // Typography
    textPrimary: '#ffffff',
    textSecondary: '#a1a1aa', // zinc-400
    textTertiary: '#71717a', // zinc-500

    // Structural
    border: 'rgba(255, 255, 255, 0.1)', 
    borderStrong: 'rgba(255, 255, 255, 0.15)',
    transparent: 'transparent',
    overlay: 'rgba(0, 0, 0, 0.7)',
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
    xxxl: 64,
  },
  radius: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
    full: 9999,
  },
  typography: {
    h1: { fontSize: 32, fontWeight: '900' as TextStyle['fontWeight'], letterSpacing: -1 },
    h2: { fontSize: 24, fontWeight: '800' as TextStyle['fontWeight'], letterSpacing: -0.5 },
    h3: { fontSize: 18, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: -0.2 },
    bodyLg: { fontSize: 16, fontWeight: '600' as TextStyle['fontWeight'], letterSpacing: 0 },
    body: { fontSize: 15, fontWeight: '500' as TextStyle['fontWeight'], letterSpacing: 0 },
    caption: { fontSize: 13, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: 0.5 },
    mono: { fontSize: 13, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: 1, fontFamily: 'monospace' },
  },
  shadows: {
    soft: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 12,
      elevation: 4,
    },
    float: {
      shadowColor: '#fa5d19', // Accent glow for primary actions
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.3,
      shadowRadius: 24,
      elevation: 10,
    }
  }
};
