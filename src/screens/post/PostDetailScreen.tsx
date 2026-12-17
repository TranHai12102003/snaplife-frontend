import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Pressable,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChevronLeft, Pin, Edit3, Trash2, AlertCircle } from 'lucide-react-native';
import { colors, commonStyles, radii, spacing, touchTarget, typography } from '../../theme';
import { postApi } from '../../api/postApi';
import { PostDetailVModel, ReactionType } from '../../types/post.types';
import { PostCard } from '../../components/feed/PostCard';
import { ReactionListModal } from '../../components/feed/ReactionListModal';
import { EditPostModal } from '../../components/feed/EditPostModal';
import { PhotoViewerModal } from '../../components/feed/PhotoViewerModal';
import { haptics } from '../../utils/haptics';
import { MainStackParamList } from '../../navigation/MainNavigator';

type PostDetailScreenProps = NativeStackScreenProps<MainStackParamList, 'PostDetail'>;

const confirmDelete = (onConfirm: () => void) => {
  if (Platform.OS === 'web') {
    if (
      typeof window !== 'undefined' &&
      window.confirm('Xóa bài Snap này?\n\nẢnh và khoản chi tiêu gắn kèm sẽ bị xóa khỏi hệ thống.')
    ) {
      onConfirm();
    }
    return;
  }
  Alert.alert(
    'Xóa bài Snap',
    'Ảnh và khoản chi tiêu gắn kèm sẽ bị xóa khỏi hệ thống. Bạn chắc chắn chứ?',
    [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Xóa', style: 'destructive', onPress: onConfirm },
    ]
  );
};

export const PostDetailScreen: React.FC<PostDetailScreenProps> = ({ navigation, route }) => {
  const { postId } = route.params;

  const [post, setPost] = useState<PostDetailVModel | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showReactionList, setShowReactionList] = useState(false);
  const [showOwnerSheet, setShowOwnerSheet] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPhotoViewer, setShowPhotoViewer] = useState(false);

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

  const handleReact = async (id: number, reactionType: ReactionType) => {
    if (!post) return;
    const snapshot = post;

    const isUnreacting = post.UserReaction === reactionType;
    const prevReaction = post.UserReaction;
    const wasReacted = !!prevReaction;
    const nextCount = isUnreacting
      ? Math.max(0, post.LikeCount - 1)
      : wasReacted
      ? post.LikeCount
      : post.LikeCount + 1;

    let nextTop = [...(post.TopReactions || [])];
    if (nextCount === 0) nextTop = [];
    else if (isUnreacting) nextTop = nextTop.filter((t) => t !== reactionType);
    else if (nextCount === 1) nextTop = [reactionType];
    else {
      if (wasReacted && prevReaction) nextTop = nextTop.filter((t) => t !== prevReaction);
      if (!nextTop.includes(reactionType)) nextTop = [reactionType, ...nextTop];
      nextTop = nextTop.slice(0, Math.min(3, nextCount));
    }

    setPost({
      ...post,
      UserReaction: isUnreacting ? null : reactionType,
      LikeCount: nextCount,
      TopReactions: nextTop,
    });

    try {
      const res = await postApi.reactToPost(id, reactionType);
      if (res.IsSuccess) {
        setPost((curr) =>
          curr
            ? {
                ...curr,
                UserReaction: res.IsReacted ? res.CurrentReaction ?? reactionType : null,
                LikeCount: res.TotalReactions,
                TopReactions: Array.isArray(res.TopReactions) ? res.TopReactions : curr.TopReactions,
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
        <ScrollView contentContainerStyle={commonStyles.scrollContent}>
          <PostCard
            post={post}
            onReact={handleReact}
            onReactionPress={() => setShowReactionList(true)}
            onOwnerMenuPress={() => setShowOwnerSheet(true)}
            onPhotoPress={() => setShowPhotoViewer(true)}
          />
        </ScrollView>
      )}

      <ReactionListModal
        visible={showReactionList}
        postId={post?.Id ?? null}
        onClose={() => setShowReactionList(false)}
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
});
