import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  ListRenderItem,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Clock, Search, X } from 'lucide-react-native';
import {
  EMOJI_CATEGORIES,
  UnicodeEmojiEntry,
  areSameEmoji,
  searchUnicodeEmojis,
} from '../../constants/reactions';
import { colors, radii, spacing, touchTarget } from '../../theme';
import { haptics } from '../../utils/haptics';
import { loadRecentEmojis, recordRecentEmoji } from '../../utils/recentEmojis';

interface EmojiPickerModalProps {
  visible: boolean;
  selectedEmoji?: string | null;
  onSelectEmoji: (emoji: string) => void;
  onClose: () => void;
}

const NUM_COLUMNS = 7;

function chunkEmojis(items: UnicodeEmojiEntry[], size: number): UnicodeEmojiEntry[][] {
  const rows: UnicodeEmojiEntry[][] = [];
  for (let i = 0; i < items.length; i += size) {
    rows.push(items.slice(i, i + size));
  }
  return rows;
}

export const EmojiPickerModal: React.FC<EmojiPickerModalProps> = ({
  visible,
  selectedEmoji,
  onSelectEmoji,
  onClose,
}) => {
  const { width: windowWidth } = useWindowDimensions();
  const [recentEmojis, setRecentEmojis] = useState<string[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState<string>(EMOJI_CATEGORIES[0].id);
  const [searchQuery, setSearchQuery] = useState('');
  const listRef = useRef<FlatList<UnicodeEmojiEntry[]>>(null);

  useEffect(() => {
    if (!visible) {
      setSearchQuery('');
      return;
    }
    let mounted = true;
    loadRecentEmojis().then((list) => {
      if (mounted) {
        setRecentEmojis(list);
      }
    });
    return () => {
      mounted = false;
    };
  }, [visible]);

  const activeCategory = useMemo(
    () => EMOJI_CATEGORIES.find((c) => c.id === activeCategoryId) ?? EMOJI_CATEGORIES[0],
    [activeCategoryId]
  );

  const trimmedQuery = searchQuery.trim();
  const isSearching = trimmedQuery.length > 0;

  const displayEmojis = useMemo(() => {
    if (isSearching) {
      return searchUnicodeEmojis(trimmedQuery);
    }
    return activeCategory.emojis;
  }, [isSearching, trimmedQuery, activeCategory]);

  const emojiRows = useMemo(() => chunkEmojis(displayEmojis, NUM_COLUMNS), [displayEmojis]);

  const sheetWidth = Math.min(windowWidth, 540);
  const gridInnerWidth = sheetWidth - spacing.base * 2;
  const cellSize = Math.floor(gridInnerWidth / NUM_COLUMNS);

  const handlePick = (emoji: string) => {
    haptics.light();
    recordRecentEmoji(emoji)
      .then((next) => setRecentEmojis(next))
      .catch(() => {});
    onSelectEmoji(emoji);
    onClose();
  };

  const handleSelectCategory = (categoryId: string) => {
    haptics.selection();
    setActiveCategoryId(categoryId);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const renderEmojiRow: ListRenderItem<UnicodeEmojiEntry[]> = ({ item: row }) => (
    <View style={styles.emojiRow}>
      {row.map((entry) => {
        const isSelected = areSameEmoji(selectedEmoji, entry.emoji);
        return (
          <TouchableOpacity
            key={entry.emoji}
            activeOpacity={0.75}
            onPress={() => handlePick(entry.emoji)}
            style={[
              styles.emojiCell,
              { width: cellSize, height: cellSize },
              isSelected && styles.emojiCellSelected,
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Thả biểu cảm ${entry.name}`}
          >
            <Text style={styles.emojiGlyph}>{entry.emoji}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const showRecentSection =
    !isSearching && recentEmojis.length > 0 && activeCategory.id === EMOJI_CATEGORIES[0].id;

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
      >
        <Pressable style={styles.dismissArea} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.handleWrap}>
            <View style={styles.handle} />
          </View>

          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Chọn biểu cảm</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng bảng biểu cảm"
              hitSlop={touchTarget.hitSlopSm}
            >
              <X color={colors.textSecondary} size={20} />
            </TouchableOpacity>
          </View>

          {/* Search Bar (supports Vietnamese + English Unicode names) */}
          <View style={styles.searchWrap}>
            <View style={styles.searchBar}>
              <Search color={colors.textMuted} size={16} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Tìm emoji (vd: tim, cười, cà phê, fire...)"
                placeholderTextColor={colors.textMuted}
                style={styles.searchInput}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
              />
              {isSearching ? (
                <TouchableOpacity
                  onPress={() => setSearchQuery('')}
                  hitSlop={touchTarget.hitSlopSm}
                  accessibilityRole="button"
                  accessibilityLabel="Xóa từ khóa tìm kiếm"
                >
                  <X color={colors.textMuted} size={16} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {/* Category Strip (hidden during active search) */}
          {!isSearching ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.categoryScroll}
              contentContainerStyle={styles.categoryRow}
            >
              {EMOJI_CATEGORIES.map((cat) => {
                const isActive = cat.id === activeCategory.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.categoryChip, isActive && styles.categoryChipActive]}
                    onPress={() => handleSelectCategory(cat.id)}
                    activeOpacity={0.8}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isActive }}
                  >
                    <Text style={styles.categoryIcon}>{cat.icon}</Text>
                    <Text
                      style={[
                        styles.categoryLabel,
                        isActive && styles.categoryLabelActive,
                      ]}
                      numberOfLines={1}
                    >
                      {cat.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}

          {/* Virtualized 7-Column Emoji Grid */}
          <FlatList
            ref={listRef}
            data={emojiRows}
            keyExtractor={(row, idx) => `${isSearching ? 's' : activeCategory.id}-${idx}-${row[0]?.emoji ?? ''}`}
            renderItem={renderEmojiRow}
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            initialNumToRender={10}
            maxToRenderPerBatch={12}
            windowSize={5}
            removeClippedSubviews={Platform.OS === 'android'}
            ListHeaderComponent={
              <View style={styles.listHeaderWrap}>
                {showRecentSection ? (
                  <View style={styles.recentSection}>
                    <View style={styles.sectionHeaderRow}>
                      <Clock color={colors.textMuted} size={13} />
                      <Text style={styles.sectionTitle}>Gần đây</Text>
                    </View>

                    <View style={styles.recentGrid}>
                      {recentEmojis.map((emoji) => {
                        const isSelected = areSameEmoji(selectedEmoji, emoji);
                        return (
                          <TouchableOpacity
                            key={`recent-${emoji}`}
                            activeOpacity={0.75}
                            onPress={() => handlePick(emoji)}
                            style={[
                              styles.emojiCell,
                              { width: cellSize, height: cellSize },
                              isSelected && styles.emojiCellSelected,
                            ]}
                            accessibilityRole="button"
                            accessibilityLabel={`Thả biểu cảm ${emoji}`}
                          >
                            <Text style={styles.emojiGlyph}>{emoji}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ) : null}

                <Text style={styles.sectionTitle}>
                  {isSearching
                    ? `Kết quả (${displayEmojis.length})`
                    : `${activeCategory.title} (${activeCategory.emojis.length})`}
                </Text>
              </View>
            }
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>Không tìm thấy biểu cảm phù hợp</Text>
                <Text style={styles.emptySub}>
                  Thử gõ từ khóa khác như tim, cười, cà phê, fire, heart...
                </Text>
              </View>
            }
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  dismissArea: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: 540,
    height: '72%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 2,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.lg,
    paddingRight: 10,
    paddingVertical: 4,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    paddingHorizontal: spacing.base,
    paddingBottom: 8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingHorizontal: 13,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 13.5,
    paddingVertical: 0,
  },
  categoryScroll: {
    flexGrow: 0,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  categoryRow: {
    paddingHorizontal: spacing.base,
    paddingTop: 2,
    paddingBottom: 10,
    gap: 8,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 35,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryChipActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  categoryIcon: {
    fontSize: 15,
  },
  categoryLabel: {
    color: colors.textSecondary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  categoryLabelActive: {
    color: colors.primary,
  },
  bodyScroll: {
    flex: 1,
  },
  bodyContent: {
    paddingHorizontal: spacing.base,
    paddingTop: 12,
    paddingBottom: 28,
  },
  listHeaderWrap: {
    gap: 10,
    marginBottom: 8,
  },
  recentSection: {
    gap: 8,
    marginBottom: 6,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  recentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  emojiRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  emojiCell: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
  },
  emojiCellSelected: {
    backgroundColor: colors.primaryTint,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  emojiGlyph: {
    fontSize: 28,
    lineHeight: 34,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 6,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  emptySub: {
    color: colors.textMuted,
    fontSize: 12.5,
    textAlign: 'center',
  },
});
