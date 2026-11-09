import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { theme } from '../theme';

/** FieldPulse: an F monogram inside a location pin, without a health/pulse symbol. White on the navy band. */
export default function FieldPulseLogo({ size = 32, color = theme.colors.primary }: { size?: number; color?: string }) {
  return <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Path fill={color} fillRule="evenodd" d="M32 5C19.3 5 10 14.6 10 27c0 14.2 22 32 22 32s22-17.8 22-32C54 14.6 44.7 5 32 5Zm-7 13h16v5H30v5h9v5h-9v9h-5V18Z" />
  </Svg>;
}
