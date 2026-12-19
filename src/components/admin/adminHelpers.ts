import { Alert, Platform } from 'react-native';
import { toBigInt } from '../../utils/permissionEngine';

/**
 * Cross-platform confirmation dialog (works on iOS, Android, and React Native Web).
 */
export function confirmDialog(
  title: string,
  message: string,
  confirmLabel: string,
  onConfirm: () => void,
  destructive = true
): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`)) {
      onConfirm();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: 'Hủy', style: 'cancel' },
    {
      text: confirmLabel,
      style: destructive ? 'destructive' : 'default',
      onPress: onConfirm,
    },
  ]);
}

/**
 * Extracts a clean Vietnamese/API error message from Axios or ResponseResult failures.
 */
export function extractApiErrorMessage(err: unknown, fallback = 'Đã xảy ra lỗi, vui lòng thử lại.'): string {
  if (err && typeof err === 'object') {
    const maybeAxios = err as {
      response?: { data?: { Message?: string; message?: string; title?: string } };
      message?: string;
    };
    const apiMsg =
      maybeAxios.response?.data?.Message ||
      maybeAxios.response?.data?.message ||
      maybeAxios.response?.data?.title;
    if (apiMsg && typeof apiMsg === 'string') {
      return apiMsg;
    }
    if (maybeAxios.message && typeof maybeAxios.message === 'string') {
      return maybeAxios.message;
    }
  }
  return fallback;
}

/**
 * Returns the power-of-two exponent n for a single-bit value (e.g. 1 -> 0, 2 -> 1, 256 -> 8).
 */
export function getBitExponent(bitValue: number | bigint): number {
  let v = toBigInt(bitValue);
  if (v <= 0n) return 0;
  let exp = 0;
  while ((v & 1n) === 0n) {
    v >>= 1n;
    exp += 1;
  }
  return exp;
}

/**
 * Computes the next unused single-bit value from an existing list of action bit IDs.
 */
export function getNextAvailableBit(existingIds: number[]): number {
  const used = new Set(existingIds.map((id) => toBigInt(id)));
  let candidate = 1n;
  for (let i = 0; i < 52; i++) {
    if (!used.has(candidate)) {
      return Number(candidate);
    }
    candidate <<= 1n;
  }
  return Number(candidate);
}

const SYSTEM_ROLE_NAMES = new Set(['administrator', 'moderator', 'member']);

export function isSystemRole(roleName?: string | null): boolean {
  if (!roleName) return false;
  return SYSTEM_ROLE_NAMES.has(roleName.trim().toLowerCase());
}
