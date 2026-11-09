import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { theme } from '../../theme';
// Calm canvas: one flat neutral colour, no gradients or decorative glows.
export interface AppBackgroundProps { style?: StyleProp<ViewStyle> }
function AppBackground({ style }: AppBackgroundProps) {
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.background, style]} />;
}
const styles = StyleSheet.create({ background: { backgroundColor: theme.colors.canvas } });
export default memo(AppBackground);
