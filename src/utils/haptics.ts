/**
 * Tactile feedback helper (disabled app-wide per user preference).
 * Kept as no-op methods to preserve call sites cleanly without vibration.
 */
export const haptics = {
  selection: () => {},
  light: () => {},
  medium: () => {},
  success: () => {},
};
