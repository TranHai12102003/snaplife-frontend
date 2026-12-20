import { apiClient } from './client';
import { BaseFilterParams, ResponseResult } from '../types/common.types';
import {
  ChatMessageVModel,
  ConversationListResponseVModel,
  ConversationSummaryVModel,
  MessageListResponseVModel,
  ReplyPostRequest,
  ReplyPostResponseVModel,
  SendMessageRequest,
} from '../types/chat.types';

export const chatApi = {
  getConversations: async (
    params?: BaseFilterParams
  ): Promise<ResponseResult<ConversationListResponseVModel>> => {
    const res = await apiClient.get<ResponseResult<ConversationListResponseVModel>>(
      '/api/Chat/Conversations',
      { params }
    );
    return res.data;
  },

  getOrCreateDirectConversation: async (
    targetUserId: string
  ): Promise<ResponseResult<ConversationSummaryVModel>> => {
    const res = await apiClient.post<ResponseResult<ConversationSummaryVModel>>(
      `/api/Chat/Direct/${encodeURIComponent(targetUserId)}`
    );
    return res.data;
  },

  replyToPost: async (
    payload: ReplyPostRequest
  ): Promise<ResponseResult<ReplyPostResponseVModel>> => {
    const res = await apiClient.post<ResponseResult<ReplyPostResponseVModel>>(
      '/api/Chat/ReplyPost',
      payload
    );
    return res.data;
  },

  getMessages: async (
    conversationId: number,
    beforeMessageId?: number,
    pageSize: number = 30
  ): Promise<ResponseResult<MessageListResponseVModel>> => {
    const res = await apiClient.get<ResponseResult<MessageListResponseVModel>>(
      `/api/Chat/Conversations/${conversationId}/Messages`,
      {
        params: {
          BeforeMessageId: beforeMessageId,
          PageSize: pageSize,
        },
      }
    );
    return res.data;
  },

  sendMessage: async (
    conversationId: number,
    payload: SendMessageRequest
  ): Promise<ResponseResult<ChatMessageVModel>> => {
    const res = await apiClient.post<ResponseResult<ChatMessageVModel>>(
      `/api/Chat/Conversations/${conversationId}/Messages`,
      payload
    );
    return res.data;
  },

  markAsRead: async (
    conversationId: number
  ): Promise<ResponseResult<{ ConversationId: number; LastReadMessageId?: number | null }>> => {
    const res = await apiClient.put<
      ResponseResult<{ ConversationId: number; LastReadMessageId?: number | null }>
    >(`/api/Chat/Conversations/${conversationId}/Read`);
    return res.data;
  },

  recallMessage: async (
    messageId: number
  ): Promise<ResponseResult<{ MessageId: number }>> => {
    const res = await apiClient.delete<ResponseResult<{ MessageId: number }>>(
      `/api/Chat/Messages/${messageId}`
    );
    return res.data;
  },
};
