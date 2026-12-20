import { create } from 'zustand';
import { chatApi } from '../api/chatApi';
import { ConversationSummaryVModel } from '../types/chat.types';

interface ChatState {
  conversations: ConversationSummaryVModel[];
  totalUnreadCount: number;
  isLoadingConversations: boolean;
  activeConversationId: number | null;

  fetchConversations: (searchString?: string) => Promise<void>;
  setActiveConversationId: (conversationId: number | null) => void;
  markConversationReadLocally: (conversationId: number) => void;
  updateOtherReadState: (conversationId: number, lastReadMessageId: number) => void;
  reset: () => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  conversations: [],
  totalUnreadCount: 0,
  isLoadingConversations: false,
  activeConversationId: null,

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
    set({ activeConversationId: conversationId });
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

  reset: () => {
    set({
      conversations: [],
      totalUnreadCount: 0,
      isLoadingConversations: false,
      activeConversationId: null,
    });
  },
}));
