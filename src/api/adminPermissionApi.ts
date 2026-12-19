import { apiClient } from './client';
import { BaseFilterParams, PaginationModel, ResponseResult } from '../types/common.types';
import {
  ActionCreateRequest,
  ActionVModel,
  AdminUserSummaryVModel,
  FunctionCreateRequest,
  FunctionVModel,
  PermissionEntryRequest,
  RoleCreateRequest,
  RolePermissionsVModel,
  RoleVModel,
  UserPermissionsVModel,
} from '../types/permission.types';

export const adminPermissionApi = {
  // Actions
  getActions: async (activeOnly = false): Promise<ResponseResult<ActionVModel[]>> => {
    const res = await apiClient.get<ResponseResult<ActionVModel[]>>('/api/admin/actions', {
      params: { activeOnly },
    });
    return res.data;
  },

  createAction: async (payload: ActionCreateRequest): Promise<ResponseResult<ActionVModel>> => {
    const res = await apiClient.post<ResponseResult<ActionVModel>>('/api/admin/actions', payload);
    return res.data;
  },

  deleteAction: async (id: number): Promise<ResponseResult> => {
    const res = await apiClient.delete<ResponseResult>(`/api/admin/actions/${id}`);
    return res.data;
  },

  // Functions
  getFunctions: async (activeOnly = false): Promise<ResponseResult<FunctionVModel[]>> => {
    const res = await apiClient.get<ResponseResult<FunctionVModel[]>>('/api/admin/functions', {
      params: { activeOnly },
    });
    return res.data;
  },

  createFunction: async (payload: FunctionCreateRequest): Promise<ResponseResult<FunctionVModel>> => {
    const res = await apiClient.post<ResponseResult<FunctionVModel>>('/api/admin/functions', payload);
    return res.data;
  },

  assignFunctionActions: async (
    functionId: string,
    actionIds: number[]
  ): Promise<ResponseResult<FunctionVModel>> => {
    const res = await apiClient.put<ResponseResult<FunctionVModel>>(
      `/api/admin/functions/${encodeURIComponent(functionId)}/actions`,
      { ActionIds: actionIds }
    );
    return res.data;
  },

  deleteFunction: async (functionId: string): Promise<ResponseResult> => {
    const res = await apiClient.delete<ResponseResult>(
      `/api/admin/functions/${encodeURIComponent(functionId)}`
    );
    return res.data;
  },

  // Roles & Role Permission Matrix
  getRoles: async (): Promise<ResponseResult<RoleVModel[]>> => {
    const res = await apiClient.get<ResponseResult<RoleVModel[]>>('/api/admin/roles');
    return res.data;
  },

  createRole: async (payload: RoleCreateRequest): Promise<ResponseResult<RoleVModel>> => {
    const res = await apiClient.post<ResponseResult<RoleVModel>>('/api/admin/roles', payload);
    return res.data;
  },

  deleteRole: async (roleId: string): Promise<ResponseResult> => {
    const res = await apiClient.delete<ResponseResult>(
      `/api/admin/roles/${encodeURIComponent(roleId)}`
    );
    return res.data;
  },

  getRolePermissions: async (
    roleId: string,
    activeFunctionsOnly = true
  ): Promise<ResponseResult<RolePermissionsVModel>> => {
    const res = await apiClient.get<ResponseResult<RolePermissionsVModel>>(
      `/api/admin/roles/${encodeURIComponent(roleId)}/permissions`,
      { params: { activeFunctionsOnly } }
    );
    return res.data;
  },

  updateRolePermissions: async (
    roleId: string,
    permissions: PermissionEntryRequest[]
  ): Promise<ResponseResult<RolePermissionsVModel>> => {
    const res = await apiClient.put<ResponseResult<RolePermissionsVModel>>(
      `/api/admin/roles/${encodeURIComponent(roleId)}/permissions`,
      { Permissions: permissions }
    );
    return res.data;
  },

  // Admin Users & Direct Permissions
  getUsers: async (
    params?: BaseFilterParams
  ): Promise<ResponseResult<PaginationModel<AdminUserSummaryVModel>>> => {
    const res = await apiClient.get<ResponseResult<PaginationModel<AdminUserSummaryVModel>>>(
      '/api/admin/users',
      { params }
    );
    return res.data;
  },

  getUserPermissions: async (
    userId: string,
    activeFunctionsOnly = true
  ): Promise<ResponseResult<UserPermissionsVModel>> => {
    const res = await apiClient.get<ResponseResult<UserPermissionsVModel>>(
      `/api/admin/users/${encodeURIComponent(userId)}/permissions`,
      { params: { activeFunctionsOnly } }
    );
    return res.data;
  },

  updateUserPermissions: async (
    userId: string,
    permissions: PermissionEntryRequest[]
  ): Promise<ResponseResult<UserPermissionsVModel>> => {
    const res = await apiClient.put<ResponseResult<UserPermissionsVModel>>(
      `/api/admin/users/${encodeURIComponent(userId)}/permissions`,
      { Permissions: permissions }
    );
    return res.data;
  },

  assignUserRoles: async (
    userId: string,
    roleNames: string[]
  ): Promise<ResponseResult<UserPermissionsVModel>> => {
    const res = await apiClient.put<ResponseResult<UserPermissionsVModel>>(
      `/api/admin/users/${encodeURIComponent(userId)}/roles`,
      { RoleNames: roleNames }
    );
    return res.data;
  },

  setUserActive: async (userId: string, isActive: boolean): Promise<ResponseResult> => {
    const res = await apiClient.put<ResponseResult>(
      `/api/admin/users/${encodeURIComponent(userId)}/active`,
      { IsActive: isActive }
    );
    return res.data;
  },
};
