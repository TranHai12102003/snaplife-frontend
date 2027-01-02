import { apiClient } from './client';
import {
  FriendRequestItemVModel,
  RelationshipActionResponse,
  UserSummaryVModel,
} from '../types/user.types';
import { BaseFilterParams, PaginationModel } from '../types/common.types';

export const relationshipApi = {
  getFriends: async (
    userId: string,
    params?: BaseFilterParams
  ): Promise<PaginationModel<UserSummaryVModel>> => {
    const response = await apiClient.get<PaginationModel<UserSummaryVModel>>(
      `/api/Relationship/Friends/${encodeURIComponent(userId)}`,
      { params }
    );
    return response.data;
  },

  getPendingFriendRequests: async (): Promise<FriendRequestItemVModel[]> => {
    const response = await apiClient.get<FriendRequestItemVModel[]>(
      '/api/Relationship/PendingFriendRequests'
    );
    return response.data || [];
  },

  sendFriendRequest: async (targetUserId: string): Promise<RelationshipActionResponse> => {
    const response = await apiClient.post<RelationshipActionResponse>(
      `/api/Relationship/SendFriendRequest/${encodeURIComponent(targetUserId)}`
    );
    return response.data;
  },

  acceptFriendRequest: async (requestId: number): Promise<RelationshipActionResponse> => {
    const response = await apiClient.put<RelationshipActionResponse>(
      `/api/Relationship/AcceptFriendRequest/${requestId}`
    );
    return response.data;
  },

  declineFriendRequest: async (requestId: number): Promise<RelationshipActionResponse> => {
    const response = await apiClient.delete<RelationshipActionResponse>(
      `/api/Relationship/DeclineFriendRequest/${requestId}`
    );
    return response.data;
  },

  unfriend: async (targetUserId: string): Promise<RelationshipActionResponse> => {
    const response = await apiClient.delete<RelationshipActionResponse>(
      `/api/Relationship/Unfriend/${encodeURIComponent(targetUserId)}`
    );
    return response.data;
  },

  toggleBlock: async (targetUserId: string): Promise<RelationshipActionResponse> => {
    const response = await apiClient.post<RelationshipActionResponse>(
      `/api/Relationship/Block/${encodeURIComponent(targetUserId)}`
    );
    return response.data;
  },

  getBlockedUsers: async (
    params?: BaseFilterParams
  ): Promise<PaginationModel<UserSummaryVModel>> => {
    const response = await apiClient.get<PaginationModel<UserSummaryVModel>>(
      '/api/Relationship/BlockedUsers',
      { params }
    );
    return response.data;
  },
};
