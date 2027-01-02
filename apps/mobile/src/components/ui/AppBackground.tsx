import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { theme, sky as skyB, UI_KIEU, UI_HUONG, bloomSky } from '../../theme';
import { WEAK_DEVICE } from '../../theme/weakDevice'; // B275: an old Android phone draws the ground without the soft blobs
// Calm canvas: one flat neutral colour, no gradients or decorative glows. Kiểu B (đề xuất B240b) paints a soft sky instead:
// three light stops and three blurred blobs behind every main screen (their grounds are clear: palette.screenGround).
// Hướng H (Liquid Glass ít màu) paints its own band under the glass: the main violet into a pale blue.
const H = UI_KIEU === 'd' && UI_HUONG === 'h';
const sky = H ? bloomSky : skyB;
export interface AppBackgroundProps { style?: StyleProp<ViewStyle> }
function AppBackground({ style }: AppBackgroundProps) {
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.background, style]}>
      {UI_KIEU === 'b' || H ? (
        <Svg width="100%" height="100%" viewBox="0 0 100 200" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="skyFall" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={sky.top} />
              <Stop offset="0.55" stopColor={sky.mid} />
              <Stop offset="1" stopColor={sky.bottom} />
            </LinearGradient>
            {sky.blobs.map((color, i) => (
              <RadialGradient key={color} id={`skyBlob${i}`} cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={color} stopOpacity={sky.blobAlpha} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </RadialGradient>
            ))}
          </Defs>
          <Rect x="0" y="0" width="100" height="200" fill="url(#skyFall)" />
          {WEAK_DEVICE ? null : (<>
            <Circle cx="8" cy="22" r="48" fill="url(#skyBlob0)" />
            <Circle cx="98" cy="92" r="42" fill="url(#skyBlob1)" />
            <Circle cx="18" cy="176" r="46" fill="url(#skyBlob2)" />
          </>)}
        </Svg>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({ background: { backgroundColor: theme.colors.canvas } });
export default memo(AppBackground);
