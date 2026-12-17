import React from 'react';
import { View, Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { colors, radii, spacing } from '../../theme';

export type BadgeVariant = 'primary' | 'receive' | 'owe' | 'pending' | 'info' | 'neutral';

interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  icon?: React.ReactNode;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

const variantColors: Record<BadgeVariant, { bg: string; text: string; border: string }> = {
  primary: {
    bg: colors.primaryTint,
    text: colors.primary,
    border: colors.photoPillBorder,
  },
  receive: {
    bg: colors.receiveBg,
    text: colors.receive,
    border: 'rgba(52, 211, 153, 0.30)',
  },
  owe: {
    bg: colors.oweBg,
    text: colors.owe,
    border: 'rgba(251, 113, 133, 0.30)',
  },
  pending: {
    bg: colors.pendingBg,
    text: colors.pending,
    border: 'rgba(251, 191, 36, 0.30)',
  },
  info: {
    bg: colors.infoBg,
    text: colors.info,
    border: 'rgba(96, 165, 250, 0.30)',
  },
  neutral: {
    bg: colors.surfaceLight,
    text: colors.textSecondary,
    border: colors.border,
  },
};

export const Badge: React.FC<BadgeProps> = ({
  label,
  variant = 'neutral',
  icon,
  style,
  textStyle,
}) => {
  const palette = variantColors[variant];
  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.bg, borderColor: palette.border },
        style,
      ]}
    >
      {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
      <Text style={[styles.text, { color: palette.text }, textStyle]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  iconWrap: {
    marginRight: 5,
  },
  text: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
