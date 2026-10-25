import React from 'react';
import {
  Text,
  StyleSheet,
  ActivityIndicator,
  View,
  ViewStyle,
  TextStyle,
  StyleProp,
  Platform,
  AccessibilityRole,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import AnimatedButton from './AnimatedButton';
import { theme } from '../theme';

interface FieldButtonProps {
  title: string;
  onPress: () => void | Promise<void>;
  disabled?: boolean;
  loading?: boolean;
  loadingText?: string;
  variant?: 'primary' | 'secondary' | 'success' | 'danger' | 'warning' | 'outline' | 'ghost';
  size?: 'md' | 'lg' | 'xl';
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
}

export default function FieldButton({
  title,
  onPress,
  disabled = false,
  loading = false,
  loadingText,
  variant = 'primary',
  size = 'lg',
  icon,
  iconPosition = 'left',
  style,
  textStyle,
  accessibilityLabel,
}: FieldButtonProps) {
  const isInteractive = !disabled && !loading;

  const getHeight = () => {
    switch (size) {
      case 'xl':
        return theme.touchTarget.largeButtonHeight; // 60px
      case 'md':
        return theme.touchTarget.minHeight;
      default:
        return theme.touchTarget.buttonHeight; // 52px
    }
  };

  const getGradientColors = (): readonly [string, string] => {
    switch (variant) {
      case 'success':
        return [theme.colors.success, theme.colors.success];
      case 'danger':
        return [theme.colors.danger, theme.colors.danger];
      case 'warning':
        return [theme.colors.warning, theme.colors.warning];
      default:
        return [theme.colors.primary, theme.colors.primaryDark];
    }
  };

  const isGradientVariant = ['primary', 'success', 'danger', 'warning'].includes(variant);

  const renderContent = (textColor: string) => (
    <View style={styles.contentRow}>
      {loading ? (
        <>
          <ActivityIndicator color={textColor} size="small" style={styles.spinner} />
          <Text style={[styles.btnText, { color: textColor }, textStyle]}>
            {loadingText || title}
          </Text>
        </>
      ) : (
        <>
          {icon && iconPosition === 'left' && <View style={styles.iconLeft}>{icon}</View>}
          <Text style={[styles.btnText, { color: textColor }, textStyle]}>
            {title}
          </Text>
          {icon && iconPosition === 'right' && <View style={styles.iconRight}>{icon}</View>}
        </>
      )}
    </View>
  );

  if (isGradientVariant) {
    const colors = getGradientColors();
    return (
      <AnimatedButton
        onPress={onPress}
        disabled={!isInteractive}
        style={[styles.wrapper, style]}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || title}
        accessibilityState={{ disabled: !isInteractive, busy: loading }}
      >
        <LinearGradient
          colors={colors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.baseBtn,
            { height: getHeight() },
            !isInteractive && styles.disabledGradient,
            variant === 'primary' && theme.shadows.float,
            variant === 'danger' && theme.shadows.danger,
          ]}
        >
          {renderContent(theme.colors.textInverted)}
        </LinearGradient>
      </AnimatedButton>
    );
  }

  // Outline / Ghost / Secondary flat buttons
  let bgColor = theme.colors.surfaceElevated;
  let textColor = theme.colors.textPrimary;
  let borderColor = theme.colors.border;

  if (variant === 'outline') {
    bgColor = 'transparent';
    borderColor = theme.colors.borderStrong;
    textColor = theme.colors.textPrimary;
  } else if (variant === 'ghost') {
    bgColor = 'transparent';
    borderColor = 'transparent';
    textColor = theme.colors.textSecondary;
  } else if (variant === 'secondary') {
    bgColor = theme.colors.surfaceElevated;
    borderColor = theme.colors.border;
    textColor = theme.colors.textPrimary;
  }

  return (
    <AnimatedButton
      onPress={onPress}
      disabled={!isInteractive}
      style={[styles.wrapper, style]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: !isInteractive, busy: loading }}
    >
      <View
        style={[
          styles.baseBtn,
          {
            height: getHeight(),
            backgroundColor: bgColor,
            borderColor: borderColor,
            borderWidth: borderColor === 'transparent' ? 0 : 1,
          },
          !isInteractive && styles.disabledFlat,
        ]}
      >
        {renderContent(textColor)}
      </View>
    </AnimatedButton>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  baseBtn: {
    borderRadius: theme.radius.md,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  spinner: {
    marginRight: theme.spacing.sm,
  },
  iconLeft: {
    marginRight: theme.spacing.sm,
  },
  iconRight: {
    marginLeft: theme.spacing.sm,
  },
  disabledGradient: {
    opacity: 0.65,
  },
  disabledFlat: {
    opacity: 0.5,
  },
});
