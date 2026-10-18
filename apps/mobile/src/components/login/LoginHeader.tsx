import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { MapPin } from 'lucide-react-native';
import { theme } from '../../theme';

export default function LoginHeader() {
  return (
    <View style={styles.container}>
      {/* Animated Logo Box with Glow */}
      <Animated.View
        entering={FadeInDown.duration(600).springify().damping(12)}
        style={styles.logoWrapper}
      >
        <LinearGradient
          colors={[theme.colors.primary, theme.colors.primaryDark]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.logoBox}
        >
          <MapPin size={42} color="#FFFFFF" strokeWidth={2.4} />
        </LinearGradient>
        <View style={styles.logoGlow} />
      </Animated.View>

      {/* App Name */}
      <Animated.Text
        entering={FadeInDown.delay(120).duration(500)}
        style={styles.brandTitle}
      >
        FieldPulse
      </Animated.Text>

      {/* App Subtitle */}
      <Animated.Text
        entering={FadeInDown.delay(200).duration(500)}
        style={styles.brandSubtitle}
      >
        Hệ thống chấm công & định vị nhân viên
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoWrapper: {
    position: 'relative',
    marginBottom: 18,
  },
  logoBox: {
    width: 84,
    height: 84,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    ...theme.shadows.float,
  },
  logoGlow: {
    position: 'absolute',
    top: 6,
    left: 6,
    right: -6,
    bottom: -6,
    backgroundColor: theme.colors.primary,
    opacity: 0.35,
    borderRadius: 24,
    zIndex: 1,
  },
  brandTitle: {
    fontSize: 34,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.8,
    marginBottom: 6,
  },
  brandSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(224, 242, 254, 0.75)',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
});
