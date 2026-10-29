import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { theme } from '../theme';

interface FieldHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightAction?: React.ReactNode;
}

export default function FieldHeader({
  title,
  subtitle,
  onBack,
  rightAction,
}: FieldHeaderProps) {
  return (
    <View style={styles.header}>
      {onBack ? (
        <TouchableOpacity
          onPress={onBack}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <ArrowLeft size={22} color={theme.colors.textPrimary} strokeWidth={2.4} />
        </TouchableOpacity>
      ) : (
        <View style={styles.placeholderBtn} />
      )}

      <View style={styles.titleContainer}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {rightAction ? (
        <View style={styles.rightActionContainer}>{rightAction}</View>
      ) : (
        <View style={styles.placeholderBtn} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  backBtn: {
    width: theme.touchTarget.iconButtonSize, // 48px
    height: theme.touchTarget.iconButtonSize,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: theme.radius.sm,
  },
  placeholderBtn: {
    width: theme.touchTarget.iconButtonSize,
    height: theme.touchTarget.iconButtonSize,
  },
  titleContainer: {
    flex: 1,
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.sm,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    color: theme.colors.textPrimary,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.textTertiary,
    marginTop: 2,
  },
  rightActionContainer: {
    minWidth: theme.touchTarget.iconButtonSize,
    height: theme.touchTarget.iconButtonSize,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
});
