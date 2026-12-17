import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Pressable,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Image } from 'expo-image';
import {
  ChevronLeft,
  Search,
  X,
  UserPlus,
  UserCheck,
  UserMinus,
  ShieldBan,
  Check,
  Clock,
  MoreHorizontal,
  Users,
  Inbox,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react-native';
import {
  colors,
  commonStyles,
  radii,
  spacing,
  tabularNums,
  touchTarget,
  typography,
} from '../../theme';
import { useAuthStore } from '../../stores/useAuthStore';
import { userApi } from '../../api/userApi';
import { relationshipApi } from '../../api/relationshipApi';
import { FriendRequestItemVModel, UserSummaryVModel } from '../../types/user.types';
import { formatRelativeTime, getFullMediaUrl } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';

type FriendsTab = 'requests' | 'friends';

const confirmAction = (title: string, message: string, onConfirm: () => void) => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`)) {
      onConfirm();
    }
    return;
  }
  Alert.alert(title, message, [
    { text: 'Hủy', style: 'cancel' },
    { text: 'Xác nhận', style: 'destructive', onPress: onConfirm },
  ]);
};

export const FriendsScreen: React.FC = () => {
  const navigation = useNavigation();
  const currentUser = useAuthStore((state) => state.user);

  const [activeTab, setActiveTab] = useState<FriendsTab>('friends');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserSummaryVModel[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [sentRequestIds, setSentRequestIds] = useState<Set<string>>(new Set());

  const [pendingRequests, setPendingRequests] = useState<FriendRequestItemVModel[]>([]);
  const [friends, setFriends] = useState<UserSummaryVModel[]>([]);
  const [totalFriends, setTotalFriends] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | number | null>(null);
  const [actionFriend, setActionFriend] = useState<UserSummaryVModel | null>(null);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);
  const hasLoadedOnceRef = useRef(false);

  const showToast = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const friendIdSet = useMemo(() => new Set(friends.map((f) => f.Id)), [friends]);
  const incomingSenderIdSet = useMemo(
    () => new Set(pendingRequests.map((r) => r.SenderId)),
    [pendingRequests]
  );

  const loadData = useCallback(
    async (refresh = false) => {
      if (!currentUser?.Id) {
        setIsLoading(false);
        return;
      }
      if (refresh) setIsRefreshing(true);
      try {
        const [requestsData, friendsRes] = await Promise.all([
          relationshipApi.getPendingFriendRequests(),
          relationshipApi.getFriends(currentUser.Id, { PageNumber: 1, PageSize: 50 }),
        ]);
        setPendingRequests(requestsData || []);
        setFriends(friendsRes.Records || []);
        setTotalFriends(friendsRes.TotalRecords || 0);

        // Automatically surface pending requests tab on first load if user has waiting invites
        if (!hasLoadedOnceRef.current && requestsData && requestsData.length > 0) {
          setActiveTab('requests');
        }
        hasLoadedOnceRef.current = true;
      } catch (error) {
        console.warn('Failed to load friends data:', error);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [currentUser?.Id]
  );

  useFocusEffect(
    useCallback(() => {
      loadData(false);
    }, [loadData])
  );

  // Debounced user search (350ms)
  useEffect(() => {
    const keyword = searchQuery.trim();
    if (!keyword) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await userApi.searchUsers({
          Keyword: keyword,
          PageNumber: 1,
          PageSize: 20,
        });
        const filtered = (res.Records || []).filter((u) => u.Id !== currentUser?.Id);
        setSearchResults(filtered);
      } catch (error) {
        console.warn('Failed to search users:', error);
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery, currentUser?.Id]);

  const handleSendFriendRequest = async (targetUser: UserSummaryVModel) => {
    setBusyId(targetUser.Id);
    try {
      const res = await relationshipApi.sendFriendRequest(targetUser.Id);
      if (res.IsSuccess) {
        haptics.success();
        setSentRequestIds((prev) => new Set(prev).add(targetUser.Id));
        showToast('Đã gửi lời mời kết bạn!');
      } else {
        showToast(res.Message || 'Không thể gửi lời mời kết bạn.', true);
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { Message?: string } } };
      showToast(err?.response?.data?.Message || 'Không thể gửi lời mời kết bạn.', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptRequest = async (req: FriendRequestItemVModel) => {
    setBusyId(req.RequestId);
    try {
      const res = await relationshipApi.acceptFriendRequest(req.RequestId);
      if (res.IsSuccess) {
        haptics.success();
        setPendingRequests((prev) => prev.filter((item) => item.RequestId !== req.RequestId));
        showToast(`Đã trở thành bạn bè với ${req.SenderFullName || req.SenderUserName || 'người dùng'}!`);
        loadData(true);
      } else {
        showToast(res.Message || 'Không thể chấp nhận lời mời.', true);
      }
    } catch (error) {
      console.warn('Accept friend request error:', error);
      showToast('Không thể chấp nhận lời mời lúc này.', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeclineRequest = async (req: FriendRequestItemVModel) => {
    setBusyId(req.RequestId);
    try {
      const res = await relationshipApi.declineFriendRequest(req.RequestId);
      if (res.IsSuccess) {
        haptics.light();
        setPendingRequests((prev) => prev.filter((item) => item.RequestId !== req.RequestId));
        showToast('Đã từ chối lời mời kết bạn.');
      }
    } catch (error) {
      console.warn('Decline friend request error:', error);
      showToast('Không thể từ chối lời mời lúc này.', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleUnfriend = (friend: UserSummaryVModel) => {
    setActionFriend(null);
    const name = friend.FullName || friend.UserName || 'người dùng này';
    confirmAction(
      'Hủy kết bạn',
      `Bạn sẽ không còn thấy khoảnh khắc của ${name} trên Bảng tin nữa.`,
      async () => {
        try {
          const res = await relationshipApi.unfriend(friend.Id);
          if (res.IsSuccess) {
            haptics.light();
            setFriends((prev) => prev.filter((f) => f.Id !== friend.Id));
            setTotalFriends((n) => Math.max(0, n - 1));
            showToast(`Đã hủy kết bạn với ${name}.`);
          }
        } catch (error) {
          console.warn('Unfriend error:', error);
          showToast('Không thể hủy kết bạn lúc này.', true);
        }
      }
    );
  };

  const handleBlockUser = (friend: UserSummaryVModel) => {
    setActionFriend(null);
    const name = friend.FullName || friend.UserName || 'người dùng này';
    confirmAction(
      'Chặn người dùng',
      `Chặn ${name} sẽ hủy kết bạn và ẩn toàn bộ tương tác hai chiều.`,
      async () => {
        try {
          const res = await relationshipApi.toggleBlock(friend.Id);
          if (res.IsSuccess) {
            haptics.light();
            setFriends((prev) => prev.filter((f) => f.Id !== friend.Id));
            setTotalFriends((n) => Math.max(0, n - 1));
            showToast(`Đã chặn ${name}.`);
          }
        } catch (error) {
          console.warn('Block user error:', error);
          showToast('Không thể chặn người dùng lúc này.', true);
        }
      }
    );
  };

  const renderAvatar = (avatarUrl?: string | null, fallbackText?: string | null) => {
    const fullUrl = avatarUrl ? getFullMediaUrl(avatarUrl) : null;
    if (fullUrl) {
      return <Image source={{ uri: fullUrl }} style={styles.avatar} cachePolicy="memory-disk" />;
    }
    return (
      <View style={[styles.avatar, styles.avatarPlaceholder]}>
        <Text style={styles.avatarInitial}>
          {(fallbackText?.[0] || 'S').toUpperCase()}
        </Text>
      </View>
    );
  };

  const renderSearchItem = ({ item }: { item: UserSummaryVModel }) => {
    const isAlreadyFriend = item.IsFriend || friendIdSet.has(item.Id);
    const isSent = Boolean(item.HasSentFriendRequest) || sentRequestIds.has(item.Id);
    const hasIncoming = incomingSenderIdSet.has(item.Id);
    const isBusy = busyId === item.Id;
    const displayName = item.FullName || item.UserName || 'Người dùng Snap';

    return (
      <View style={styles.userCard}>
        {renderAvatar(item.AvatarUrl, displayName)}

        <View style={styles.userMeta}>
          <Text style={styles.userName} numberOfLines={1}>
            {displayName}
          </Text>
          {item.UserName ? (
            <Text style={styles.userHandle} numberOfLines={1}>
              @{item.UserName}
            </Text>
          ) : null}
        </View>

        {isAlreadyFriend ? (
          <View style={styles.friendStatusPill}>
            <UserCheck color={colors.receive} size={14} />
            <Text style={styles.friendStatusText}>Bạn bè</Text>
          </View>
        ) : hasIncoming ? (
          <TouchableOpacity
            style={styles.acceptMiniBtn}
            onPress={() => {
              const matched = pendingRequests.find((r) => r.SenderId === item.Id);
              if (matched) handleAcceptRequest(matched);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Chấp nhận lời mời của ${displayName}`}
          >
            <Text style={styles.acceptMiniText}>Chấp nhận</Text>
          </TouchableOpacity>
        ) : isSent ? (
          <View style={styles.sentStatusPill}>
            <Clock color={colors.pending} size={13} />
            <Text style={styles.sentStatusText}>Đã gửi</Text>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => handleSendFriendRequest(item)}
            disabled={isBusy}
            accessibilityRole="button"
            accessibilityLabel={`Gửi lời mời kết bạn cho ${displayName}`}
          >
            {isBusy ? (
              <ActivityIndicator color={colors.onPrimary} size="small" />
            ) : (
              <>
                <UserPlus color={colors.onPrimary} size={15} strokeWidth={2.3} />
                <Text style={styles.addBtnText}>Kết bạn</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderRequestItem = ({ item }: { item: FriendRequestItemVModel }) => {
    const isBusy = busyId === item.RequestId;
    const displayName = item.SenderFullName || item.SenderUserName || 'Người dùng Snap';

    return (
      <View style={styles.requestCard}>
        <View style={styles.requestTop}>
          {renderAvatar(item.SenderAvatarUrl, displayName)}
          <View style={styles.userMeta}>
            <Text style={styles.userName} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.userHandle} numberOfLines={1}>
              {item.SenderUserName ? `@${item.SenderUserName}` : ''}{' '}
              {item.CreatedDate ? `• ${formatRelativeTime(item.CreatedDate)}` : ''}
            </Text>
          </View>
        </View>

        <View style={styles.requestActions}>
          <TouchableOpacity
            style={styles.acceptBtn}
            onPress={() => handleAcceptRequest(item)}
            disabled={isBusy}
            accessibilityRole="button"
            accessibilityLabel={`Chấp nhận kết bạn với ${displayName}`}
          >
            {isBusy ? (
              <ActivityIndicator color={colors.onPrimary} size="small" />
            ) : (
              <>
                <Check color={colors.onPrimary} size={16} strokeWidth={2.6} />
                <Text style={styles.acceptBtnText}>Chấp nhận</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.declineBtn}
            onPress={() => handleDeclineRequest(item)}
            disabled={isBusy}
            accessibilityRole="button"
            accessibilityLabel={`Từ chối lời mời của ${displayName}`}
          >
            <Text style={styles.declineBtnText}>Từ chối</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderFriendItem = ({ item }: { item: UserSummaryVModel }) => {
    const displayName = item.FullName || item.UserName || 'Bạn thân';
    return (
      <View style={styles.userCard}>
        {renderAvatar(item.AvatarUrl, displayName)}
        <View style={styles.userMeta}>
          <Text style={styles.userName} numberOfLines={1}>
            {displayName}
          </Text>
          {item.UserName ? (
            <Text style={styles.userHandle} numberOfLines={1}>
              @{item.UserName}
            </Text>
          ) : null}
        </View>

        <TouchableOpacity
          style={styles.moreBtn}
          onPress={() => {
            haptics.light();
            setActionFriend(item);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Tùy chọn với ${displayName}`}
          hitSlop={touchTarget.hitSlopSm}
        >
          <MoreHorizontal color={colors.textSecondary} size={20} />
        </TouchableOpacity>
      </View>
    );
  };

  const isSearchMode = searchQuery.trim().length > 0;

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      {/* Header */}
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
          <Text style={typography.h2}>Bạn bè</Text>
        </View>
        <Text style={[styles.countPill, tabularNums]}>{totalFriends} bạn thân</Text>
      </View>

      {/* Search Bar */}
      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Search color={colors.textMuted} size={18} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm bạn theo tên hoặc @username..."
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            style={styles.searchInput}
          />
          {searchQuery.length > 0 ? (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              style={styles.clearBtn}
              accessibilityRole="button"
              accessibilityLabel="Xóa từ khóa tìm kiếm"
              hitSlop={touchTarget.hitSlopSm}
            >
              <X color={colors.textSecondary} size={16} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Search Results Mode */}
      {isSearchMode ? (
        isSearching ? (
          <View style={styles.centerState}>
            <ActivityIndicator color={colors.primary} size="small" />
            <Text style={styles.stateText}>Đang tìm kiếm...</Text>
          </View>
        ) : (
          <FlatList
            data={searchResults}
            keyExtractor={(item) => item.Id}
            renderItem={renderSearchItem}
            contentContainerStyle={commonStyles.scrollContent}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.centerState}>
                <Search color={colors.textMuted} size={32} />
                <Text style={styles.emptyTitle}>Không tìm thấy người dùng</Text>
                <Text style={styles.stateText}>
                  Thử nhập chính xác tên hoặc username của bạn bè bạn.
                </Text>
              </View>
            }
          />
        )
      ) : (
        <>
          {/* Sub-tabs: Lời mời | Bạn bè */}
          <View style={styles.tabsRow}>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'requests' && styles.tabBtnActive]}
              onPress={() => {
                haptics.selection();
                setActiveTab('requests');
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'requests' }}
            >
              <Text
                style={[styles.tabText, activeTab === 'requests' && styles.tabTextActive]}
              >
                Lời mời
              </Text>
              {pendingRequests.length > 0 ? (
                <View style={styles.tabBadge}>
                  <Text style={[styles.tabBadgeText, tabularNums]}>
                    {pendingRequests.length}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'friends' && styles.tabBtnActive]}
              onPress={() => {
                haptics.selection();
                setActiveTab('friends');
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'friends' }}
            >
              <Text
                style={[styles.tabText, activeTab === 'friends' && styles.tabTextActive]}
              >
                Bạn bè ({totalFriends})
              </Text>
            </TouchableOpacity>
          </View>

          {isLoading ? (
            <View style={styles.centerState}>
              <ActivityIndicator color={colors.primary} size="large" />
            </View>
          ) : activeTab === 'requests' ? (
            <FlatList
              data={pendingRequests}
              keyExtractor={(item) => item.RequestId.toString()}
              renderItem={renderRequestItem}
              contentContainerStyle={commonStyles.scrollContent}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={() => loadData(true)}
                  tintColor={colors.primary}
                  colors={[colors.primary]}
                />
              }
              ListEmptyComponent={
                <View style={styles.centerState}>
                  <Inbox color={colors.textMuted} size={36} />
                  <Text style={styles.emptyTitle}>Chưa có lời mời kết bạn nào</Text>
                  <Text style={styles.stateText}>
                    Tìm kiếm bạn bè bằng ô tìm kiếm phía trên để kết nối và xem Snap của nhau.
                  </Text>
                </View>
              }
            />
          ) : (
            <FlatList
              data={friends}
              keyExtractor={(item) => item.Id}
              renderItem={renderFriendItem}
              contentContainerStyle={commonStyles.scrollContent}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={() => loadData(true)}
                  tintColor={colors.primary}
                  colors={[colors.primary]}
                />
              }
              ListEmptyComponent={
                <View style={styles.centerState}>
                  <Users color={colors.textMuted} size={36} />
                  <Text style={styles.emptyTitle}>Danh sách bạn thân đang trống</Text>
                  <Text style={styles.stateText}>
                    SnapLife là không gian riêng tư chỉ dành cho bạn bè. Hãy tìm và kết bạn ngay!
                  </Text>
                </View>
              }
            />
          )}
        </>
      )}

      {/* Friend Action Sheet (Strictly Unfriend / Block — no friend profile view per Locket rule) */}
      <Modal
        visible={actionFriend !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActionFriend(null)}
      >
        <View style={styles.sheetBackdrop}>
          <Pressable
            style={styles.sheetDismiss}
            onPress={() => setActionFriend(null)}
          />
          <View style={styles.sheetCard}>
            <Text style={styles.sheetTitle} numberOfLines={1}>
              {actionFriend?.FullName || actionFriend?.UserName || 'Bạn bè'}
            </Text>
            {actionFriend?.UserName ? (
              <Text style={styles.sheetSub}>@{actionFriend.UserName}</Text>
            ) : null}

            <TouchableOpacity
              style={styles.sheetActionRow}
              onPress={() => actionFriend && handleUnfriend(actionFriend)}
              accessibilityRole="button"
            >
              <UserMinus color={colors.owe} size={20} />
              <Text style={[styles.sheetActionText, { color: colors.owe }]}>Hủy kết bạn</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetActionRow}
              onPress={() => actionFriend && handleBlockUser(actionFriend)}
              accessibilityRole="button"
            >
              <ShieldBan color={colors.textSecondary} size={20} />
              <Text style={styles.sheetActionText}>Chặn người dùng</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetCancelBtn}
              onPress={() => setActionFriend(null)}
              accessibilityRole="button"
            >
              <Text style={styles.sheetCancelText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* Cross-platform Feedback Toast */}
      {toast ? (
        <View style={[styles.toastBox, toast.isError && styles.toastBoxError]} pointerEvents="none">
          {toast.isError ? (
            <AlertCircle color={colors.error} size={16} />
          ) : (
            <CheckCircle2 color={colors.receive} size={16} />
          )}
          <Text style={styles.toastText}>{toast.text}</Text>
        </View>
      ) : null}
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
  countPill: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  searchSection: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    height: 48,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
  },
  clearBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.base,
    paddingVertical: 8,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 42,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabBtnActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  tabText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  tabTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  tabBadge: {
    backgroundColor: colors.secondary,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 10,
  },
  requestCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginBottom: 12,
  },
  requestTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  requestActions: {
    flexDirection: 'row',
    gap: 10,
  },
  acceptBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    minHeight: 42,
    borderRadius: radii.md,
  },
  acceptBtnText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  declineBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 42,
    borderRadius: radii.md,
  },
  declineBtnText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    marginRight: 12,
  },
  avatarPlaceholder: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: colors.primary,
    fontSize: 17,
    fontWeight: '800',
  },
  userMeta: {
    flex: 1,
    marginRight: 8,
  },
  userName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  userHandle: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    minHeight: 38,
    borderRadius: radii.pill,
  },
  addBtnText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  acceptMiniBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    minHeight: 38,
    borderRadius: radii.pill,
    justifyContent: 'center',
  },
  acceptMiniText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  friendStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.receiveBg,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: radii.pill,
  },
  friendStatusText: {
    color: colors.receive,
    fontSize: 12,
    fontWeight: '700',
  },
  sentStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.pendingBg,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: radii.pill,
  },
  sentStatusText: {
    color: colors.pending,
    fontSize: 12,
    fontWeight: '700',
  },
  moreBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 64,
    paddingHorizontal: 28,
    gap: 10,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  stateText: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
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
    fontSize: 17,
    fontWeight: '700',
  },
  sheetSub: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 2,
    marginBottom: 14,
  },
  sheetActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 50,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  sheetActionText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  sheetCancelBtn: {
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
  toastBox: {
    position: 'absolute',
    bottom: 24,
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
    maxWidth: '90%',
  },
  toastBoxError: {
    borderColor: colors.error,
  },
  toastText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
});
