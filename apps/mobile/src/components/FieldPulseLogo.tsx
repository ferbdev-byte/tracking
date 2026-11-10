import React from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { fresh } from '../theme';
import { LOGO_BOX, LOGO_DRAGON, LOGO_GOLD, LOGO_PEARL } from './brand/logoShape';

/** The gold of the dragon; put it inside the same <Svg> as the path it fills. */
export function LogoGold({ id = 'bls-gold' }: { id?: string }) {
  return <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={LOGO_GOLD[0]} /><Stop offset="1" stopColor={LOGO_GOLD[1]} /></LinearGradient></Defs>;
}

/**
 * The app's mark, still: the company's gold dragon holding a lime pearl (owner 11/11/2026, "B · Rồng ngậm ngọc"). It is
 * drawn for a dark ground: put it on the ink tile (`fresh.dock`). The same drawing is the launcher icon
 * (scripts/generate-mobile-brand.cjs); brand/LogoMotion is the one that moves.
 */
export default function FieldPulseLogo({ size = 32 }: { size?: number }) {
  return <Svg width={size} height={size} viewBox={`0 0 ${LOGO_BOX} ${LOGO_BOX}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <LogoGold />
    <Path d={LOGO_DRAGON} fill="url(#bls-gold)" />
    <Circle cx={LOGO_PEARL.x} cy={LOGO_PEARL.y} r={LOGO_PEARL.r} fill={fresh.glow} />
  </Svg>;
}
