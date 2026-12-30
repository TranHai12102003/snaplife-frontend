import { chatApi } from '../api/chatApi';
import {
  CANONICAL_EMOJIS,
  areSameEmoji,
  reactionTypeToEmoji,
  resolvePostUserEmoji,
} from '../constants/reactions';
import { PostReactionUpdatedEvent } from '../services/chatSocket';
import { useChatStore } from '../stores/useChatStore';
import {
  PostDetailVModel,
  ReactionActionResponse,
  ReactionType,
} from '../types/post.types';
import { UserSummaryVModel } from '../types/user.types';
import { haptics } from '../utils/haptics';
import { snapAlert } from '../utils/snapAlert';
import { snapToast } from '../utils/snapToast';

/**
 * Applies a SignalR PostReactionUpdated event to a PostDetailVModel while enforcing
 * strict Locket privacy (only the post owner sees aggregate counts & top emojis).
 */
export function applyReactionRealtimeEvent(
  post: PostDetailVModel,
  payload: PostReactionUpdatedEvent,
  currentUserId?: string
): PostDetailVModel {
  if (post.Id !== payload.PostId) return post;

  const isSelfActor = Boolean(currentUserId && payload.ActorId === currentUserId);
  if (post.IsOwner) {
    return {
      ...post,
      LikeCount: payload.TotalReactions,
      TopReactions: Array.isArray(payload.TopReactions)
        ? payload.TopReactions
        : post.TopReactions,
      TopReactionEmojis: Array.isArray(payload.TopReactionEmojis)
        ? payload.TopReactionEmojis
        : post.TopReactionEmojis,
    };
  }

  return {
    ...post,
    LikeCount: 0,
    TopReactions: [],
    TopReactionEmojis: [],
    UserReaction: isSelfActor
      ? payload.IsReacted
        ? payload.CurrentReaction ?? null
        : null
      : post.UserReaction,
    UserReactionEmoji: isSelfActor
      ? payload.IsReacted
        ? payload.CurrentReactionEmoji ??
          reactionTypeToEmoji(payload.CurrentReaction) ??
          null
        : null
      : post.UserReactionEmoji,
  };
}

/**
 * Computes an optimistic toggle-reaction state update for a non-owner viewer.
 */
export function applyOptimisticReaction(
  post: PostDetailVModel,
  reactionType: ReactionType,
  emoji?: string
): { nextPost: PostDetailVModel; targetEmoji: string } {
  const targetEmoji =
    emoji?.trim() || reactionTypeToEmoji(reactionType) || CANONICAL_EMOJIS.heart;
  const prevEmoji = resolvePostUserEmoji(post.UserReactionEmoji, post.UserReaction);
  const isUnreacting = areSameEmoji(prevEmoji, targetEmoji);

  return {
    targetEmoji,
    nextPost: {
      ...post,
      UserReaction: isUnreacting ? null : reactionType,
      UserReactionEmoji: isUnreacting ? null : targetEmoji,
      LikeCount: 0,
      TopReactions: [],
      TopReactionEmojis: [],
    },
  };
}

/**
 * Reconciles a post with the server's ReactionActionResponse for a non-owner viewer.
 */
export function applyReactionResponse(
  post: PostDetailVModel,
  res: ReactionActionResponse,
  fallbackType: ReactionType,
  targetEmoji: string
): PostDetailVModel {
  return {
    ...post,
    UserReaction: res.IsReacted ? res.CurrentReaction ?? fallbackType : null,
    UserReactionEmoji: res.IsReacted ? res.CurrentReactionEmoji ?? targetEmoji : null,
    LikeCount: 0,
    TopReactions: [],
    TopReactionEmojis: [],
  };
}

/**
 * Sends a quick reply message linked to a Snap post and surfaces a unified toast
 * with a "Xem chat" deep-link CTA.
 */
export async function sendQuickReplyToPost(
  post: PostDetailVModel,
  text: string,
  onNavigateToChat: (conversationId: number, otherUser: UserSummaryVModel | null) => void
): Promise<boolean> {
  const targetName = post.Author?.FullName || post.Author?.UserName || 'bạn bè';
  try {
    const res = await chatApi.replyToPost({
      PostId: post.Id,
      Content: text,
    });
    if (res.IsSuccess && res.Data) {
      const conversationId = res.Data.ConversationId;
      haptics.success();
      useChatStore.getState().fetchConversations();
      snapToast.success(`Đã gửi tới ${targetName}`, {
        label: 'Xem chat',
        onPress: () => onNavigateToChat(conversationId, post.Author ?? null),
      });
      return true;
    }
    snapToast.error(res.Message || 'Không thể gửi tin nhắn phản hồi.');
    return false;
  } catch (error) {
    console.warn('Quick reply failed:', error);
    snapToast.error('Không thể gửi tin nhắn lúc này.');
    return false;
  }
}

/**
 * Standardized Snap post deletion confirmation dialog shared across Feed & PostDetail.
 */
export function confirmDeletePost(onConfirm: () => Promise<void> | void): void {
  snapAlert.confirm({
    title: 'Xóa bài Snap',
    message: 'Ảnh và khoản chi tiêu gắn kèm sẽ bị xóa khỏi hệ thống. Bạn chắc chắn chứ?',
    confirmText: 'Xóa',
    cancelText: 'Hủy',
    destructive: true,
    onConfirm,
  });
}
