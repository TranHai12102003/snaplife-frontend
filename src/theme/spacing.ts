import { Platform } from 'react-native';

export const spacing = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radii = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;

export const iconSizes = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 32,
} as const;

/**
 * Native minimum touch target size: 44pt iOS, 48dp Android (per ui-ux-pro-max)
 */
export const touchTarget = {
  minSize: Platform.select({ ios: 44, android: 48, default: 44 }) as number,
  hitSlopSm: { top: 8, bottom: 8, left: 8, right: 8 },
  hitSlopMd: { top: 12, bottom: 12, left: 12, right: 12 },
} as const;

export type Spacing = typeof spacing;
export type Radii = typeof radii;
