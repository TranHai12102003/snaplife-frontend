import { ACTION_BITS, PERMISSION_FUNCTIONS } from '../constants/permissions';

export type MaskInput = number | bigint | string | null | undefined;
export type EffectivePermissionsMap = Record<string, number>;

/**
 * Binary Permission Engine for React Native (Hermes) & Web.
 * Uses BigInt so bitwise operations safely support all 62 positive bits of C# long
 * (1n << 0n .. 1n << 61n) without JavaScript's 32-bit bitwise truncation.
 */
export function toBigInt(value: MaskInput): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 0n;
    return BigInt(Math.trunc(value));
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      return BigInt(trimmed);
    }
  }
  return 0n;
}

export function isSingleBit(value: MaskInput): boolean {
  const v = toBigInt(value);
  return v > 0n && (v & (v - 1n)) === 0n;
}

/**
 * Evaluates (grantedMask & requiredBit) === requiredBit (fail-closed on <= 0).
 */
export function hasPermission(grantedMask: MaskInput, requiredBit: MaskInput): boolean {
  const g = toBigInt(grantedMask);
  const r = toBigInt(requiredBit);
  if (g <= 0n || r <= 0n) return false;
  return (g & r) === r;
}

export function addBit(currentMask: MaskInput, actionBit: MaskInput): number {
  const c = toBigInt(currentMask);
  const b = toBigInt(actionBit);
  if (b <= 0n) return Number(c);
  return Number(c | b);
}

export function removeBit(currentMask: MaskInput, actionBit: MaskInput): number {
  const c = toBigInt(currentMask);
  const b = toBigInt(actionBit);
  if (b <= 0n) return Number(c);
  return Number(c & ~b);
}

export function toggleBit(currentMask: MaskInput, actionBit: MaskInput): number {
  return hasPermission(currentMask, actionBit)
    ? removeBit(currentMask, actionBit)
    : addBit(currentMask, actionBit);
}

export function combineOr(masks: MaskInput[]): number {
  let acc = 0n;
  for (const m of masks) {
    acc |= toBigInt(m);
  }
  return Number(acc);
}

export function extractBits(mask: MaskInput): number[] {
  let remaining = toBigInt(mask);
  if (remaining <= 0n) return [];
  const bits: number[] = [];
  while (remaining > 0n) {
    const lowest = remaining & -remaining;
    bits.push(Number(lowest));
    remaining ^= lowest;
  }
  return bits;
}

export function toBinaryString(mask: MaskInput, bitWidth = 9): string {
  const value = toBigInt(mask);
  const raw = value > 0n ? value.toString(2) : '0';
  const width = Math.max(bitWidth, raw.length);
  return raw.padStart(width, '0');
}

export function normalizePermissionsMap(
  raw?: Record<string, number> | null
): EffectivePermissionsMap {
  const normalized: EffectivePermissionsMap = {};
  if (!raw) return normalized;
  for (const [key, val] of Object.entries(raw)) {
    if (key && typeof val === 'number' && val > 0) {
      normalized[key.trim().toUpperCase()] = val;
    }
  }
  return normalized;
}

export function hasFunctionPermission(
  permissions: EffectivePermissionsMap | null | undefined,
  functionCode: string,
  requiredBit: MaskInput
): boolean {
  if (!permissions || !functionCode) return false;
  const mask = permissions[functionCode.trim().toUpperCase()];
  return hasPermission(mask, requiredBit);
}

export function hasAnyAdminPermission(
  permissions: EffectivePermissionsMap | null | undefined
): boolean {
  if (!permissions) return false;
  const adminFunctions = [
    PERMISSION_FUNCTIONS.SYSTEM,
    PERMISSION_FUNCTIONS.USERS,
    PERMISSION_FUNCTIONS.ROLES,
    PERMISSION_FUNCTIONS.FUNCTIONS,
    PERMISSION_FUNCTIONS.ACTIONS,
  ];
  return adminFunctions.some((fn) => hasFunctionPermission(permissions, fn, ACTION_BITS.VIEW));
}
