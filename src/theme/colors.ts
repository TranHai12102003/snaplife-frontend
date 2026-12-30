/**
 * SnapLife Semantic Color Tokens — OLED Dark-First (Source of Truth)
 * Aligned with design-system/snaplife/MASTER.md & tokens.json
 * All normal text colors verified >= 4.5:1 WCAG AA contrast on dark surfaces.
 */
export const colors = {
  // Surfaces & Canvas (OLED-friendly deep dark)
  background: '#0C0C0F',
  surface: '#16161D',
  surfaceLight: '#22222D',
  surfaceHover: '#2B2B38',
  unreadSurface: '#191922',
  border: '#2A2A37',
  borderStrong: '#3E3E52',
  white: '#FFFFFF',

  // Camera Front Ring-Light (warm studio fill + high-contrast dark ink)
  ringLightBg: '#FFF1DB',
  ringLightInk: '#18181B',

  // Brand (Locket-style Warm Snap Gold + Social Rose)
  primary: '#FFC837',
  primaryPressed: '#F0B41C',
  primaryDark: '#FF8008',
  primaryTint: 'rgba(255, 200, 55, 0.16)',
  onPrimary: '#0C0C0F',
  secondary: '#FF5C77',
  secondaryTint: 'rgba(255, 92, 119, 0.16)',

  // Text (WCAG AA compliant on #16161D surface)
  text: '#F8FAFC',
  textSecondary: '#B4B4C7',
  textMuted: '#8E8EA6', // 5.3:1 on #16161D

  // Financial Semantics (Split Bill & Expense)
  receive: '#34D399',
  receiveBg: 'rgba(52, 211, 153, 0.15)',
  owe: '#FB7185',
  oweBg: 'rgba(251, 113, 133, 0.16)',
  pending: '#FBBF24',
  pendingBg: 'rgba(251, 191, 36, 0.16)',

  // System & Feedback
  success: '#34D399',
  successBorder: 'rgba(34, 197, 94, 0.34)',
  error: '#FB7185',
  errorBorder: 'rgba(239, 68, 68, 0.36)',
  warning: '#FBBF24',
  info: '#60A5FA',
  infoBg: 'rgba(96, 165, 250, 0.15)',
  toastSuccessBg: '#102820',
  toastErrorBg: '#2B131A',
  toastInfoBg: '#132033',

  // Overlays & Photo Pills
  overlay: 'rgba(0, 0, 0, 0.72)',
  cardGlass: 'rgba(22, 22, 29, 0.88)',
  photoPill: 'rgba(12, 12, 15, 0.80)',
  photoPillBorder: 'rgba(255, 200, 55, 0.35)',

  // Category Palette (always pair with CategoryIcon + label)
  categories: {
    breakfast: '#FBBF24',
    lunch: '#FB923C',
    dinner: '#F472B6',
    coffee: '#C084FC',
    groceries: '#34D399',
    transport: '#60A5FA',
    shopping: '#94A3B8',
  },
} as const;

export type Colors = typeof colors;
