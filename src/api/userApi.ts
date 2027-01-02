import { apiClient } from './client';
import {
  UserProfileVModel,
  UpdateProfileRequest,
  UserSummaryVModel,
  UserSearchFilterVModel,
  UserSettingsVModel,
  UpdateUserSettingsRequest,
} from '../types/user.types';
import { PaginationModel, ResponseResult } from '../types/common.types';

export const userApi = {
  getProfile: async (userIdOrUserName: string): Promise<UserProfileVModel> => {
    const response = await apiClient.get<UserProfileVModel>(
      `/api/User/GetProfile/${encodeURIComponent(userIdOrUserName)}`
    );
    return response.data;
  },

  updateProfile: async (
    payload: UpdateProfileRequest
  ): Promise<ResponseResult<UserProfileVModel>> => {
    const response = await apiClient.put<ResponseResult<UserProfileVModel>>(
      '/api/User/UpdateProfile',
      payload
    );
    return response.data;
  },

  searchUsers: async (
    params?: UserSearchFilterVModel
  ): Promise<PaginationModel<UserSummaryVModel>> => {
    const response = await apiClient.get<PaginationModel<UserSummaryVModel>>(
      '/api/User/Search',
      { params }
    );
    return response.data;
  },

  getSettings: async (): Promise<ResponseResult<UserSettingsVModel>> => {
    const response = await apiClient.get<ResponseResult<UserSettingsVModel>>('/api/User/Settings');
    return response.data;
  },

  updateSettings: async (
    payload: UpdateUserSettingsRequest
  ): Promise<ResponseResult<UserSettingsVModel>> => {
    const response = await apiClient.put<ResponseResult<UserSettingsVModel>>(
      '/api/User/Settings',
      payload
    );
    return response.data;
  },
};
