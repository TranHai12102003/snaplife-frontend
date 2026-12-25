import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Pressable,
  Animated,
  PanResponder,
} from 'react-native';
import { Image } from 'expo-image';
import { X } from 'lucide-react-native';
import { postApi } from '../../api/postApi';
import { ReactionUserItem } from '../../types/post.types';
import { colors, radii, tabularNums, touchTarget, typography } from '../../theme';
import { getFullMediaUrl } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';
import {
  areSameEmoji,
  canonicalizeEmoji,
  emojiCanonicalKey,
  reactionTypeToEmoji,
} from '../../constants/reactions';
import { subscribeChatRealtimeEvents } from '../../services/chatSocket';

interface ReactionListModalProps {
  visible: boolean;
  postId: number | null;
  onClose: () => void;
}

const DISMISS_DRAG_THRESHOLD = 90;

export const ReactionListModal: React.FC<ReactionListModalProps> = ({
  visible,
  postId,
  onClose,
}) => {
  const [reactions, setReactions] = useState<ReactionUserItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedTab, setSelectedTab] = useState<string>('all');

  const sheetTranslateY = useRef(new Animated.Value(0)).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const dismissSheet = () => {
    Animated.timing(sheetTranslateY, {
      toValue: 420,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      onCloseRef.current();
    });
  };

  // Drag-to-dismiss responder attached to handle & header area
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_evt, gesture) =>
        gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderMove: (_evt, gesture) => {
        if (gesture.dy > 0) {
          sheetTranslateY.setValue(gesture.dy);
        }
      },
      onPanResponderRelease: (_evt, gesture) => {
        if (gesture.dy > DISMISS_DRAG_THRESHOLD || gesture.vy > 0.8) {
          haptics.light();
          dismissSheet();
        } else {
          Animated.spring(sheetTranslateY, {
            toValue: 0,
            friction: 7,
            tension: 120,
            useNativeDriver: true,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(sheetTranslateY, {
          toValue: 0,
          friction: 7,
          tension: 120,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  useEffect(() => {
    if (visible && postId) {
      sheetTranslateY.setValue(0);
      fetchReactions(postId, false);
    } else {
      setReactions([]);
      setSelectedTab('all');
    }
  }, [visible, postId, sheetTranslateY]);

  // Silently refresh reaction list when open and a live reaction arrives for this post
  useEffect(() => {
    if (!visible || !postId) return;
    const unsubscribe = subscribeChatRealtimeEvents({
      onPostReactionUpdated: (payload) => {
        if (payload.PostId === postId) {
          fetchReactions(postId, true);
        }
      },
    });
    return unsubscribe;
  }, [visible, postId]);

  const fetchReactions = async (id: number, silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const data = await postApi.getPostReactions(id);
      setReactions(data || []);
    } catch (error) {
      console.warn('Failed to load reactions list:', error);
      if (!silent) setReactions([]);
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  const resolveItemEmoji = (item: ReactionUserItem): string => {
    if (item.Emoji && item.Emoji.trim()) return canonicalizeEmoji(item.Emoji);
    return reactionTypeToEmoji(item.Type) || '\u2764\uFE0F';
  };

  const reactionGroups = reactions.reduce<Record<string, { display: string; count: number }>>(
    (acc, item) => {
      const display = resolveItemEmoji(item);
      const key = emojiCanonicalKey(display);
      if (!acc[key]) {
        acc[key] = { display, count: 0 };
      }
      acc[key].count += 1;
      return acc;
    },
    {}
  );

  const sortedEmojis = Object.values(reactionGroups)
    .sort((a, b) => b.count - a.count)
    .map(({ display, count }) => ({ key: display, label: display, count }));

  const activeTabs: { key: string; label: string; count: number }[] = [
    { key: 'all', label: 'Tất cả', count: reactions.length },
    ...sortedEmojis,
  ];

  const filteredReactions =
    selectedTab === 'all'
      ? reactions
      : reactions.filter((item) => areSameEmoji(resolveItemEmoji(item), selectedTab));

  const renderItem = ({ item }: { item: ReactionUserItem }) => {
    const avatarUrl = item.User?.AvatarUrl ? getFullMediaUrl(item.User.AvatarUrl) : null;
    const displayEmoji = resolveItemEmoji(item);

    return (
      <View style={styles.userRow}>
        <View style={styles.avatarWrapper}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} cachePolicy="memory-disk" />
          ) : (
            <View style={[styles.avatar, styles.avatarPlaceholder]}>
              <Text style={styles.avatarInitial}>
                {item.User?.FullName?.[0] || item.User?.UserName?.[0] || 'U'}
              </Text>
            </View>
          )}
          <View style={styles.userReactionBadge}>
            <Text style={styles.userReactionEmoji}>{displayEmoji}</Text>
          </View>
        </View>

        <View style={styles.userInfo}>
          <Text style={styles.userName} numberOfLines={1}>
            {item.User?.FullName || item.User?.UserName || 'Người dùng'}
          </Text>
          {item.User?.UserName ? (
            <Text style={styles.userHandle} numberOfLines={1}>
              @{item.User.UserName}
            </Text>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={styles.backdropDismissArea}
          onPress={dismissSheet}
          accessibilityLabel="Đóng danh sách biểu cảm"
        />
        <Animated.View
          style={[
            styles.modalContent,
            { transform: [{ translateY: sheetTranslateY }] },
          ]}
        >
          {/* Draggable Handle + Header */}
          <View {...panResponder.panHandlers}>
            <View style={styles.dragHandleWrap}>
              <View style={styles.dragHandle} />
            </View>

            <View style={styles.header}>
              <Text style={styles.title}>Biểu cảm</Text>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={dismissSheet}
                accessibilityRole="button"
                accessibilityLabel="Đóng danh sách biểu cảm"
                hitSlop={touchTarget.hitSlopSm}
              >
                <X color={colors.textSecondary} size={20} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Filter Tabs */}
          <View style={styles.tabsContainer}>
            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              data={activeTabs}
              keyExtractor={(item) => item.key.toString()}
              contentContainerStyle={styles.tabsScroll}
              renderItem={({ item }) => {
                const isActive = selectedTab === item.key;
                return (
                  <TouchableOpacity
                    style={[styles.tabItem, isActive && styles.tabItemActive]}
                    onPress={() => {
                      haptics.selection();
                      setSelectedTab(item.key);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isActive }}
                  >
                    <Text
                      style={[
                        styles.tabLabel,
                        tabularNums,
                        isActive && styles.tabLabelActive,
                      ]}
                    >
                      {item.label} {item.count}
                    </Text>
                  </TouchableOpacity>
                );
              }}
            />
          </View>

          {/* Content List */}
          {isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color={colors.primary} size="small" />
            </View>
          ) : (
            <FlatList
              data={filteredReactions}
              keyExtractor={(item, index) => item.Id?.toString() || index.toString()}
              renderItem={renderItem}
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>Chưa có biểu cảm nào</Text>
                </View>
              }
            />
          )}
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  backdropDismissArea: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    maxHeight: '72%',
    minHeight: 320,
    paddingBottom: 24,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  dragHandleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    ...typography.h3,
    color: colors.text,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsContainer: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tabsScroll: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  tabItem: {
    paddingHorizontal: 14,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabItemActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  tabLabelActive: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  avatarWrapper: {
    position: 'relative',
    marginRight: 14,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  avatarPlaceholder: {
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarInitial: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: 16,
  },
  userReactionBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: colors.surface,
    borderRadius: 10,
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  userReactionEmoji: {
    fontSize: 10,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  userHandle: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
});
