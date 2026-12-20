import { create } from 'zustand';
import { chatApi } from '../api/chatApi';
import {
  ChatMessageVModel,
  ConversationSummaryVModel,
  MessageType,
} from '../types/chat.types';
import { UserSummaryVModel } from '../types/user.types';
import { haptics } from '../utils/haptics';

export interface InAppChatBanner {
  id: number;
  conversationId: number;
  senderName: string;
  senderAvatarUrl?: string | null;
  previewText: string;
  snapThumbnailUrl?: string | null;
  otherUser?: UserSummaryVModel | null;
}

function buildMessagePreview(message: ChatMessageVModel): string {
  const trimmed = message.Content?.trim();
  if (message.MessageType === MessageType.SnapReply) {
    return trimmed ? `Đã trả lời Snap: ${trimmed}` : 'Đã trả lời một khoảnh khắc';
  }
  if (message.MessageType === MessageType.Image) {
    return trimmed || 'Đã gửi một hình ảnh';
  }
  return trimmed || 'Tin nhắn mới';
}

interface ChatState {
  conversations: ConversationSummaryVModel[];
  totalUnreadCount: number;
  isLoadingConversations: boolean;
  activeConversationId: number | null;
  bannerNotification: InAppChatBanner | null;

  fetchConversations: (searchString?: string) => Promise<void>;
  setActiveConversationId: (conversationId: number | null) => void;
  markConversationReadLocally: (conversationId: number) => void;
  updateOtherReadState: (conversationId: number, lastReadMessageId: number) => void;
  handleIncomingMessage: (conversationId: number, message: ChatMessageVModel) => void;
  handleMessageRecalled: (conversationId: number, messageId: number) => void;
  dismissBanner: () => void;
  reset: () => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  conversations: [],
  totalUnreadCount: 0,
  isLoadingConversations: false,
  activeConversationId: null,
  bannerNotification: null,

  fetchConversations: async (searchString?: string) => {
    set({ isLoadingConversations: true });
    try {
      const res = await chatApi.getConversations({
        PageNumber: 1,
        PageSize: 30,
        SearchString: searchString?.trim() || undefined,
      });

      if (res.IsSuccess && res.Data) {
        set({
          conversations: res.Data.Records || [],
          totalUnreadCount: res.Data.TotalUnreadCount ?? 0,
        });
      }
    } catch (error) {
      console.warn('Failed to fetch conversations:', error);
    } finally {
      set({ isLoadingConversations: false });
    }
  },

  setActiveConversationId: (conversationId) => {
    set((state) => ({
      activeConversationId: conversationId,
      bannerNotification:
        conversationId && state.bannerNotification?.conversationId === conversationId
          ? null
          : state.bannerNotification,
    }));
  },

  markConversationReadLocally: (conversationId) => {
    const current = get().conversations;
    let deducted = 0;
    const updated = current.map((conv) => {
      if (conv.Id === conversationId && conv.UnreadCount > 0) {
        deducted = conv.UnreadCount;
        return { ...conv, UnreadCount: 0 };
      }
      return conv;
    });

    if (deducted > 0) {
      set({
        conversations: updated,
        totalUnreadCount: Math.max(0, get().totalUnreadCount - deducted),
      });
    }
  },

  updateOtherReadState: (conversationId, lastReadMessageId) => {
    set((state) => ({
      conversations: state.conversations.map((conv) =>
        conv.Id === conversationId
          ? {
              ...conv,
              OtherLastReadMessageId: Math.max(
                conv.OtherLastReadMessageId ?? 0,
                lastReadMessageId
              ),
            }
          : conv
      ),
    }));
  },

  handleIncomingMessage: (conversationId, message) => {
    const state = get();
    const isViewingThisRoom = state.activeConversationId === conversationId;
    const shouldIncrementUnread = !message.IsMine && !isViewingThisRoom;
    const preview = buildMessagePreview(message);

    const existing = state.conversations.find((c) => c.Id === conversationId);
    let nextConversations: ConversationSummaryVModel[];

    if (existing) {
      // Avoid double-counting if the same message arrives twice
      const alreadyApplied = existing.LastMessageId === message.Id;
      const updatedConv: ConversationSummaryVModel = {
        ...existing,
        LastMessageId: message.Id,
        LastMessagePreview: preview,
        LastMessageAt: message.CreatedDate,
        LastSenderId: message.SenderId,
        IsLastMessageMine: message.IsMine,
        UnreadCount:
          shouldIncrementUnread && !alreadyApplied
            ? existing.UnreadCount + 1
            : isViewingThisRoom
              ? 0
              : existing.UnreadCount,
      };
      nextConversations = [
        updatedConv,
        ...state.conversations.filter((c) => c.Id !== conversationId),
      ];
    } else {
      nextConversations = state.conversations;
      // Fetch full conversation metadata in background for brand new rooms
      get().fetchConversations();
    }

    const alreadyApplied = existing?.LastMessageId === message.Id;
    const nextTotalUnread =
      shouldIncrementUnread && !alreadyApplied
        ? state.totalUnreadCount + 1
        : state.totalUnreadCount;

    let nextBanner = state.bannerNotification;
    if (shouldIncrementUnread && !alreadyApplied) {
      haptics.light();
      const otherUser: UserSummaryVModel | null = existing?.OtherUser ?? {
        Id: message.SenderId,
        FullName: message.SenderName ?? undefined,
        AvatarUrl: message.SenderAvatarUrl ?? undefined,
        IsVerified: false,
        IsFollowing: false,
        IsFriend: true,
        HasSentFriendRequest: false,
      };

      nextBanner = {
        id: message.Id,
        conversationId,
        senderName: message.SenderName || otherUser?.FullName || 'Bạn bè',
        senderAvatarUrl: message.SenderAvatarUrl ?? otherUser?.AvatarUrl,
        previewText: preview,
        snapThumbnailUrl:
          message.RepliedPost && !message.RepliedPost.IsUnavailable
            ? message.RepliedPost.ThumbnailUrl
            : message.MediaUrl,
        otherUser,
      };
    }

    set({
      conversations: nextConversations,
      totalUnreadCount: nextTotalUnread,
      bannerNotification: nextBanner,
    });
  },

  handleMessageRecalled: (conversationId, messageId) => {
    set((state) => ({
      conversations: state.conversations.map((conv) =>
        conv.Id === conversationId && conv.LastMessageId === messageId
          ? { ...conv, LastMessagePreview: 'Tin nhắn đã được thu hồi' }
          : conv
      ),
    }));
  },

  dismissBanner: () => {
    set({ bannerNotification: null });
  },

  reset: () => {
    set({
      conversations: [],
      totalUnreadCount: 0,
      isLoadingConversations: false,
      activeConversationId: null,
      bannerNotification: null,
    });
  },
}));
