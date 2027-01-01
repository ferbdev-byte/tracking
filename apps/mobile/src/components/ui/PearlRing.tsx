import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const point = (c: number, r: number, at: number) => { const a = (at / 100) * 2 * Math.PI - Math.PI / 2; return [c + r * Math.cos(a), c + r * Math.sin(a)]; };
const n = (v: number) => v.toFixed(2);

/** The outline of the ring's part from `a` to `b` (0–100, clockwise from 12 o'clock); 100 or more apart is the whole circle. */
export function ringArc(size: number, r: number, a: number, b: number) {
  const c = size / 2, [x1, y1] = point(c, r, a);
  if (b - a >= 100) { const [x2, y2] = point(c, r, a + 50); return `M${n(x1)} ${n(y1)} A${r} ${r} 0 1 1 ${n(x2)} ${n(y2)} A${r} ${r} 0 1 1 ${n(x1)} ${n(y1)} Z`; }
  const [x2, y2] = point(c, r, b);
  return `M${n(x1)} ${n(y1)} A${r} ${r} 0 ${b - a > 50 ? 1 : 0} 1 ${n(x2)} ${n(y2)}`;
}

/**
 * Kiểu D · Vòng Ngọc (B270): a span of time as a ring, read clockwise from 12 o'clock. `from`..`to` (0–100) is the part done;
 * `rest` a part that does not count (the lunch break), drawn thin; the pearl sits at `to`: where things stand now. Colours
 * come from the block the ring lies on (theme stateBlocks: track, accent, bg). Drawn with Svg and Path only. It is a picture:
 * the caller says the state in words (accessibilityLabel on its own view).
 */
export default function PearlRing({ size = 56, stroke = 8, from = 0, to = 0, rest, track, fill, pearl, ground }: {
  size?: number; stroke?: number; from?: number; to?: number; rest?: [number, number] | null;
  /** the resting ring; the part done; the pearl; the colour under the ring (the pearl's rim and the cut at the break) */
  track: string; fill: string; pearl: string; ground: string;
}) {
  const bead = stroke / 2 + 3, r = size / 2 - bead, [px, py] = point(size / 2, r, to);
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
    <Svg width={size} height={size}>
      <Path d={ringArc(size, r, 0, 100)} stroke={track} strokeWidth={stroke} fill="none" />
      {to > from ? <Path d={ringArc(size, r, from, to)} stroke={fill} strokeWidth={stroke} strokeLinecap="round" fill="none" /> : null}
      {rest && rest[1] > rest[0] ? <>
        <Path d={ringArc(size, r, rest[0], rest[1])} stroke={ground} strokeWidth={stroke + 2} fill="none" />
        <Path d={ringArc(size, r, rest[0], rest[1])} stroke={track} strokeWidth={Math.max(2, stroke / 3)} strokeLinecap="round" fill="none" />
      </> : null}
      <Path d={`M${n(px - bead)} ${n(py)} a${bead} ${bead} 0 1 0 ${bead * 2} 0 a${bead} ${bead} 0 1 0 ${-bead * 2} 0 Z`} fill={pearl} stroke={ground} strokeWidth={3} />
    </Svg>
  </View>;
}
