// App fonts (owner 10/11/2026, direction "C · Giấy & Mực"): two families. Titles, figures and every bold word are set in
// Bricolage Grotesque (700, 800); reading text in Manrope (400, 500, 600). Both SIL Open Font License (assets/fonts/OFL.txt),
// both cover every Vietnamese letter and ₫ and have tabular figures. Each weight is registered as its own family because
// Android maps one file per family.
// No react-native import at the top: Node tests import the theme, and the preview bundle wraps react-native-web itself.
// Đề xuất B240c, C · Bảng hiệu ngoài trời (theme/uiKieu.ts): Big Shoulders Bold, a condensed civic-signage face, sets titles
// and the screen's figures (narrow, so a figure can be very big and stay on one line); Work Sans in two weights sets every
// word read. Both SIL OFL (assets/fonts/BigShoulders-OFL.txt, WorkSans-OFL.txt), both with every Vietnamese letter and ₫.
// Kiểu D · Vòng Ngọc (B270): one family, Google Sans Flex (SIL OFL 1.1, no reserved font name: assets/fonts/GoogleSansFlex-OFL.txt),
// cut from the v5.000 variable font into five static files — text at 400, 500, 600 and 700, and a fully rounded ExtraBold
// (ROND 100) for titles and figures. The source has no ₫: each cut adds one (đ over a bar). Tabular figures are in every cut.
import { UI_KIEU } from './uiKieu';

export const FONT = UI_KIEU === 'd' ? {
  regular: 'GoogleSansFlex-Regular',
  medium: 'GoogleSansFlex-Medium',
  semibold: 'GoogleSansFlex-SemiBold',
  bold: 'GoogleSansFlex-Bold',
  heavy: 'GoogleSansFlex-RoundedExtraBold',
} as const : UI_KIEU === 'c' ? {
  regular: 'WorkSans-Regular',
  medium: 'WorkSans-Regular',
  semibold: 'WorkSans-Bold',
  bold: 'WorkSans-Bold',
  heavy: 'BigShoulders-Bold',
} as const : {
  regular: 'Manrope-Regular',
  medium: 'Manrope-Medium',
  semibold: 'Manrope-SemiBold',
  bold: 'BricolageGrotesque-Bold',
  heavy: 'BricolageGrotesque-ExtraBold',
} as const;
const OURS = new Set<string>(Object.values(FONT));

const FAMILY_FOR_WEIGHT: Record<string, string> = {
  normal: FONT.regular, '100': FONT.regular, '200': FONT.regular, '300': FONT.regular, '400': FONT.regular,
  '500': FONT.medium, '600': FONT.semibold, bold: FONT.bold, '700': FONT.bold, '800': FONT.heavy, '900': FONT.heavy,
};

/** The family that draws `weight` (a style's fontWeight) in the app fonts. */
export function fontFamilyFor(weight?: string | number | null) {
  return FAMILY_FOR_WEIGHT[String(weight ?? '400')] || FONT.regular;
}

/**
 * The style a Text renders with. An explicit fontWeight picks the family for that weight (and is reset to normal so Android
 * never fakes bold on a bold file); a family of ours with no weight stays; another family (monospace) is left alone; a
 * nested Text with neither inherits from its parent, a root Text with neither gets Regular.
 */
export function appFontStyle(flat: Record<string, any> | null | undefined, nested: boolean): Record<string, any> | null {
  const family = flat?.fontFamily, weight = flat?.fontWeight;
  if (family && !OURS.has(family)) return null;
  if (weight != null) return { fontFamily: fontFamilyFor(weight), fontWeight: 'normal' };
  if (family) return null;
  return nested ? null : { fontFamily: FONT.regular };
}

/** Wraps Text / TextInput so every string in the app is set in the app font, whatever its style array holds. */
export function makeFontWrapper(React: any, Original: any, flatten: (style: any) => any, AncestorContext: any, name: string) {
  const Wrapped = (props: any) => {
    const nested = AncestorContext ? !!React.useContext(AncestorContext) : false;
    const extra = appFontStyle(flatten(props.style), nested);
    return React.createElement(Original, extra ? { ...props, style: [props.style, extra] } : props);
  };
  Object.assign(Wrapped, Original);
  Wrapped.displayName = name;
  return Wrapped;
}

let installed = false;
/** Called once by theme/installFont.ts, the first module index.ts imports. Until the files load (App.tsx), Android draws its default font. */
export function installAppFont() {
  if (installed) return;
  installed = true;
  const React = require('react');
  const RN = require('react-native');
  const context = RN.unstable_TextAncestorContext;
  for (const name of ['Text', 'TextInput']) {
    const Wrapped = makeFontWrapper(React, RN[name], RN.StyleSheet.flatten, name === 'Text' ? context : null, name);
    // react-native exports its components as configurable getters; it patches its own exports the same way.
    Object.defineProperty(RN, name, { configurable: true, enumerable: true, get: () => Wrapped });
  }
}

/** The files for expo-font's loadAsync, keyed by family (a function, so Node tests that import the theme never load a .ttf). */
export function fontFiles(): Record<string, any> {
  // shortcut: every look's files sit in the bundle (static requires: C's 475 KB, the other looks' 476 KB, kept while the web
  // demo switches looks); drop the Manrope and Bricolage files when Giấy & Mực, A and B leave the code
  if (UI_KIEU === 'd') return {
    'GoogleSansFlex-Regular': require('../../assets/fonts/GoogleSansFlex-Regular.ttf'),
    'GoogleSansFlex-Medium': require('../../assets/fonts/GoogleSansFlex-Medium.ttf'),
    'GoogleSansFlex-SemiBold': require('../../assets/fonts/GoogleSansFlex-SemiBold.ttf'),
    'GoogleSansFlex-Bold': require('../../assets/fonts/GoogleSansFlex-Bold.ttf'),
    'GoogleSansFlex-RoundedExtraBold': require('../../assets/fonts/GoogleSansFlex-RoundedExtraBold.ttf'),
  };
  if (UI_KIEU === 'c') return {
    'WorkSans-Regular': require('../../assets/fonts/WorkSans-Regular.ttf'),
    'WorkSans-Bold': require('../../assets/fonts/WorkSans-Bold.ttf'),
    'BigShoulders-Bold': require('../../assets/fonts/BigShoulders-Bold.ttf'),
  };
  return {
    [FONT.regular]: require('../../assets/fonts/Manrope-Regular.ttf'),
    [FONT.medium]: require('../../assets/fonts/Manrope-Medium.ttf'),
    [FONT.semibold]: require('../../assets/fonts/Manrope-SemiBold.ttf'),
    [FONT.bold]: require('../../assets/fonts/BricolageGrotesque-Bold.ttf'),
    [FONT.heavy]: require('../../assets/fonts/BricolageGrotesque-ExtraBold.ttf'),
  };
}
