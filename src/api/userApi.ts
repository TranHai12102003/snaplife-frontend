import { apiClient } from './client';
import {
  UserProfileVModel,
  UpdateProfileRequest,
  UserSummaryVModel,
  UserSearchFilterVModel,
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
};
