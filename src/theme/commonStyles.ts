import { StyleSheet } from 'react-native';
import { colors } from './colors';
import { fonts } from './fonts';
import { radii, spacing } from './spacing';

export const commonStyles = StyleSheet.create({
  // Screen & Containers
  screenContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    padding: spacing.base,
    paddingBottom: spacing.xxxl,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  authScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },

  // Headers
  screenHeader: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  screenHeaderTitle: {
    fontFamily: fonts.extraBold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.text,
    letterSpacing: -0.2,
  },

  // Cards & Surfaces
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardLight: {
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.border,
  },

  // Flex Utilities
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex1: {
    flex: 1,
  },

  // Feedback & Banners
  errorBanner: {
    backgroundColor: colors.oweBg,
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.base,
  },
  errorBannerText: {
    fontFamily: fonts.regular,
    color: colors.error,
    fontSize: 13,
    lineHeight: 18,
  },

  // Badges & Pills
  pillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  pillBadgeText: {
    fontFamily: fonts.bold,
    color: colors.primary,
    fontSize: 12,
  },

  // Dividers
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
});
