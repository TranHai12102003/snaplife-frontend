import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChevronLeft, Edit3, AlertCircle } from 'lucide-react-native';
import { colors, commonStyles, radii, spacing, tabularNums, touchTarget, typography } from '../../theme';
import { postApi } from '../../api/postApi';
import { PostDetailVModel, ReactionType } from '../../types/post.types';
import { useAuthStore } from '../../stores/useAuthStore';
import { subscribeChatRealtimeEvents } from '../../services/chatSocket';
import { PostCard } from '../../components/feed/PostCard';
import { PostOwnerActionSheet } from '../../components/feed/PostOwnerActionSheet';
import { QuickReplyModal } from '../../components/feed/QuickReplyModal';
import { ReactionListModal } from '../../components/feed/ReactionListModal';
import { EditPostModal } from '../../components/feed/EditPostModal';
import { PhotoViewerModal } from '../../components/feed/PhotoViewerModal';
import { CategoryIcon } from '../../components/common/CategoryIcon';
import {
  applyOptimisticReaction,
  applyReactionRealtimeEvent,
  applyReactionResponse,
  confirmDeletePost,
  sendQuickReplyToPost,
} from '../../hooks/usePostInteractions';
import { formatCurrency } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';
import { snapToast } from '../../utils/snapToast';
import { MainStackParamList } from '../../navigation/MainNavigator';

type PostDetailScreenProps = NativeStackScreenProps<MainStackParamList, 'PostDetail'>;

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
        setPost((curr) =>
          curr ? applyReactionRealtimeEvent(curr, payload, currentUserId) : null
        );
      },
    });
    return unsubscribe;
  }, [postId, currentUserId]);

  const handleReact = async (id: number, reactionType: ReactionType, emoji?: string) => {
    if (!post || post.IsOwner) return;
    const snapshot = post;
    const { nextPost, targetEmoji } = applyOptimisticReaction(post, reactionType, emoji);

    setPost(nextPost);

    try {
      const res = await postApi.reactToPost(id, reactionType, targetEmoji);
      if (res.IsSuccess) {
        setPost((curr) =>
          curr ? applyReactionResponse(curr, res, reactionType, targetEmoji) : null
        );
      } else {
        setPost(snapshot);
      }
    } catch {
      setPost(snapshot);
    }
  };

  const handleTogglePin = async (targetPost: PostDetailVModel) => {
    setShowOwnerSheet(false);
    try {
      const res = await postApi.togglePin(targetPost.Id);
      if (res.IsSuccess) {
        haptics.success();
        setPost((curr) => (curr ? { ...curr, IsPinned: !curr.IsPinned } : null));
        snapToast.success(
          targetPost.IsPinned ? 'Đã bỏ ghim khỏi trang cá nhân' : 'Đã ghim lên trang cá nhân'
        );
      } else {
        snapToast.error(res.Message || 'Không thể cập nhật trạng thái ghim.');
      }
    } catch (error) {
      console.warn('Toggle pin failed:', error);
      snapToast.error('Không thể cập nhật trạng thái ghim lúc này.');
    }
  };

  const handleQuickReply = (targetPost: PostDetailVModel, text: string) =>
    sendQuickReplyToPost(targetPost, text, (conversationId, otherUser) => {
      navigation.navigate('ChatDetail', {
        conversationId,
        initialOtherUser: otherUser,
      });
    });

  const handleDelete = (targetPost: PostDetailVModel) => {
    setShowOwnerSheet(false);
    confirmDeletePost(async () => {
      try {
        const res = await postApi.deletePost(targetPost.Id);
        if (res.IsSuccess) {
          haptics.success();
          snapToast.success('Đã xóa bài Snap');
          navigation.goBack();
        } else {
          snapToast.error(res.Message || 'Không thể xóa bài Snap.');
        }
      } catch (error) {
        console.warn('Delete post failed:', error);
        snapToast.error('Không thể xóa bài Snap lúc này.');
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
              onReact={handleReact}
              onReactionPress={post.IsOwner ? () => setShowReactionList(true) : undefined}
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

      <PhotoViewerModal
        visible={showPhotoViewer}
        post={post}
        onClose={() => setShowPhotoViewer(false)}
      />

      <EditPostModal
        visible={showEditModal}
        post={post}
        onClose={() => setShowEditModal(false)}
        onSaved={(updated) => {
          setPost(updated);
          snapToast.success('Đã cập nhật bài Snap');
        }}
      />

      <PostOwnerActionSheet
        visible={showOwnerSheet}
        post={post}
        onClose={() => setShowOwnerSheet(false)}
        onTogglePin={handleTogglePin}
        onEdit={() => setShowEditModal(true)}
        onDelete={handleDelete}
      />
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
