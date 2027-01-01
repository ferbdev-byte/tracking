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
import Button from './ui/Button';
import { theme, UI_KIEU } from '../theme';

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
  /** Kiểu D only: the sheet's one main action (ui/Button's pearl). The older looks ignore it. */
  pearl?: boolean;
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
  pearl,
}: FieldButtonProps) {
  // Kiểu D · Vòng Ngọc (B270-3): the system button draws it, so this older button cannot drift from the rest of the app
  if (UI_KIEU === 'd') {
    return <Button title={loading && loadingText ? loadingText : title} onPress={onPress} disabled={disabled} loading={loading} pearl={pearl}
      variant={variant === 'success' || variant === 'warning' ? 'primary' : variant} size={size === 'xl' ? 'lg' : 'md'}
      icon={icon} iconPosition={iconPosition} style={[styles.wrapper, style]} textStyle={textStyle} accessibilityLabel={accessibilityLabel || title} />;
  }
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
        return [theme.colors.primary, theme.colors.primary]; // Calm: flat navy, no gradient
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
          ]}
        >
          {renderContent(theme.colors.textInverted)}
        </LinearGradient>
      </AnimatedButton>
    );
  }

  // Outline / Ghost / Secondary flat buttons
  let bgColor = theme.colors.surface;
  let textColor = theme.colors.textPrimary;
  let borderColor = theme.colors.borderControl;

  if (variant === 'outline') {
    bgColor = theme.colors.surface;
    borderColor = theme.colors.navy;
    textColor = theme.colors.navy;
  } else if (variant === 'ghost') {
    bgColor = 'transparent';
    borderColor = 'transparent';
    textColor = theme.colors.navy;
  } else if (variant === 'secondary') {
    bgColor = theme.colors.surface;
    borderColor = theme.colors.borderControl;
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
    borderRadius: theme.radius.control,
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
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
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
    opacity: 0.5,
  },
  disabledFlat: {
    opacity: 0.5,
  },
});
