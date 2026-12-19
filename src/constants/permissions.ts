/**
 * Compile-time Binary Permission constants synced 1:1 with Backend SL.Domain.
 * Create (2) and Delete (8) are separated bit flags.
 */
export const PERMISSION_FUNCTIONS = {
  // System administration tree
  SYSTEM: 'SYSTEM',
  USERS: 'USERS',
  ROLES: 'ROLES',
  FUNCTIONS: 'FUNCTIONS',
  ACTIONS: 'ACTIONS',

  // Application features tree
  APP: 'APP',
  POSTS: 'POSTS',
  EXPENSES: 'EXPENSES',
  FRIENDS: 'FRIENDS',
  FILES: 'FILES',
  SQUADS: 'SQUADS',
  CHAT: 'CHAT',
} as const;

export type PermissionFunctionCode =
  (typeof PERMISSION_FUNCTIONS)[keyof typeof PERMISSION_FUNCTIONS] | string;

export const ACTION_BITS = {
  NONE: 0,
  VIEW: 1,          // 1 << 0
  CREATE: 2,        // 1 << 1
  EDIT: 4,          // 1 << 2
  DELETE: 8,        // 1 << 3
  ACTIVATE: 16,     // 1 << 4
  ASSIGN_REVOKE: 32,// 1 << 5
  APPROVE: 64,      // 1 << 6
  IMPORT_EXPORT: 128,// 1 << 7
  LOCK: 256,        // 1 << 8
} as const;

export const GROUP_ACTION_BITS = {
  NONE: 0,
  VIEW_GROUP: 1,
  POST_SNAP: 2,
  CREATE_BILL: 4,
  MANAGE_ALL_BILLS: 8,
  INVITE_MEMBERS: 16,
  EDIT_GROUP_INFO: 32,
  REMOVE_MEMBERS: 64,
  MANAGE_ADMINS: 128,
  DELETE_GROUP: 256,
  MANAGE_FUND: 512,
} as const;

export const PERMISSION_ERROR_CODES = {
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  TOKEN_REVOKED: 'TOKEN_REVOKED',
  USER_INACTIVE: 'USER_INACTIVE',
  PERMISSION_VERSION_MISMATCH: 'PERMISSION_VERSION_MISMATCH',
  INVALID_PERMISSION_CLAIMS: 'INVALID_PERMISSION_CLAIMS',
  FORBIDDEN_INSUFFICIENT_PERMISSION: 'FORBIDDEN_INSUFFICIENT_PERMISSION',
} as const;
