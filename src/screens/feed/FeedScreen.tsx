import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  ListRenderItem,
  Modal,
  Pressable,
  Alert,
  Platform,
  Keyboard,
  KeyboardAvoidingView,
  LayoutChangeEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CompositeScreenProps, useFocusEffect } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import {
  Camera,
  Sparkles,
  Wallet,
  CheckCircle2,
  RefreshCw,
  WifiOff,
  Users,
  Pin,
  Edit3,
  Trash2,
  ChevronDown,
  Check,
} from 'lucide-react-native';
import { PostCard } from '../../components/feed/PostCard';
import { ReactionListModal } from '../../components/feed/ReactionListModal';
import { EditPostModal } from '../../components/feed/EditPostModal';
import { PhotoViewerModal } from '../../components/feed/PhotoViewerModal';
import { LocketPostSkeleton } from '../../components/common/Skeleton';
import { postApi } from '../../api/postApi';
import { chatApi } from '../../api/chatApi';
import { relationshipApi } from '../../api/relationshipApi';
import { PostDetailVModel, ReactionType } from '../../types/post.types';
import { UserSummaryVModel } from '../../types/user.types';
import { useChatStore } from '../../stores/useChatStore';
import { subscribeChatRealtimeEvents } from '../../services/chatSocket';
import { colors, commonStyles, radii, spacing, touchTarget, typography } from '../../theme';
import { useAuthStore } from '../../stores/useAuthStore';
import { getFullMediaUrl } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';
import { AppTabsParamList } from '../../navigation/AppTabs';
import { MainStackParamList } from '../../navigation/MainNavigator';

type FeedScreenProps = CompositeScreenProps<
  BottomTabScreenProps<AppTabsParamList, 'FeedTab'>,
  NativeStackScreenProps<MainStackParamList>
>;

type FeedFilter = 'all' | 'expense';

const STALE_TIME_MS = 45_000;

export const FeedScreen: React.FC<FeedScreenProps> = ({ navigation, route }) => {
  const user = useAuthStore((state) => state.user);

  const [posts, setPosts] = useState<PostDetailVModel[]>([]);
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [selectedReactionPostId, setSelectedReactionPostId] = useState<number | null>(null);
  const [ownerMenuPost, setOwnerMenuPost] = useState<PostDetailVModel | null>(null);
  const [editingPost, setEditingPost] = useState<PostDetailVModel | null>(null);
  const [viewingPhotoPost, setViewingPhotoPost] = useState<PostDetailVModel | null>(null);
  const [isReactionBarOpen, setIsReactionBarOpen] = useState(false);
  const [pageHeight, setPageHeight] = useState(0);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [toastState, setToastState] = useState<{
    message: string;
    conversationId?: number;
    otherUser?: UserSummaryVModel | null;
  } | null>(null);
  const fetchConversations = useChatStore((s) => s.fetchConversations);

  const flatListRef = useRef<FlatList<PostDetailVModel>>(null);
  const postsRef = useRef<PostDetailVModel[]>([]);
  postsRef.current = posts;

  const isFetchingRef = useRef(false);
  const isReplyFocusedRef = useRef(false);
  const isKeyboardOpenRef = useRef(false);
  const lastFetchedAtRef = useRef<number>(0);
  const lastRefreshParamRef = useRef<number | undefined>(undefined);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => {
      isKeyboardOpenRef.current = true;
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      isKeyboardOpenRef.current = false;
      isReplyFocusedRef.current = false;
      // On Android, hiding the keyboard via system back/down button does not always blur TextInput
      Keyboard.dismiss();
    });

    return () => {
      showSub.remove();
      hideSub.remove();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Live reaction count & top-emoji sync via SignalR (protects current user's own UserReaction)
  useEffect(() => {
    const unsubscribe = subscribeChatRealtimeEvents({
      onPostReactionUpdated: (payload) => {
        setPosts((prev) =>
          prev.map((p) => {
            if (p.Id !== payload.PostId) return p;
            const isSelfActor = Boolean(user?.Id && payload.ActorId === user.Id);
            return {
              ...p,
              LikeCount: payload.TotalReactions,
              TopReactions: Array.isArray(payload.TopReactions)
                ? payload.TopReactions
                : p.TopReactions,
              UserReaction: isSelfActor
                ? payload.IsReacted
                  ? payload.CurrentReaction ?? null
                  : null
                : p.UserReaction,
            };
          })
        );
      },
    });
    return unsubscribe;
  }, [user?.Id]);

  const showToast = useCallback(
    (
      message: string,
      options?: { conversationId?: number; otherUser?: UserSummaryVModel | null }
    ) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToastState({
        message,
        conversationId: options?.conversationId,
        otherUser: options?.otherUser,
      });
      toastTimerRef.current = setTimeout(
        () => setToastState(null),
        options?.conversationId ? 3800 : 2400
      );
    },
    []
  );

  const fetchFeed = useCallback(
    async (pageNumber: number = 1, refresh: boolean = false, activeFilter: FeedFilter = filter) => {
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      try {
        if (refresh) setIsRefreshing(true);
        else if (pageNumber > 1) setIsLoadingMore(true);

        const res = await postApi.getFeed({
          PageNumber: pageNumber,
          PageSize: 10,
          IsExpenseOnly: activeFilter === 'expense' ? true : undefined,
        });
        const incoming = res.Records || [];

        if (refresh || pageNumber === 1) {
          setPosts(incoming);
        } else {
          setPosts((prev) => {
            const existingIds = new Set(prev.map((p) => p.Id));
            const uniqueIncoming = incoming.filter((p) => !existingIds.has(p.Id));
            return [...prev, ...uniqueIncoming];
          });
        }

        setFetchError(null);
        setHasMore(incoming.length >= 10);
        setPage(pageNumber);
        lastFetchedAtRef.current = Date.now();
      } catch (error) {
        console.warn('Failed to load feed:', error);
        if (pageNumber === 1 && postsRef.current.length === 0) {
          setFetchError('Không thể tải bảng tin. Vui lòng kiểm tra kết nối mạng.');
        }
      } finally {
        isFetchingRef.current = false;
        setIsLoading(false);
        setIsRefreshing(false);
        setIsLoadingMore(false);
      }
    },
    [filter]
  );

  // Smart focus refresh: avoid jarring scroll resets when casually switching tabs
  useFocusEffect(
    useCallback(() => {
      const refreshParam = route.params?.refreshTimestamp;
      const hasNewPostSignal =
        refreshParam !== undefined && refreshParam !== lastRefreshParamRef.current;
      const isStale = Date.now() - lastFetchedAtRef.current > STALE_TIME_MS;

      if (hasNewPostSignal) {
        lastRefreshParamRef.current = refreshParam;
        const nextFilter: FeedFilter =
          filter === 'expense' && route.params?.isExpense === false ? 'all' : filter;
        if (nextFilter !== filter) {
          setFilter(nextFilter);
        }
        flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
        fetchFeed(1, true, nextFilter);
      } else if (lastFetchedAtRef.current === 0 || isStale) {
        fetchFeed(1, false, filter);
      }

      // Refresh pending friend request badge silently
      relationshipApi
        .getPendingFriendRequests()
        .then((reqs) => setPendingRequestCount(reqs.length))
        .catch(() => {});
    }, [fetchFeed, filter, route.params?.refreshTimestamp, route.params?.isExpense])
  );

  const handleChangeFilter = useCallback(
    (nextFilter: FeedFilter) => {
      setShowFilterMenu(false);
      if (nextFilter === filter) return;
      haptics.selection();
      setFilter(nextFilter);
      setIsLoading(true);
      setFetchError(null);
      flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
      fetchFeed(1, false, nextFilter);
    },
    [filter, fetchFeed]
  );

  const handleViewportLayout = useCallback((e: LayoutChangeEvent) => {
    // Freeze pageHeight while keyboard is open so snapToInterval never jumps posts
    if (isReplyFocusedRef.current || isKeyboardOpenRef.current) return;
    const h = Math.round(e.nativeEvent.layout.height);
    if (h > 100) {
      setPageHeight((prev) => (Math.abs(prev - h) > 2 ? h : prev));
    }
  }, []);

  const handleReplyFocusChange = useCallback((focused: boolean) => {
    isReplyFocusedRef.current = focused;
  }, []);

  const onRefresh = useCallback(() => {
    fetchFeed(1, true, filter);
  }, [fetchFeed, filter]);

  const handleLoadMore = useCallback(() => {
    if (!isLoading && !isRefreshing && !isLoadingMore && hasMore) {
      fetchFeed(page + 1, false, filter);
    }
  }, [isLoading, isRefreshing, isLoadingMore, hasMore, page, fetchFeed, filter]);

  // Stable callback (uses postsRef) so React.memo(PostCard) does not re-render siblings
  const handleReact = useCallback(async (postId: number, reactionType: ReactionType) => {
    const snapshot = postsRef.current;

    setPosts((prev) =>
      prev.map((p) => {
        if (p.Id !== postId) return p;

        const isUnreacting = p.UserReaction === reactionType;
        const previousReaction = p.UserReaction;
        const wasReacted = !!previousReaction;
        const nextLikeCount = isUnreacting
          ? Math.max(0, p.LikeCount - 1)
          : wasReacted
          ? p.LikeCount
          : p.LikeCount + 1;

        let updatedTopReactions = [...(p.TopReactions || [])];
        if (nextLikeCount === 0) {
          updatedTopReactions = [];
        } else if (isUnreacting) {
          // If only 1 reaction existed, clear; otherwise remove current user's removed type optimistically
          updatedTopReactions = updatedTopReactions.filter((t) => t !== reactionType);
        } else if (nextLikeCount === 1) {
          // Only current user reacted -> strictly show only the newly chosen emoji
          updatedTopReactions = [reactionType];
        } else {
          // Multiple users reacted: replace previous reaction optimistically until server responds
          if (wasReacted && previousReaction) {
            updatedTopReactions = updatedTopReactions.filter((t) => t !== previousReaction);
          }
          if (!updatedTopReactions.includes(reactionType)) {
            updatedTopReactions = [reactionType, ...updatedTopReactions];
          }
          updatedTopReactions = updatedTopReactions.slice(0, Math.min(3, nextLikeCount));
        }

        return {
          ...p,
          UserReaction: isUnreacting ? null : reactionType,
          LikeCount: nextLikeCount,
          TopReactions: updatedTopReactions,
        };
      })
    );

    try {
      const res = await postApi.reactToPost(postId, reactionType);
      if (res.IsSuccess) {
        setPosts((prev) =>
          prev.map((p) =>
            p.Id === postId
              ? {
                  ...p,
                  UserReaction: res.IsReacted ? res.CurrentReaction ?? reactionType : null,
                  LikeCount: res.TotalReactions,
                  TopReactions:
                    Array.isArray(res.TopReactions)
                      ? res.TopReactions
                      : res.TotalReactions === 0
                      ? []
                      : res.TotalReactions === 1 && res.IsReacted && res.CurrentReaction
                      ? [res.CurrentReaction]
                      : p.TopReactions,
                }
              : p
          )
        );
      } else {
        setPosts(snapshot);
      }
    } catch (error) {
      console.warn('Failed to submit reaction:', error);
      setPosts(snapshot);
    }
  }, []);

  const handleReactionPress = useCallback((id: number) => {
    setSelectedReactionPostId(id);
  }, []);

  const handleQuickReply = useCallback(
    async (post: PostDetailVModel, text: string): Promise<boolean> => {
      const targetName = post.Author?.FullName || post.Author?.UserName || 'bạn bè';
      try {
        const res = await chatApi.replyToPost({
          PostId: post.Id,
          Content: text,
        });
        if (res.IsSuccess && res.Data) {
          haptics.success();
          fetchConversations();
          showToast(`Đã gửi tới ${targetName}`, {
            conversationId: res.Data.ConversationId,
            otherUser: post.Author ?? null,
          });
          return true;
        }
        showToast(res.Message || 'Không thể gửi tin nhắn phản hồi.');
        return false;
      } catch (error) {
        console.warn('Quick reply failed:', error);
        showToast('Không thể gửi tin nhắn lúc này.');
        return false;
      }
    },
    [showToast, fetchConversations]
  );

  const handleReactionBarVisibilityChange = useCallback((isOpen: boolean) => {
    setIsReactionBarOpen(isOpen);
    flatListRef.current?.setNativeProps?.({ scrollEnabled: !isOpen });
  }, []);

  const handleOwnerMenuPress = useCallback((targetPost: PostDetailVModel) => {
    setOwnerMenuPost(targetPost);
  }, []);

  const handlePhotoPress = useCallback((targetPost: PostDetailVModel) => {
    setViewingPhotoPost(targetPost);
  }, []);

  const handleTogglePin = async (targetPost: PostDetailVModel) => {
    setOwnerMenuPost(null);
    try {
      const res = await postApi.togglePin(targetPost.Id);
      if (res.IsSuccess) {
        haptics.success();
        setPosts((prev) =>
          prev.map((p) => (p.Id === targetPost.Id ? { ...p, IsPinned: !p.IsPinned } : p))
        );
        showToast(
          targetPost.IsPinned ? 'Đã bỏ ghim khỏi trang cá nhân' : 'Đã ghim lên trang cá nhân'
        );
      }
    } catch (error) {
      console.warn('Toggle pin failed:', error);
    }
  };

  const handleDeletePost = (targetPost: PostDetailVModel) => {
    setOwnerMenuPost(null);
    const executeDelete = async () => {
      try {
        const res = await postApi.deletePost(targetPost.Id);
        if (res.IsSuccess) {
          haptics.success();
          setPosts((prev) => prev.filter((p) => p.Id !== targetPost.Id));
          showToast('Đã xóa bài Snap');
        }
      } catch (error) {
        console.warn('Delete post failed:', error);
      }
    };

    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm('Xóa bài Snap này?\n\nẢnh và khoản chi tiêu gắn kèm sẽ bị xóa.')
      ) {
        executeDelete();
      }
      return;
    }

    Alert.alert('Xóa bài Snap', 'Ảnh và khoản chi tiêu gắn kèm sẽ bị xóa. Bạn chắc chắn chứ?', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Xóa', style: 'destructive', onPress: executeDelete },
    ]);
  };

  const renderPostItem: ListRenderItem<PostDetailVModel> = useCallback(
    ({ item }) => (
      <PostCard
        post={item}
        variant="locket"
        viewportHeight={pageHeight || undefined}
        onReact={handleReact}
        onReactionPress={handleReactionPress}
        onQuickReply={handleQuickReply}
        onReactionBarVisibilityChange={handleReactionBarVisibilityChange}
        onReplyFocusChange={handleReplyFocusChange}
        onOwnerMenuPress={handleOwnerMenuPress}
        onPhotoPress={handlePhotoPress}
      />
    ),
    [
      pageHeight,
      handleReact,
      handleReactionPress,
      handleQuickReply,
      handleReactionBarVisibilityChange,
      handleReplyFocusChange,
      handleOwnerMenuPress,
      handlePhotoPress,
    ]
  );

  const keyExtractor = useCallback((item: PostDetailVModel) => item.Id.toString(), []);

  const userAvatar = user?.AvatarUrl ? getFullMediaUrl(user.AvatarUrl) : null;
  const userInitial = (user?.FullName?.[0] || user?.UserName?.[0] || 'S').toUpperCase();

  const renderEmpty = () => {
    if (isLoading) return null;

    if (fetchError) {
      return (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconContainer}>
            <WifiOff color={colors.error} size={34} />
          </View>
          <Text style={styles.emptyTitle}>Mất kết nối máy chủ</Text>
          <Text style={styles.emptySubtitle}>{fetchError}</Text>
          <TouchableOpacity
            style={styles.emptyButton}
            onPress={() => {
              setIsLoading(true);
              fetchFeed(1, false, filter);
            }}
            accessibilityRole="button"
            accessibilityLabel="Thử tải lại bảng tin"
          >
            <RefreshCw color={colors.onPrimary} size={18} />
            <Text style={styles.emptyButtonText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconContainer}>
          <Sparkles color={colors.primary} size={36} />
        </View>
        <Text style={styles.emptyTitle}>
          {filter === 'expense' ? 'Chưa có Snap chi tiêu nào' : 'Chưa có khoảnh khắc nào!'}
        </Text>
        <Text style={styles.emptySubtitle}>
          {filter === 'expense'
            ? 'Chụp ảnh món ăn kèm số tiền để bắt đầu theo dõi chi tiêu thị giác cùng bạn bè.'
            : 'Hãy chụp một bức ảnh khoảnh khắc hoặc món ăn cùng chi phí để chia sẻ với bạn bè.'}
        </Text>
        <TouchableOpacity
          style={styles.emptyButton}
          onPress={() => navigation.navigate('CameraTab')}
          accessibilityRole="button"
          accessibilityLabel="Chụp Snap đầu tiên"
        >
          <Camera color={colors.onPrimary} size={20} />
          <Text style={styles.emptyButtonText}>Chụp Snap đầu tiên</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      {/* Compact Single-Row Locket Header: Brand | Center Filter Pill | Friends + Profile */}
      <View style={styles.locketHeaderOuter}>
        <View style={styles.locketHeader}>
          <Text style={[typography.h3, styles.headerTitle]}>SnapLife</Text>

          <TouchableOpacity
            style={[
              styles.centerFilterPill,
              filter === 'expense' && styles.centerFilterPillExpense,
            ]}
            onPress={() => {
              haptics.selection();
              setShowFilterMenu((v) => !v);
            }}
            accessibilityRole="button"
            accessibilityLabel="Chọn bộ lọc bảng tin"
            hitSlop={touchTarget.hitSlopSm}
          >
            {filter === 'expense' ? (
              <Wallet color={colors.primary} size={13} />
            ) : null}
            <Text
              style={[
                styles.centerFilterText,
                filter === 'expense' && styles.centerFilterTextActive,
              ]}
              numberOfLines={1}
            >
              {filter === 'expense' ? 'Có chi tiêu' : 'Tất cả bạn bè'}
            </Text>
            <ChevronDown
              color={filter === 'expense' ? colors.primary : colors.textSecondary}
              size={14}
            />
          </TouchableOpacity>

          <View style={styles.headerRight}>
            <TouchableOpacity
              style={styles.friendsBtn}
              onPress={() => {
                haptics.light();
                navigation.navigate('Friends');
              }}
              accessibilityRole="button"
              accessibilityLabel={
                pendingRequestCount > 0
                  ? `Bạn bè, có ${pendingRequestCount} lời mời mới`
                  : 'Mở danh sách bạn bè'
              }
              hitSlop={touchTarget.hitSlopSm}
            >
              <Users color={colors.text} size={20} strokeWidth={2.1} />
              {pendingRequestCount > 0 ? (
                <View style={styles.requestBadge}>
                  <Text style={styles.requestBadgeText}>
                    {pendingRequestCount > 9 ? '9+' : pendingRequestCount}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.avatarBtn}
              onPress={() => navigation.navigate('Profile')}
              accessibilityRole="button"
              accessibilityLabel="Mở trang cá nhân"
              hitSlop={touchTarget.hitSlopSm}
            >
              {userAvatar ? (
                <Image source={{ uri: userAvatar }} style={styles.headerAvatar} />
              ) : (
                <View style={[styles.headerAvatar, styles.headerAvatarFallback]}>
                  <Text style={styles.headerAvatarInitial}>{userInitial}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Single-Post Locket Viewport with Vertical Snap Paging */}
      <KeyboardAvoidingView
        style={styles.feedFlex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 4 : 0}
      >
        <View style={styles.feedViewport} onLayout={handleViewportLayout}>
          {isLoading ? (
            <LocketPostSkeleton />
          ) : (
            <FlatList
              ref={flatListRef}
              data={posts}
              keyExtractor={keyExtractor}
              renderItem={renderPostItem}
              scrollEnabled={!isReactionBarOpen}
              keyboardDismissMode="on-drag"
              onScrollBeginDrag={() => {
                if (isReplyFocusedRef.current || isKeyboardOpenRef.current) {
                  isReplyFocusedRef.current = false;
                  Keyboard.dismiss();
                }
              }}
              pagingEnabled={pageHeight > 0}
              snapToInterval={pageHeight > 0 ? pageHeight : undefined}
              snapToAlignment="start"
              decelerationRate="fast"
              disableIntervalMomentum
              showsVerticalScrollIndicator={false}
              getItemLayout={
                pageHeight > 0
                  ? (_data, index) => ({
                      length: pageHeight,
                      offset: pageHeight * index,
                      index,
                    })
                  : undefined
              }
              initialNumToRender={3}
              maxToRenderPerBatch={3}
              windowSize={5}
              contentContainerStyle={posts.length === 0 ? styles.emptyListContent : undefined}
              keyboardShouldPersistTaps="handled"
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={onRefresh}
                  tintColor={colors.primary}
                  colors={[colors.primary]}
                />
              }
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.4}
              ListFooterComponent={
                isLoadingMore ? (
                  <View style={styles.loadMoreFooter}>
                    <ActivityIndicator color={colors.primary} size="small" />
                  </View>
                ) : undefined
              }
              ListEmptyComponent={renderEmpty}
            />
          )}
        </View>
      </KeyboardAvoidingView>

      {/* Filter Dropdown Modal (Locket-style) */}
      <Modal
        visible={showFilterMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowFilterMenu(false)}
      >
        <Pressable
          style={styles.filterDropdownBackdrop}
          onPress={() => setShowFilterMenu(false)}
        >
          <View style={styles.filterDropdownCard}>
            <TouchableOpacity
              style={[
                styles.filterOptionRow,
                filter === 'all' && styles.filterOptionRowActive,
              ]}
              onPress={() => handleChangeFilter('all')}
            >
              <Users
                color={filter === 'all' ? colors.primary : colors.textSecondary}
                size={16}
              />
              <Text
                style={[
                  styles.filterOptionText,
                  filter === 'all' && styles.filterOptionTextActive,
                ]}
              >
                Tất cả bạn bè
              </Text>
              {filter === 'all' ? <Check color={colors.primary} size={16} /> : null}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterOptionRow,
                filter === 'expense' && styles.filterOptionRowActive,
              ]}
              onPress={() => handleChangeFilter('expense')}
            >
              <Wallet
                color={filter === 'expense' ? colors.primary : colors.textSecondary}
                size={16}
              />
              <Text
                style={[
                  styles.filterOptionText,
                  filter === 'expense' && styles.filterOptionTextActive,
                ]}
              >
                Có chi tiêu
              </Text>
              {filter === 'expense' ? <Check color={colors.primary} size={16} /> : null}
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      {/* Interactive Toast for Instant Reply */}
      {toastState ? (
        <View style={styles.toastContainer}>
          <CheckCircle2 color={colors.receive} size={16} />
          <Text style={styles.toastText}>{toastState.message}</Text>
          {toastState.conversationId ? (
            <TouchableOpacity
              style={styles.toastActionBtn}
              onPress={() => {
                const targetId = toastState.conversationId!;
                const targetUser = toastState.otherUser ?? null;
                setToastState(null);
                navigation.navigate('ChatDetail', {
                  conversationId: targetId,
                  initialOtherUser: targetUser,
                });
              }}
            >
              <Text style={styles.toastActionText}>Xem chat</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      <ReactionListModal
        visible={selectedReactionPostId !== null}
        postId={selectedReactionPostId}
        onClose={() => setSelectedReactionPostId(null)}
      />

      <PhotoViewerModal
        visible={viewingPhotoPost !== null}
        post={viewingPhotoPost}
        onClose={() => setViewingPhotoPost(null)}
      />

      <EditPostModal
        visible={editingPost !== null}
        post={editingPost}
        onClose={() => setEditingPost(null)}
        onSaved={(updated) => {
          setPosts((prev) => prev.map((p) => (p.Id === updated.Id ? updated : p)));
          showToast('Đã cập nhật bài Snap');
        }}
      />

      {/* Owner Action Sheet */}
      <Modal
        visible={ownerMenuPost !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setOwnerMenuPost(null)}
      >
        <View style={styles.sheetBackdrop}>
          <Pressable style={styles.sheetDismiss} onPress={() => setOwnerMenuPost(null)} />
          <View style={styles.sheetCard}>
            <Text style={styles.sheetTitle}>Tùy chọn bài Snap</Text>

            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => ownerMenuPost && handleTogglePin(ownerMenuPost)}
            >
              <Pin color={colors.primary} size={20} />
              <Text style={styles.sheetRowText}>
                {ownerMenuPost?.IsPinned ? 'Bỏ ghim khỏi trang cá nhân' : 'Ghim lên trang cá nhân'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => {
                const target = ownerMenuPost;
                setOwnerMenuPost(null);
                if (target) setEditingPost(target);
              }}
            >
              <Edit3 color={colors.text} size={20} />
              <Text style={styles.sheetRowText}>Chỉnh sửa nội dung & chi tiêu</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => ownerMenuPost && handleDeletePost(ownerMenuPost)}
            >
              <Trash2 color={colors.owe} size={20} />
              <Text style={[styles.sheetRowText, { color: colors.owe }]}>Xóa bài Snap</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.sheetCancel} onPress={() => setOwnerMenuPost(null)}>
              <Text style={styles.sheetCancelText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  locketHeaderOuter: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
  },
  locketHeader: {
    height: 54,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: spacing.base,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitle: {
    color: colors.primary,
    letterSpacing: -0.3,
    fontWeight: '800',
  },
  centerFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: 185,
  },
  centerFilterPillExpense: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.photoPillBorder,
  },
  centerFilterText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  centerFilterTextActive: {
    color: colors.primary,
  },
  feedFlex: {
    flex: 1,
  },
  feedViewport: {
    flex: 1,
  },
  emptyListContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  loadMoreFooter: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  filterDropdownBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.48)',
    alignItems: 'center',
    paddingTop: 102,
  },
  filterDropdownCard: {
    width: 220,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: 6,
    gap: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 12,
  },
  filterOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radii.md,
  },
  filterOptionRowActive: {
    backgroundColor: colors.primaryTint,
  },
  filterOptionText: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  filterOptionTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  friendsBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  requestBadge: {
    position: 'absolute',
    top: 5,
    right: 4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: colors.background,
  },
  requestBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  avatarBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  headerAvatarFallback: {
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatarInitial: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '800',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 40,
  },
  emptyIconContainer: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    minHeight: 48,
    paddingHorizontal: 22,
    borderRadius: radii.md,
    gap: 8,
  },
  emptyButtonText: {
    color: colors.onPrimary,
    fontWeight: '700',
    fontSize: 15,
  },
  toastContainer: {
    position: 'absolute',
    top: 66,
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
    zIndex: 500,
    elevation: 10,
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
