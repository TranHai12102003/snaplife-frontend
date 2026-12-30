import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  ListRenderItem,
  Modal,
  Pressable,
  Platform,
  Keyboard,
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
  RefreshCw,
  WifiOff,
  Users,
  ChevronDown,
  Check,
} from 'lucide-react-native';
import { PostCard } from '../../components/feed/PostCard';
import { PostOwnerActionSheet } from '../../components/feed/PostOwnerActionSheet';
import { QuickReplyModal } from '../../components/feed/QuickReplyModal';
import { ReactionListModal } from '../../components/feed/ReactionListModal';
import { EditPostModal } from '../../components/feed/EditPostModal';
import { PhotoViewerModal } from '../../components/feed/PhotoViewerModal';
import { Avatar } from '../../components/common/Avatar';
import { LocketPostSkeleton } from '../../components/common/Skeleton';
import { postApi } from '../../api/postApi';
import { relationshipApi } from '../../api/relationshipApi';
import { PostDetailVModel, ReactionType } from '../../types/post.types';
import { UserSummaryVModel } from '../../types/user.types';
import { subscribeChatRealtimeEvents } from '../../services/chatSocket';
import { colors, commonStyles, radii, spacing, touchTarget } from '../../theme';
import { useAuthStore } from '../../stores/useAuthStore';
import {
  applyOptimisticReaction,
  applyReactionRealtimeEvent,
  applyReactionResponse,
  confirmDeletePost,
  sendQuickReplyToPost,
} from '../../hooks/usePostInteractions';
import { getFullMediaUrl } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';
import { snapToast } from '../../utils/snapToast';
import { AppTabsParamList } from '../../navigation/AppTabs';
import { MainStackParamList } from '../../navigation/MainNavigator';

type FeedScreenProps = CompositeScreenProps<
  BottomTabScreenProps<AppTabsParamList, 'FeedTab'>,
  NativeStackScreenProps<MainStackParamList>
>;

type FeedFilter =
  | { type: 'all' }
  | { type: 'me' }
  | { type: 'friend'; friend: UserSummaryVModel };

const ALL_FRIENDS_FILTER: FeedFilter = { type: 'all' };

function isSameFilter(a: FeedFilter, b: FeedFilter): boolean {
  if (a.type !== b.type) return false;
  if (a.type === 'friend' && b.type === 'friend') {
    return a.friend.Id === b.friend.Id;
  }
  return true;
}

function getFilterAuthorId(activeFilter: FeedFilter, currentUserId?: string): string | undefined {
  if (activeFilter.type === 'me') return currentUserId;
  if (activeFilter.type === 'friend') return activeFilter.friend.Id;
  return undefined;
}

const STALE_TIME_MS = 45_000;

export const FeedScreen: React.FC<FeedScreenProps> = ({ navigation, route }) => {
  const user = useAuthStore((state) => state.user);

  const [posts, setPosts] = useState<PostDetailVModel[]>([]);
  const [filter, setFilter] = useState<FeedFilter>(ALL_FRIENDS_FILTER);
  const [friends, setFriends] = useState<UserSummaryVModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [selectedReactionPostId, setSelectedReactionPostId] = useState<number | null>(null);
  const [replyingPost, setReplyingPost] = useState<PostDetailVModel | null>(null);
  const [ownerMenuPost, setOwnerMenuPost] = useState<PostDetailVModel | null>(null);
  const [editingPost, setEditingPost] = useState<PostDetailVModel | null>(null);
  const [viewingPhotoPost, setViewingPhotoPost] = useState<PostDetailVModel | null>(null);
  const [pageHeight, setPageHeight] = useState(0);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);

  const flatListRef = useRef<FlatList<PostDetailVModel>>(null);
  const postsRef = useRef<PostDetailVModel[]>([]);
  postsRef.current = posts;

  const isFetchingRef = useRef(false);
  const isKeyboardOpenRef = useRef(false);
  const replyingPostRef = useRef(false);
  replyingPostRef.current = replyingPost !== null;
  const lastFetchedAtRef = useRef<number>(0);
  const lastRefreshParamRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => {
      isKeyboardOpenRef.current = true;
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      isKeyboardOpenRef.current = false;
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Live reaction sync via SignalR (Strict Locket privacy: only owner sees counts/top emojis)
  useEffect(() => {
    const unsubscribe = subscribeChatRealtimeEvents({
      onPostReactionUpdated: (payload) => {
        setPosts((prev) =>
          prev.map((p) => applyReactionRealtimeEvent(p, payload, user?.Id))
        );
      },
    });
    return unsubscribe;
  }, [user?.Id]);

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
          AuthorId: getFilterAuthorId(activeFilter, user?.Id),
        });
        const incoming = res.Records || [];

        // Warm up expo-image & Cloudinary CDN cache for the first 4 snaps in background
        const prefetchUrls: string[] = [];
        incoming.slice(0, 4).forEach((p) => {
          const rawPhoto = p.Medias?.[0]?.FileUrl;
          if (rawPhoto) prefetchUrls.push(getFullMediaUrl(rawPhoto, 'feed'));
          if (p.Author?.AvatarUrl) prefetchUrls.push(getFullMediaUrl(p.Author.AvatarUrl, 'avatar'));
        });
        if (prefetchUrls.length > 0) {
          Image.prefetch(prefetchUrls).catch(() => {});
        }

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
    [filter, user?.Id]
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
          filter.type === 'friend' ? ALL_FRIENDS_FILTER : filter;
        if (!isSameFilter(nextFilter, filter)) {
          setFilter(nextFilter);
        }
        flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
        fetchFeed(1, true, nextFilter);
      } else if (lastFetchedAtRef.current === 0 || isStale) {
        fetchFeed(1, false, filter);
      }

      // Refresh pending friend request badge & friends list for filter dropdown silently
      relationshipApi
        .getPendingFriendRequests()
        .then((reqs) => setPendingRequestCount(reqs.length))
        .catch(() => {});

      if (user?.Id) {
        relationshipApi
          .getFriends(user.Id, { PageNumber: 1, PageSize: 100 })
          .then((res) => {
            const list = res.Records || [];
            setFriends(list);
            if (
              filter.type === 'friend' &&
              !list.some((f) => f.Id === filter.friend.Id)
            ) {
              setFilter(ALL_FRIENDS_FILTER);
              fetchFeed(1, true, ALL_FRIENDS_FILTER);
            }
          })
          .catch(() => {});
      }
    }, [fetchFeed, filter, route.params?.refreshTimestamp, user?.Id])
  );

  const handleChangeFilter = useCallback(
    (nextFilter: FeedFilter) => {
      setShowFilterMenu(false);
      if (isSameFilter(nextFilter, filter)) return;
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
    // Never shrink pageHeight when keyboard/reply modal opens on Android (prevents photo shrinking & FlatList snap drift)
    if (isKeyboardOpenRef.current || replyingPostRef.current) return;
    const h = Math.round(e.nativeEvent.layout.height);
    if (h > 100) {
      setPageHeight((prev) => {
        if (prev > 0 && h < prev - 100) return prev;
        return Math.abs(prev - h) > 2 ? h : prev;
      });
    }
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
  const handleReact = useCallback(
    async (postId: number, reactionType: ReactionType, emoji?: string) => {
      const snapshot = postsRef.current;
      const target = snapshot.find((p) => p.Id === postId);
      // Strict Locket rule: post owners cannot react to their own posts
      if (!target || target.IsOwner) return;

      const { nextPost, targetEmoji } = applyOptimisticReaction(target, reactionType, emoji);

      setPosts((prev) => prev.map((p) => (p.Id === postId ? nextPost : p)));

      try {
        const res = await postApi.reactToPost(postId, reactionType, targetEmoji);
        if (res.IsSuccess) {
          setPosts((prev) =>
            prev.map((p) =>
              p.Id === postId
                ? applyReactionResponse(p, res, reactionType, targetEmoji)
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
    },
    []
  );

  const handleReactionPress = useCallback((id: number) => {
    setSelectedReactionPostId(id);
  }, []);

  const handleOpenQuickReply = useCallback((targetPost: PostDetailVModel) => {
    setReplyingPost(targetPost);
  }, []);

  const handleQuickReply = useCallback(
    (post: PostDetailVModel, text: string) =>
      sendQuickReplyToPost(post, text, (conversationId, otherUser) => {
        navigation.navigate('ChatDetail', {
          conversationId,
          initialOtherUser: otherUser,
        });
      }),
    [navigation]
  );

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

  const handleDeletePost = (targetPost: PostDetailVModel) => {
    setOwnerMenuPost(null);
    confirmDeletePost(async () => {
      try {
        const res = await postApi.deletePost(targetPost.Id);
        if (res.IsSuccess) {
          haptics.success();
          setPosts((prev) => prev.filter((p) => p.Id !== targetPost.Id));
          snapToast.success('Đã xóa bài Snap');
        } else {
          snapToast.error(res.Message || 'Không thể xóa bài Snap.');
        }
      } catch (error) {
        console.warn('Delete post failed:', error);
        snapToast.error('Không thể xóa bài Snap lúc này.');
      }
    });
  };

  const renderPostItem: ListRenderItem<PostDetailVModel> = useCallback(
    ({ item }) => (
      <PostCard
        post={item}
        viewportHeight={pageHeight || undefined}
        onReact={handleReact}
        onReactionPress={handleReactionPress}
        onOpenQuickReply={handleOpenQuickReply}
        onOwnerMenuPress={handleOwnerMenuPress}
        onPhotoPress={handlePhotoPress}
      />
    ),
    [
      pageHeight,
      handleReact,
      handleReactionPress,
      handleOpenQuickReply,
      handleOwnerMenuPress,
      handlePhotoPress,
    ]
  );

  const keyExtractor = useCallback((item: PostDetailVModel) => item.Id.toString(), []);

  const userDisplayName = user?.FullName || user?.UserName || 'S';

  const isFiltered = filter.type !== 'all';
  const activeFilterLabel =
    filter.type === 'all'
      ? 'Tất cả bạn bè'
      : filter.type === 'me'
      ? 'Của tôi'
      : filter.friend.FullName || filter.friend.UserName || 'Bạn bè';
  const activeFilterAvatarRaw =
    filter.type === 'me'
      ? user?.AvatarUrl
      : filter.type === 'friend'
      ? filter.friend.AvatarUrl
      : null;
  const activeFilterName =
    filter.type === 'me'
      ? userDisplayName
      : filter.type === 'friend'
      ? filter.friend.FullName || filter.friend.UserName || 'F'
      : 'S';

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

    if (filter.type === 'friend') {
      const friendName = filter.friend.FullName || filter.friend.UserName || 'Người bạn này';
      return (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconContainer}>
            <Users color={colors.primary} size={34} />
          </View>
          <Text style={styles.emptyTitle}>{friendName} chưa có Snap nào!</Text>
          <Text style={styles.emptySubtitle}>
            Khi {friendName} chia sẻ khoảnh khắc mới, ảnh sẽ hiển thị ngay tại đây.
          </Text>
          <TouchableOpacity
            style={styles.emptyButton}
            onPress={() => handleChangeFilter(ALL_FRIENDS_FILTER)}
            accessibilityRole="button"
            accessibilityLabel="Xem tất cả bạn bè"
          >
            <Users color={colors.onPrimary} size={18} />
            <Text style={styles.emptyButtonText}>Xem tất cả bạn bè</Text>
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
          {filter.type === 'me' ? 'Bạn chưa đăng khoảnh khắc nào!' : 'Chưa có khoảnh khắc nào!'}
        </Text>
        <Text style={styles.emptySubtitle}>
          Hãy chụp một bức ảnh khoảnh khắc để lưu giữ và chia sẻ với bạn bè thân thiết.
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
      {/* Minimal Locket Header: Profile Avatar (Left) | Dead-Center Filter Pill | Friends Button (Right) */}
      <View style={styles.locketHeaderOuter}>
        <View style={styles.locketHeader}>
          <TouchableOpacity
            style={styles.avatarBtn}
            onPress={() => {
              haptics.light();
              navigation.navigate('Profile');
            }}
            accessibilityRole="button"
            accessibilityLabel="Mở trang cá nhân"
            hitSlop={touchTarget.hitSlopSm}
          >
            <Avatar
              uri={user?.AvatarUrl}
              name={userDisplayName}
              size={40}
              borderColor={colors.primary}
              borderWidth={1.5}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.centerFilterPill,
              isFiltered && styles.centerFilterPillActive,
            ]}
            onPress={() => {
              haptics.selection();
              setShowFilterMenu((v) => !v);
            }}
            accessibilityRole="button"
            accessibilityLabel="Chọn bộ lọc bảng tin"
            hitSlop={touchTarget.hitSlopSm}
          >
            {isFiltered ? (
              <Avatar
                uri={activeFilterAvatarRaw}
                name={activeFilterName}
                size={22}
                fontSize={11}
              />
            ) : null}
            <Text
              style={[
                styles.centerFilterText,
                isFiltered && styles.centerFilterTextActive,
              ]}
              numberOfLines={1}
            >
              {activeFilterLabel}
            </Text>
            <ChevronDown
              color={isFiltered ? colors.primary : colors.textSecondary}
              size={16}
            />
          </TouchableOpacity>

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
            <View style={styles.friendsBtnCircle}>
              <Users color={colors.text} size={22} strokeWidth={2.1} />
            </View>
            {pendingRequestCount > 0 ? (
              <View style={styles.requestBadge}>
                <Text style={styles.requestBadgeText}>
                  {pendingRequestCount > 9 ? '9+' : pendingRequestCount}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>
      </View>

      {/* Single-Post Locket Viewport with Vertical Snap Paging */}
      <View style={styles.feedViewport} onLayout={handleViewportLayout}>
        {isLoading ? (
          <LocketPostSkeleton />
        ) : (
          <FlatList
            ref={flatListRef}
            data={posts}
            keyExtractor={keyExtractor}
            renderItem={renderPostItem}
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

      {/* Filter Dropdown Modal (Locket-style: All Friends, Me, Individual Friends) */}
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
          <Pressable style={styles.filterDropdownCard} onPress={(e) => e.stopPropagation()}>
            <ScrollView
              style={styles.filterDropdownScroll}
              contentContainerStyle={styles.filterDropdownContent}
              showsVerticalScrollIndicator={false}
            >
              <TouchableOpacity
                style={[
                  styles.filterOptionRow,
                  filter.type === 'all' && styles.filterOptionRowActive,
                ]}
                onPress={() => handleChangeFilter(ALL_FRIENDS_FILTER)}
              >
                <View style={styles.filterIconCircle}>
                  <Users
                    color={filter.type === 'all' ? colors.primary : colors.textSecondary}
                    size={15}
                  />
                </View>
                <Text
                  style={[
                    styles.filterOptionText,
                    filter.type === 'all' && styles.filterOptionTextActive,
                  ]}
                  numberOfLines={1}
                >
                  Tất cả bạn bè
                </Text>
                {filter.type === 'all' ? <Check color={colors.primary} size={16} /> : null}
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.filterOptionRow,
                  filter.type === 'me' && styles.filterOptionRowActive,
                ]}
                onPress={() => handleChangeFilter({ type: 'me' })}
              >
                <Avatar uri={user?.AvatarUrl} name={userDisplayName} size={26} fontSize={11} />
                <Text
                  style={[
                    styles.filterOptionText,
                    filter.type === 'me' && styles.filterOptionTextActive,
                  ]}
                  numberOfLines={1}
                >
                  Của tôi
                </Text>
                {filter.type === 'me' ? <Check color={colors.primary} size={16} /> : null}
              </TouchableOpacity>

              <View style={styles.filterDivider} />

              {friends.length > 0 ? (
                friends.map((friend) => {
                  const selected = filter.type === 'friend' && filter.friend.Id === friend.Id;
                  const fName = friend.FullName || friend.UserName || 'Bạn bè';

                  return (
                    <TouchableOpacity
                      key={friend.Id}
                      style={[
                        styles.filterOptionRow,
                        selected && styles.filterOptionRowActive,
                      ]}
                      onPress={() => handleChangeFilter({ type: 'friend', friend })}
                    >
                      <Avatar uri={friend.AvatarUrl} name={fName} size={26} fontSize={11} />
                      <Text
                        style={[
                          styles.filterOptionText,
                          selected && styles.filterOptionTextActive,
                        ]}
                        numberOfLines={1}
                      >
                        {fName}
                      </Text>
                      {selected ? <Check color={colors.primary} size={16} /> : null}
                    </TouchableOpacity>
                  );
                })
              ) : (
                <TouchableOpacity
                  style={styles.filterEmptyFriendsRow}
                  onPress={() => {
                    setShowFilterMenu(false);
                    navigation.navigate('Friends');
                  }}
                >
                  <Text style={styles.filterEmptyFriendsText}>
                    Chưa có bạn bè nào · Thêm bạn ngay
                  </Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <ReactionListModal
        visible={selectedReactionPostId !== null}
        postId={selectedReactionPostId}
        onClose={() => setSelectedReactionPostId(null)}
      />

      <QuickReplyModal
        visible={replyingPost !== null}
        post={replyingPost}
        onClose={() => setReplyingPost(null)}
        onSubmit={handleQuickReply}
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
          snapToast.success('Đã cập nhật bài Snap');
        }}
      />

      <PostOwnerActionSheet
        visible={ownerMenuPost !== null}
        post={ownerMenuPost}
        onClose={() => setOwnerMenuPost(null)}
        onTogglePin={handleTogglePin}
        onEdit={(target) => setEditingPost(target)}
        onDelete={handleDeletePost}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  locketHeaderOuter: {
    backgroundColor: colors.background,
  },
  locketHeader: {
    height: 62,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: spacing.base,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  centerFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 16,
    height: 42,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: 230,
  },
  centerFilterPillActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.photoPillBorder,
  },
  centerFilterText: {
    color: colors.text,
    fontSize: 14.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  centerFilterTextActive: {
    color: colors.primary,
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
    paddingTop: 110,
  },
  filterDropdownCard: {
    width: 256,
    maxHeight: 380,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 18,
    elevation: 12,
  },
  filterDropdownScroll: {
    maxHeight: 368,
  },
  filterDropdownContent: {
    gap: 4,
  },
  filterIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 4,
    marginHorizontal: 8,
  },
  filterEmptyFriendsRow: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  filterEmptyFriendsText: {
    color: colors.textMuted,
    fontSize: 12.5,
    fontWeight: '600',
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
  friendsBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  friendsBtnCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestBadge: {
    position: 'absolute',
    top: 1,
    right: 0,
    minWidth: 19,
    height: 19,
    borderRadius: 9.5,
    backgroundColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: colors.background,
  },
  requestBadgeText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '800',
  },
  avatarBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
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
});
