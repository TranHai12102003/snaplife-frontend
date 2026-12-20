import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  ActivityIndicator,
  Modal,
  Alert,
  ListRenderItem,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CompositeScreenProps, useFocusEffect } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import {
  MessageCircle,
  Search,
  SquarePen,
  Camera,
  X,
  Users,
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
import { useChatStore } from '../../stores/useChatStore';
import { useAuthStore } from '../../stores/useAuthStore';
import { chatApi } from '../../api/chatApi';
import { relationshipApi } from '../../api/relationshipApi';
import { ConversationSummaryVModel } from '../../types/chat.types';
import { UserSummaryVModel } from '../../types/user.types';
import { formatRelativeTime, getFullMediaUrl } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';
import { AppTabsParamList } from '../../navigation/AppTabs';
import { MainStackParamList } from '../../navigation/MainNavigator';

type ChatListScreenProps = CompositeScreenProps<
  BottomTabScreenProps<AppTabsParamList, 'ChatTab'>,
  NativeStackScreenProps<MainStackParamList>
>;

export const ChatListScreen: React.FC<ChatListScreenProps> = ({ navigation }) => {
  const user = useAuthStore((s) => s.user);
  const conversations = useChatStore((s) => s.conversations);
  const isLoading = useChatStore((s) => s.isLoadingConversations);
  const fetchConversations = useChatStore((s) => s.fetchConversations);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // New chat modal (select from friends)
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [friends, setFriends] = useState<UserSummaryVModel[]>([]);
  const [isLoadingFriends, setIsLoadingFriends] = useState(false);
  const [startingUserId, setStartingUserId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useFocusEffect(
    useCallback(() => {
      fetchConversations(debouncedSearch);
    }, [fetchConversations, debouncedSearch])
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await fetchConversations(debouncedSearch);
    } finally {
      setIsRefreshing(false);
    }
  };

  const openNewChatModal = async () => {
    haptics.light();
    setIsNewChatOpen(true);
    if (!user?.Id) return;
    setIsLoadingFriends(true);
    try {
      const res = await relationshipApi.getFriends(user.Id, { PageNumber: 1, PageSize: 50 });
      setFriends(res.Records || []);
    } catch (error) {
      console.warn('Failed to load friends for chat:', error);
    } finally {
      setIsLoadingFriends(false);
    }
  };

  const handleStartChatWithFriend = async (friend: UserSummaryVModel) => {
    if (startingUserId) return;
    setStartingUserId(friend.Id);
    haptics.selection();
    try {
      const res = await chatApi.getOrCreateDirectConversation(friend.Id);
      if (res.IsSuccess && res.Data) {
        setIsNewChatOpen(false);
        navigation.navigate('ChatDetail', {
          conversationId: res.Data.Id,
          initialOtherUser: res.Data.OtherUser ?? friend,
        });
      } else {
        Alert.alert('Không thể mở chat', res.Message || 'Vui lòng thử lại.');
      }
    } catch (error) {
      console.warn('Start direct chat failed:', error);
      Alert.alert('Lỗi', 'Không thể tạo cuộc trò chuyện lúc này.');
    } finally {
      setStartingUserId(null);
    }
  };

  const renderConversationItem: ListRenderItem<ConversationSummaryVModel> = ({ item }) => {
    const other = item.OtherUser;
    const displayName = other?.FullName || other?.UserName || 'Bạn bè';
    const avatarUrl = other?.AvatarUrl ? getFullMediaUrl(other.AvatarUrl) : null;
    const hasUnread = item.UnreadCount > 0;
    const previewPrefix = item.IsLastMessageMine ? 'Bạn: ' : '';
    const previewText = item.LastMessagePreview
      ? `${previewPrefix}${item.LastMessagePreview}`
      : 'Bắt đầu cuộc trò chuyện';

    return (
      <TouchableOpacity
        style={[styles.convCard, hasUnread && styles.convCardUnread]}
        activeOpacity={0.85}
        onPress={() => {
          haptics.light();
          navigation.navigate('ChatDetail', {
            conversationId: item.Id,
            initialOtherUser: other ?? null,
          });
        }}
        accessibilityRole="button"
        accessibilityLabel={`Mở trò chuyện với ${displayName}`}
      >
        <View style={styles.avatarWrap}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} cachePolicy="memory-disk" />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.avatarFallbackText}>
                {(displayName[0] || 'S').toUpperCase()}
              </Text>
            </View>
          )}
          {hasUnread ? <View style={styles.unreadDot} /> : null}
        </View>

        <View style={styles.convBody}>
          <View style={styles.convTopRow}>
            <Text style={[styles.convName, hasUnread && styles.convNameUnread]} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={[styles.convTime, hasUnread && styles.convTimeUnread]}>
              {formatRelativeTime(item.LastMessageAt)}
            </Text>
          </View>

          <View style={styles.convBottomRow}>
            <Text
              style={[styles.convPreview, hasUnread && styles.convPreviewUnread]}
              numberOfLines={1}
            >
              {previewText}
            </Text>
            {hasUnread ? (
              <View style={styles.unreadBadge}>
                <Text style={[styles.unreadBadgeText, tabularNums]}>
                  {item.UnreadCount > 99 ? '99+' : item.UnreadCount}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      {/* Header */}
      <View style={commonStyles.screenHeader}>
        <Text style={typography.h2}>Tin nhắn</Text>
        <TouchableOpacity
          style={styles.newChatBtn}
          onPress={openNewChatModal}
          accessibilityRole="button"
          accessibilityLabel="Bắt đầu cuộc trò chuyện mới"
          hitSlop={touchTarget.hitSlopSm}
        >
          <SquarePen color={colors.onPrimary} size={16} strokeWidth={2.4} />
          <Text style={styles.newChatBtnText}>Nhắn mới</Text>
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchOuter}>
        <View style={styles.searchBar}>
          <Search color={colors.textMuted} size={18} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm bạn bè hoặc tin nhắn..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={touchTarget.hitSlopSm}>
              <X color={colors.textMuted} size={16} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Conversations List */}
      {isLoading && conversations.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.Id.toString()}
          renderItem={renderConversationItem}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListEmptyComponent={
            <View style={[commonStyles.card, styles.emptyCard]}>
              <View style={styles.iconCircle}>
                <MessageCircle color={colors.primary} size={32} />
              </View>
              <Text style={styles.emptyTitle}>
                {debouncedSearch ? 'Không tìm thấy cuộc trò chuyện' : 'Chưa có cuộc trò chuyện nào'}
              </Text>
              <Text style={styles.emptySubtitle}>
                Trả lời trực tiếp từ ô nhắn tin dưới ảnh Snap của bạn bè trên Bảng tin, hoặc bấm
                "Nhắn mới" để mở trò chuyện 1-1.
              </Text>

              <View style={styles.hintList}>
                <View style={styles.hintRow}>
                  <Camera color={colors.primary} size={16} />
                  <Text style={styles.hintText}>
                    Trả lời ảnh Snap sẽ đính kèm thẻ ảnh bo tròn ngay trong khung chat
                  </Text>
                </View>
                <View style={styles.hintRow}>
                  <Users color={colors.info} size={16} />
                  <Text style={styles.hintText}>
                    Riêng tư tuyệt đối — chỉ bạn bè mới có thể nhắn tin cho nhau
                  </Text>
                </View>
              </View>

              <TouchableOpacity style={styles.emptyPrimaryBtn} onPress={openNewChatModal}>
                <SquarePen color={colors.onPrimary} size={16} />
                <Text style={styles.emptyPrimaryBtnText}>Chọn bạn bè để nhắn tin</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* Select Friend to Start Chat Modal */}
      <Modal
        visible={isNewChatOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsNewChatOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Tin nhắn mới</Text>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setIsNewChatOpen(false)}
              >
                <X color={colors.textSecondary} size={20} />
              </TouchableOpacity>
            </View>

            {isLoadingFriends ? (
              <View style={styles.modalCenter}>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : friends.length === 0 ? (
              <View style={styles.modalCenter}>
                <Text style={styles.modalEmptyText}>
                  Bạn chưa có bạn bè nào. Hãy kết bạn trước để bắt đầu nhắn tin!
                </Text>
              </View>
            ) : (
              <FlatList
                data={friends}
                keyExtractor={(item) => item.Id}
                contentContainerStyle={styles.friendListContent}
                renderItem={({ item }) => {
                  const name = item.FullName || item.UserName || 'Bạn bè';
                  const avatar = item.AvatarUrl ? getFullMediaUrl(item.AvatarUrl) : null;
                  const busy = startingUserId === item.Id;

                  return (
                    <TouchableOpacity
                      style={styles.friendRow}
                      onPress={() => handleStartChatWithFriend(item)}
                      disabled={Boolean(startingUserId)}
                    >
                      {avatar ? (
                        <Image
                          source={{ uri: avatar }}
                          style={styles.friendAvatar}
                          cachePolicy="memory-disk"
                        />
                      ) : (
                        <View style={[styles.friendAvatar, styles.avatarFallback]}>
                          <Text style={styles.avatarFallbackText}>
                            {(name[0] || 'F').toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View style={commonStyles.flex1}>
                        <Text style={styles.friendName} numberOfLines={1}>
                          {name}
                        </Text>
                        {item.UserName ? (
                          <Text style={styles.friendHandle} numberOfLines={1}>
                            @{item.UserName}
                          </Text>
                        ) : null}
                      </View>
                      {busy ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                      ) : (
                        <View style={styles.chatPill}>
                          <Text style={styles.chatPillText}>Nhắn</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  newChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: radii.pill,
  },
  newChatBtnText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  searchOuter: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: spacing.base,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    height: 44,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: spacing.base,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxxl,
    gap: 10,
  },
  convCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  convCardUnread: {
    borderColor: colors.photoPillBorder,
    backgroundColor: '#191922',
  },
  avatarWrap: {
    position: 'relative',
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  avatarFallback: {
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    color: colors.primary,
    fontSize: 17,
    fontWeight: '800',
  },
  unreadDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  convBody: {
    flex: 1,
    gap: 5,
  },
  convTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  convName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  convNameUnread: {
    fontWeight: '800',
  },
  convTime: {
    color: colors.textMuted,
    fontSize: 11.5,
  },
  convTimeUnread: {
    color: colors.primary,
    fontWeight: '700',
  },
  convBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  convPreview: {
    color: colors.textSecondary,
    fontSize: 13,
    flex: 1,
  },
  convPreviewUnread: {
    color: colors.text,
    fontWeight: '600',
  },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '800',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    marginTop: spacing.sm,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.base,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  emptyTitle: {
    ...typography.h3,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  emptySubtitle: {
    ...typography.bodyMuted,
    textAlign: 'center',
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.sm,
  },
  hintList: {
    width: '100%',
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    padding: spacing.base,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  hintText: {
    ...typography.body,
    flex: 1,
    fontSize: 13,
  },
  emptyPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    minHeight: 46,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
  },
  emptyPrimaryBtnText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '800',
  },

  // Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '76%',
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.base,
    paddingBottom: 28,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCenter: {
    paddingVertical: 36,
    alignItems: 'center',
  },
  modalEmptyText: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
  friendListContent: {
    paddingTop: spacing.sm,
    gap: 8,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  friendAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  friendName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  friendHandle: {
    color: colors.textMuted,
    fontSize: 12,
  },
  chatPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  chatPillText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
});
