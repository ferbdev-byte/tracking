import { TextStyle, Platform } from 'react-native';

export const TAB_BAR_HEIGHT = Platform.OS === 'ios' ? 88 : 76;

export const theme = {
  colors: {
    // Enterprise Field-Ready Light Theme (Tương phản cao ngoài trời nắng)
    background: '#f1f5f9', // slate-100 dịu mắt, chống chói
    backgroundSubtle: '#e2e8f0', // slate-200
    surface: '#ffffff', // pure white
    surfaceElevated: '#f8fafc', // slate-50
    surfaceCard: '#ffffff',
    
    // Brand Accent (Xanh công nghệ sắc nét, nhận diện FieldPulse)
    primary: '#0284c7', // sky-600
    primaryLight: '#38bdf8', // sky-400
    primaryDark: '#0369a1', // sky-700
    primaryGlow: 'rgba(2, 132, 199, 0.18)',

    // Secondary Accent
    secondary: '#475569', // slate-600
    secondaryLight: '#94a3b8',
    
    // Semantic States (Đậm nét, dễ phân biệt ngoài trời)
    success: '#16a34a', // green-600
    successLight: 'rgba(22, 163, 74, 0.12)',
    successDark: '#15803d',
    
    warning: '#d97706', // amber-600
    warningLight: 'rgba(217, 119, 6, 0.12)',
    warningDark: '#b45309',
    
    danger: '#dc2626', // red-600
    dangerLight: 'rgba(220, 38, 38, 0.12)',
    dangerDark: '#b91c1c',

    info: '#2563eb', // blue-600
    infoLight: 'rgba(37, 99, 235, 0.12)',

    // Typography (Tương phản cao theo chuẩn accessibility ngoài trời)
    textPrimary: '#0f172a', // slate-900 (rất đậm, nét căng)
    textSecondary: '#334155', // slate-700 (đọc rõ dưới nắng)
    textTertiary: '#64748b', // slate-500
    textMuted: '#94a3b8', // slate-400
    textInverted: '#ffffff',

    // Structural
    border: 'rgba(15, 23, 42, 0.08)', 
    borderStrong: 'rgba(15, 23, 42, 0.16)',
    borderActive: '#0284c7',
    transparent: 'transparent',
    overlay: 'rgba(15, 23, 42, 0.65)',
    overlayLight: 'rgba(255, 255, 255, 0.85)',
  },
  spacing: {
    xxs: 2,
    xs: 4,
    sm: 8,
    md: 14,
    lg: 20,
    xl: 28,
    xxl: 40,
    xxxl: 56,
  },
  radius: {
    xs: 6,
    sm: 10,
    md: 14,
    lg: 18,
    xl: 24,
    xxl: 32,
    full: 9999,
  },
  typography: {
    h1: { fontSize: 28, fontWeight: '800' as TextStyle['fontWeight'], letterSpacing: -0.8, color: '#0f172a' },
    h2: { fontSize: 22, fontWeight: '800' as TextStyle['fontWeight'], letterSpacing: -0.4, color: '#0f172a' },
    h3: { fontSize: 17, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: -0.2, color: '#0f172a' },
    subtitle: { fontSize: 14, fontWeight: '600' as TextStyle['fontWeight'], letterSpacing: 0, color: '#334155' },
    bodyLg: { fontSize: 16, fontWeight: '600' as TextStyle['fontWeight'], letterSpacing: 0, color: '#0f172a' },
    body: { fontSize: 14.5, fontWeight: '500' as TextStyle['fontWeight'], letterSpacing: 0, color: '#334155' },
    caption: { fontSize: 12.5, fontWeight: '600' as TextStyle['fontWeight'], letterSpacing: 0.2, color: '#64748b' },
    captionBold: { fontSize: 12, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: 0.4, color: '#334155' },
    mono: { fontSize: 13, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: 0.8, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  },
  shadows: {
    soft: {
      shadowColor: '#0f172a',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
      elevation: 2,
    },
    card: {
      shadowColor: '#0f172a',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.08,
      shadowRadius: 14,
      elevation: 3,
    },
    float: {
      shadowColor: '#0284c7',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.22,
      shadowRadius: 16,
      elevation: 6,
    },
    danger: {
      shadowColor: '#dc2626',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.22,
      shadowRadius: 16,
      elevation: 6,
    }
  },
  // Kích thước tương tác tiêu chuẩn ngoài hiện trường (Thumb-friendly >= 48px)
  touchTarget: {
    minHeight: 48,
    buttonHeight: 52,
    largeButtonHeight: 60,
    iconButtonSize: 48,
  }
};
