import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Pressable,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChevronLeft, Pin, Edit3, Trash2, AlertCircle, CheckCircle2 } from 'lucide-react-native';
import { colors, commonStyles, radii, spacing, tabularNums, touchTarget, typography } from '../../theme';
import { postApi } from '../../api/postApi';
import { chatApi } from '../../api/chatApi';
import { PostDetailVModel, ReactionType } from '../../types/post.types';
import { useChatStore } from '../../stores/useChatStore';
import { useAuthStore } from '../../stores/useAuthStore';
import { subscribeChatRealtimeEvents } from '../../services/chatSocket';
import { PostCard } from '../../components/feed/PostCard';
import { QuickReplyModal } from '../../components/feed/QuickReplyModal';
import { ReactionListModal } from '../../components/feed/ReactionListModal';
import { EditPostModal } from '../../components/feed/EditPostModal';
import { PhotoViewerModal } from '../../components/feed/PhotoViewerModal';
import { CategoryIcon } from '../../components/common/CategoryIcon';
import {
  reactionTypeToEmoji,
  resolvePostUserEmoji,
} from '../../constants/reactions';
import { formatCurrency } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';
import { snapAlert } from '../../utils/snapAlert';
import { MainStackParamList } from '../../navigation/MainNavigator';

type PostDetailScreenProps = NativeStackScreenProps<MainStackParamList, 'PostDetail'>;

const confirmDelete = (onConfirm: () => void) => {
  snapAlert.confirm({
    title: 'Xóa bài Snap',
    message: 'Ảnh và khoản chi tiêu gắn kèm sẽ bị xóa khỏi hệ thống. Bạn chắc chắn chứ?',
    confirmText: 'Xóa',
    cancelText: 'Hủy',
    destructive: true,
    onConfirm,
  });
};

export const PostDetailScreen: React.FC<PostDetailScreenProps> = ({ navigation, route }) => {
  const { postId } = route.params;
  const currentUserId = useAuthStore((s) => s.user?.Id);

  const [post, setPost] = useState<PostDetailVModel | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showReactionList, setShowReactionList] = useState(false);
  const [showOwnerSheet, setShowOwnerSheet] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPhotoViewer, setShowPhotoViewer] = useState(false);
  const [showQuickReply, setShowQuickReply] = useState(false);
  const [replyToast, setReplyToast] = useState<{
    message: string;
    conversationId?: number;
  } | null>(null);
  const fetchConversations = useChatStore((s) => s.fetchConversations);

  const loadPost = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await postApi.getById(postId);
      setPost(data);
    } catch (error) {
      console.warn('Failed to fetch post detail:', error);
      setErrorMsg('Không tìm thấy bài Snap hoặc bạn không có quyền xem.');
    } finally {
      setIsLoading(false);
    }
  }, [postId]);

  useFocusEffect(
    useCallback(() => {
      loadPost();
    }, [loadPost])
  );

  // Live reaction updates via SignalR while viewing PostDetailScreen (Strict Locket privacy)
  useEffect(() => {
    const unsubscribe = subscribeChatRealtimeEvents({
      onPostReactionUpdated: (payload) => {
        if (payload.PostId !== postId) return;
        setPost((curr) => {
          if (!curr) return null;
          const isSelfActor = Boolean(currentUserId && payload.ActorId === currentUserId);
          if (curr.IsOwner) {
            return {
              ...curr,
              LikeCount: payload.TotalReactions,
              TopReactions: Array.isArray(payload.TopReactions)
                ? payload.TopReactions
                : curr.TopReactions,
              TopReactionEmojis: Array.isArray(payload.TopReactionEmojis)
                ? payload.TopReactionEmojis
                : curr.TopReactionEmojis,
            };
          }
          return {
            ...curr,
            LikeCount: 0,
            TopReactions: [],
            TopReactionEmojis: [],
            UserReaction: isSelfActor
              ? payload.IsReacted
                ? payload.CurrentReaction ?? null
                : null
              : curr.UserReaction,
            UserReactionEmoji: isSelfActor
              ? payload.IsReacted
                ? payload.CurrentReactionEmoji ??
                  reactionTypeToEmoji(payload.CurrentReaction) ??
                  null
                : null
              : curr.UserReactionEmoji,
          };
        });
      },
    });
    return unsubscribe;
  }, [postId, currentUserId]);

  const handleReact = async (id: number, reactionType: ReactionType, emoji?: string) => {
    if (!post || post.IsOwner) return;
    const snapshot = post;
    const targetEmoji = emoji?.trim() || reactionTypeToEmoji(reactionType) || '❤️';
    const prevEmoji = resolvePostUserEmoji(post.UserReactionEmoji, post.UserReaction);
    const isUnreacting = prevEmoji === targetEmoji;

    setPost({
      ...post,
      UserReaction: isUnreacting ? null : reactionType,
      UserReactionEmoji: isUnreacting ? null : targetEmoji,
      LikeCount: 0,
      TopReactions: [],
      TopReactionEmojis: [],
    });

    try {
      const res = await postApi.reactToPost(id, reactionType, targetEmoji);
      if (res.IsSuccess) {
        setPost((curr) =>
          curr
            ? {
                ...curr,
                UserReaction: res.IsReacted ? res.CurrentReaction ?? reactionType : null,
                UserReactionEmoji: res.IsReacted
                  ? res.CurrentReactionEmoji ?? targetEmoji
                  : null,
                LikeCount: 0,
                TopReactions: [],
                TopReactionEmojis: [],
              }
            : null
        );
      } else {
        setPost(snapshot);
      }
    } catch {
      setPost(snapshot);
    }
  };

  const handleTogglePin = async () => {
    if (!post) return;
    setShowOwnerSheet(false);
    try {
      const res = await postApi.togglePin(post.Id);
      if (res.IsSuccess) {
        haptics.success();
        setPost((curr) => (curr ? { ...curr, IsPinned: !curr.IsPinned } : null));
      }
    } catch (error) {
      console.warn('Toggle pin failed:', error);
    }
  };

  const handleQuickReply = async (targetPost: PostDetailVModel, text: string): Promise<boolean> => {
    const targetName = targetPost.Author?.FullName || targetPost.Author?.UserName || 'bạn bè';
    try {
      const res = await chatApi.replyToPost({
        PostId: targetPost.Id,
        Content: text,
      });
      if (res.IsSuccess && res.Data) {
        haptics.success();
        fetchConversations();
        setReplyToast({
          message: `Đã gửi tới ${targetName}`,
          conversationId: res.Data.ConversationId,
        });
        setTimeout(() => setReplyToast(null), 3800);
        return true;
      }
      snapAlert.error('Không thể gửi', res.Message || 'Vui lòng thử lại.');
      return false;
    } catch (error) {
      console.warn('Reply post failed:', error);
      snapAlert.error('Lỗi', 'Không thể gửi tin nhắn lúc này.');
      return false;
    }
  };

  const handleDelete = () => {
    if (!post) return;
    setShowOwnerSheet(false);
    confirmDelete(async () => {
      try {
        const res = await postApi.deletePost(post.Id);
        if (res.IsSuccess) {
          haptics.success();
          navigation.goBack();
        }
      } catch (error) {
        console.warn('Delete post failed:', error);
      }
    });
  };

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      <View style={commonStyles.screenHeader}>
        <View style={commonStyles.row}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            hitSlop={touchTarget.hitSlopSm}
          >
            <ChevronLeft color={colors.text} size={24} />
          </TouchableOpacity>
          <Text style={typography.h3}>Chi tiết Snap</Text>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : errorMsg || !post ? (
        <View style={styles.centerBox}>
          <AlertCircle color={colors.error} size={36} />
          <Text style={styles.errorText}>{errorMsg || 'Không tìm thấy bài Snap.'}</Text>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={commonStyles.flex1}
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
        >
          <ScrollView
            contentContainerStyle={styles.detailScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <PostCard
              post={post}
              variant="locket"
              onReact={handleReact}
              onReactionPress={post.IsOwner ? () => setShowReactionList(true) : undefined}
              onQuickReply={handleQuickReply}
              onOpenQuickReply={() => setShowQuickReply(true)}
              onOwnerMenuPress={() => setShowOwnerSheet(true)}
              onPhotoPress={() => setShowPhotoViewer(true)}
            />

            {/* Compact 1-Row Personal Expense Card (Owner-Only) */}
            {post.IsOwner && post.IsExpense ? (
              <View style={styles.personalExpenseWrap}>
                <View style={styles.personalExpenseCard}>
                  <View style={styles.personalExpenseIconBox}>
                    <CategoryIcon name={post.ExpenseCategoryName || post.FoodName} size={20} />
                  </View>

                  <View style={styles.personalExpenseMeta}>
                    <Text style={styles.personalExpenseFood} numberOfLines={1}>
                      {post.FoodName || post.ExpenseCategoryName || 'Chi tiêu'}
                    </Text>
                    <Text style={styles.personalExpenseCategory} numberOfLines={1}>
                      {post.ExpenseCategoryName || 'Khác'}
                    </Text>
                  </View>

                  <View style={styles.personalExpenseRight}>
                    {post.Amount !== undefined && post.Amount !== null ? (
                      <Text style={[styles.personalExpenseAmount, tabularNums]}>
                        {formatCurrency(post.Amount, post.Currency)}
                      </Text>
                    ) : null}

                    <TouchableOpacity
                      style={styles.personalExpenseEditBtn}
                      onPress={() => {
                        haptics.light();
                        setShowEditModal(true);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Chỉnh sửa thông tin chi tiêu"
                      hitSlop={touchTarget.hitSlopSm}
                    >
                      <Edit3 color={colors.primary} size={13} />
                      <Text style={styles.personalExpenseEditText}>Sửa</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      <ReactionListModal
        visible={showReactionList}
        postId={post?.Id ?? null}
        onClose={() => setShowReactionList(false)}
      />

      <QuickReplyModal
        visible={showQuickReply}
        post={post}
        onClose={() => setShowQuickReply(false)}
        onSubmit={handleQuickReply}
      />

      {replyToast ? (
        <View style={styles.toastContainer}>
          <CheckCircle2 color={colors.receive} size={16} />
          <Text style={styles.toastText}>{replyToast.message}</Text>
          {replyToast.conversationId ? (
            <TouchableOpacity
              style={styles.toastActionBtn}
              onPress={() => {
                const targetId = replyToast.conversationId!;
                setReplyToast(null);
                navigation.navigate('ChatDetail', {
                  conversationId: targetId,
                  initialOtherUser: post?.Author ?? null,
                });
              }}
            >
              <Text style={styles.toastActionText}>Xem chat</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      <PhotoViewerModal
        visible={showPhotoViewer}
        post={post}
        onClose={() => setShowPhotoViewer(false)}
      />

      <EditPostModal
        visible={showEditModal}
        post={post}
        onClose={() => setShowEditModal(false)}
        onSaved={(updated) => setPost(updated)}
      />

      {/* Owner Action Sheet */}
      <Modal
        visible={showOwnerSheet}
        transparent
        animationType="fade"
        onRequestClose={() => setShowOwnerSheet(false)}
      >
        <View style={styles.sheetBackdrop}>
          <Pressable style={styles.sheetDismiss} onPress={() => setShowOwnerSheet(false)} />
          <View style={styles.sheetCard}>
            <Text style={styles.sheetTitle}>Tùy chọn bài Snap</Text>

            <TouchableOpacity style={styles.sheetRow} onPress={handleTogglePin}>
              <Pin color={colors.primary} size={20} />
              <Text style={styles.sheetRowText}>
                {post?.IsPinned ? 'Bỏ ghim khỏi trang cá nhân' : 'Ghim lên trang cá nhân'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => {
                setShowOwnerSheet(false);
                setShowEditModal(true);
              }}
            >
              <Edit3 color={colors.text} size={20} />
              <Text style={styles.sheetRowText}>Chỉnh sửa nội dung & chi tiêu</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.sheetRow} onPress={handleDelete}>
              <Trash2 color={colors.owe} size={20} />
              <Text style={[styles.sheetRowText, { color: colors.owe }]}>Xóa bài Snap</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetCancel}
              onPress={() => setShowOwnerSheet(false)}
            >
              <Text style={styles.sheetCancelText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -10,
    marginRight: 4,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: 12,
  },
  errorText: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  sheetDismiss: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheetCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    paddingBottom: 28,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  sheetTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 50,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  sheetRowText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  sheetCancel: {
    marginTop: 10,
    minHeight: 46,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCancelText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  toastContainer: {
    position: 'absolute',
    bottom: 20,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  toastText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  toastActionBtn: {
    marginLeft: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
  },
  toastActionText: {
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  detailScrollContent: {
    paddingTop: spacing.base,
    paddingBottom: spacing.xxxl,
    alignItems: 'center',
  },
  personalExpenseWrap: {
    width: '100%',
    maxWidth: 460,
    paddingHorizontal: spacing.md,
    marginTop: spacing.lg,
  },
  personalExpenseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    paddingHorizontal: spacing.base,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    gap: 12,
  },
  personalExpenseRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  personalExpenseEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  personalExpenseEditText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  personalExpenseIconBox: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personalExpenseMeta: {
    flex: 1,
    gap: 2,
  },
  personalExpenseFood: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  personalExpenseCategory: {
    color: colors.textSecondary,
    fontSize: 12.5,
    fontWeight: '500',
  },
  personalExpenseAmount: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '800',
  },
});
