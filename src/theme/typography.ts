import { TextStyle } from 'react-native';
import { colors } from './colors';
import { fonts } from './fonts';

export const tabularNums: TextStyle = {
  fontVariant: ['tabular-nums'],
};

export const typography: Record<string, TextStyle> = {
  displayAmount: {
    fontFamily: fonts.extraBold,
    fontSize: 34,
    lineHeight: 40,
    color: colors.primary,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  h1: {
    fontFamily: fonts.extraBold,
    fontSize: 28,
    lineHeight: 34,
    color: colors.text,
    letterSpacing: -0.4,
  },
  h2: {
    fontFamily: fonts.extraBold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.text,
    letterSpacing: -0.2,
  },
  h3: {
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 24,
    color: colors.text,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  bodyMedium: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  bodyBold: {
    fontFamily: fonts.bold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  bodyMuted: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  caption: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 16,
    color: colors.textSecondary,
  },
  captionBold: {
    fontFamily: fonts.bold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.primary,
  },
  micro: {
    fontFamily: fonts.bold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.2,
    color: colors.textSecondary,
  },
};
