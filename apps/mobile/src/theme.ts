import { TextStyle, Platform } from 'react-native';

export const TAB_BAR_HEIGHT = Platform.OS === 'ios' ? 88 : 76;


export const theme = {
  colors: {
    // Enterprise Light Tech Theme
    background: '#f8fafc', // slate-50
    surface: '#ffffff', // white
    surfaceElevated: '#f1f5f9', // slate-100
    
    // Brand Accent
    primary: '#3b82f6', // blue-500
    primaryLight: '#60a5fa', 
    primaryDark: '#2563eb',
    
    // Semantic States
    success: '#10b981', // Emerald 500
    successLight: 'rgba(16, 185, 129, 0.1)',
    warning: '#f59e0b', // Amber 500
    warningLight: 'rgba(245, 158, 11, 0.1)',
    danger: '#ef4444', // Red 500
    dangerLight: 'rgba(239, 68, 68, 0.1)',

    // Typography
    textPrimary: '#0f172a', // slate-900
    textSecondary: '#475569', // slate-600
    textTertiary: '#94a3b8', // slate-400

    // Structural
    border: 'rgba(0, 0, 0, 0.08)', 
    borderStrong: 'rgba(0, 0, 0, 0.15)',
    transparent: 'transparent',
    overlay: 'rgba(255, 255, 255, 0.7)',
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
      shadowColor: '#3b82f6', // Accent glow for primary actions
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.2,
      shadowRadius: 20,
      elevation: 8,
    }
  }
};
