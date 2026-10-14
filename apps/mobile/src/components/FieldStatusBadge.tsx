import React from 'react';
import { View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { theme } from '../theme';

interface FieldStatusBadgeProps {
  label: string;
  status?: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  variant?: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  pulse?: boolean;
}

export default function FieldStatusBadge({
  label,
  status,
  variant,
  icon,
  style,
}: FieldStatusBadgeProps) {
  const effectiveStatus = status || variant || 'neutral';
  const getColors = () => {
    switch (effectiveStatus) {
      case 'success':
        return {
          bg: theme.colors.successLight,
          border: 'rgba(22, 163, 74, 0.25)',
          text: theme.colors.success,
        };
      case 'warning':
        return {
          bg: theme.colors.warningLight,
          border: 'rgba(217, 119, 6, 0.25)',
          text: theme.colors.warning,
        };
      case 'danger':
        return {
          bg: theme.colors.dangerLight,
          border: 'rgba(220, 38, 38, 0.25)',
          text: theme.colors.danger,
        };
      case 'info':
        return {
          bg: theme.colors.infoLight,
          border: 'rgba(37, 99, 235, 0.25)',
          text: theme.colors.info,
        };
      default:
        return {
          bg: theme.colors.surfaceElevated,
          border: theme.colors.borderStrong,
          text: theme.colors.textSecondary,
        };
    }
  };

  const { bg, border, text } = getColors();

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: bg, borderColor: border },
        style,
      ]}
    >
      {icon && <View style={styles.iconBox}>{icon}</View>}
      <Text style={[styles.label, { color: text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.radius.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  iconBox: {
    marginRight: 5,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
