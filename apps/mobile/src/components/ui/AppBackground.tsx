import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { theme } from '../../theme';
export interface AppBackgroundProps { style?: StyleProp<ViewStyle> }
function AppBackground({ style }: AppBackgroundProps) {
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.background, style]}>
    <View style={styles.warmGlow} /><View style={styles.coolGlow} />
  </View>;
}
const styles = StyleSheet.create({
  background: { backgroundColor: theme.colors.background, overflow: 'hidden' },
  warmGlow: { position: 'absolute', width: 280, height: 280, borderRadius: 140, top: -195, right: -90, backgroundColor: 'rgba(255,152,106,0.06)' },
  coolGlow: { position: 'absolute', width: 340, height: 340, borderRadius: 170, bottom: -250, left: -190, backgroundColor: 'rgba(114,138,255,0.05)' },
});
export default memo(AppBackground);
