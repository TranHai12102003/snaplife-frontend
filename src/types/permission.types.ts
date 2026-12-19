export interface ActionVModel {
  Id: number;
  Name: string;
  SortOrder: number;
  IsActive: boolean;
}

export interface ActionCreateRequest {
  Id: number;
  Name: string;
  SortOrder?: number;
  IsActive?: boolean;
}

export interface FunctionVModel {
  Id: string;
  Name: string;
  Url?: string | null;
  ParentId?: string | null;
  SortOrder: number;
  CssClass?: string | null;
  IsActive: boolean;
  SupportedMask: number;
  SupportedActionIds: number[];
}

export interface FunctionCreateRequest {
  Id: string;
  Name: string;
  Url?: string;
  ParentId?: string | null;
  SortOrder?: number;
  CssClass?: string;
  IsActive?: boolean;
  ActionIds?: number[];
}

export interface RoleVModel {
  Id: string;
  Name: string;
  Description?: string | null;
  IsActive: boolean;
  UserCount: number;
}

export interface RoleCreateRequest {
  Name: string;
  Description?: string;
  IsActive?: boolean;
}

export interface PermissionEntryRequest {
  FunctionId: string;
  PermissionMask: number;
}

export interface FunctionPermissionItemVModel {
  FunctionId: string;
  FunctionName: string;
  ParentId?: string | null;
  SortOrder: number;
  SupportedMask: number;
  PermissionMask: number;
  GrantedActionIds: number[];
}

export interface RolePermissionsVModel {
  RoleId: string;
  RoleName: string;
  IsActive: boolean;
  Permissions: FunctionPermissionItemVModel[];
}

export interface AdminUserSummaryVModel {
  Id: string;
  UserName?: string | null;
  Email?: string | null;
  FullName?: string | null;
  AvatarUrl?: string | null;
  IsActive: boolean;
  Roles: string[];
  DirectPermissionCount: number;
  CreatedDate?: string | null;
}

export interface UserFunctionPermissionItemVModel {
  FunctionId: string;
  FunctionName: string;
  ParentId?: string | null;
  SortOrder: number;
  SupportedMask: number;
  RoleMask: number;
  DirectMask: number;
  EffectiveMask: number;
  EffectiveActionIds: number[];
}

export interface UserPermissionsVModel {
  UserId: string;
  UserName?: string | null;
  Email?: string | null;
  FullName?: string | null;
  IsActive: boolean;
  Roles: string[];
  PermissionVersion: string;
  Permissions: UserFunctionPermissionItemVModel[];
}
