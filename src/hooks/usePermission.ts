import { useCallback } from 'react';
import { useAuthStore } from '../stores/useAuthStore';
import {
  hasAnyAdminPermission,
  hasFunctionPermission,
  MaskInput,
} from '../utils/permissionEngine';

export function usePermission() {
  const permissions = useAuthStore((state) => state.permissions);
  const roles = useAuthStore((state) => state.user?.Roles ?? []);

  const can = useCallback(
    (functionCode: string, requiredBit: MaskInput): boolean =>
      hasFunctionPermission(permissions, functionCode, requiredBit),
    [permissions]
  );

  const canAccessAdmin = hasAnyAdminPermission(permissions);

  return {
    permissions,
    roles,
    can,
    canAccessAdmin,
  };
}
