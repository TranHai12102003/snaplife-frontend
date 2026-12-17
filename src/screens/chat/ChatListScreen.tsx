import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MessageCircle, Search, Camera, Users } from 'lucide-react-native';
import { colors, commonStyles, radii, spacing, typography } from '../../theme';
import { Badge } from '../../components/common/Badge';

type ChatFilter = 'all' | 'direct' | 'group';

const FILTER_OPTIONS: { key: ChatFilter; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'direct', label: 'Bạn bè 1-1' },
  { key: 'group', label: 'Hội nhóm' },
];

export const ChatListScreen: React.FC = () => {
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      {/* Header */}
      <View style={commonStyles.screenHeader}>
        <Text style={typography.h2}>Tin nhắn</Text>
        <Badge label="Module 7" variant="info" />
      </View>

      <ScrollView contentContainerStyle={commonStyles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Search Input */}
        <View style={styles.searchBar}>
          <Search color={colors.textMuted} size={18} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Tìm cuộc trò chuyện..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />
        </View>

        {/* Filter Chips */}
        <View style={styles.filterRow}>
          {FILTER_OPTIONS.map((item) => {
            const active = filter === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                onPress={() => setFilter(item.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Empty State */}
        <View style={[commonStyles.card, styles.emptyCard]}>
          <View style={styles.iconCircle}>
            <MessageCircle color={colors.primary} size={32} />
          </View>
          <Text style={styles.emptyTitle}>Chưa có cuộc trò chuyện nào</Text>
          <Text style={styles.emptySubtitle}>
            Trả lời nhanh trực tiếp từ một bức ảnh Snap của bạn bè trên Bảng tin để mở đầu cuộc trò chuyện 1-1 đính kèm ảnh thu nhỏ.
          </Text>

          <View style={styles.hintList}>
            <View style={styles.hintRow}>
              <Camera color={colors.primary} size={16} />
              <Text style={styles.hintText}>Chat 1-1 phản hồi trực tiếp từ ảnh Snap</Text>
            </View>
            <View style={styles.hintRow}>
              <Users color={colors.info} size={16} />
              <Text style={styles.hintText}>Chat hội nhóm kèm thông báo chia bill tự động</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    height: 46,
    marginBottom: spacing.md,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
  },
  filterRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 40,
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  filterText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  filterTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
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
});
