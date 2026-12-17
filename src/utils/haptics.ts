import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/**
 * Cross-platform tactile feedback helper.
 * Gracefully no-ops on web or unsupported devices without throwing sync or async errors.
 */
export const haptics = {
  selection: () => {
    if (Platform.OS === 'web') return;
    try {
      Haptics.selectionAsync()?.catch(() => {});
    } catch {
      // Ignore unsupported native environments
    }
  },

  light: () => {
    if (Platform.OS === 'web') return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)?.catch(() => {});
    } catch {
      // Ignore unsupported native environments
    }
  },

  medium: () => {
    if (Platform.OS === 'web') return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)?.catch(() => {});
    } catch {
      // Ignore unsupported native environments
    }
  },

  success: () => {
    if (Platform.OS === 'web') return;
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)?.catch(() => {});
    } catch {
      // Ignore unsupported native environments
    }
  },
};
