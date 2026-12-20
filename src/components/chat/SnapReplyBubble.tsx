import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Image } from 'expo-image';
import { ImageOff, Wallet } from 'lucide-react-native';
import { RepliedPostSnapshotVModel } from '../../types/chat.types';
import { colors, radii, tabularNums } from '../../theme';
import {
  formatCompactCurrency,
  formatRelativeTime,
  getFullMediaUrl,
} from '../../utils/formatters';

interface SnapReplyBubbleProps {
  repliedPost: RepliedPostSnapshotVModel;
  onPressPost?: (postId: number) => void;
}

export const SnapReplyBubble: React.FC<SnapReplyBubbleProps> = ({
  repliedPost,
  onPressPost,
}) => {
  if (repliedPost.IsUnavailable) {
    return (
      <View style={styles.unavailableCard}>
        <ImageOff color={colors.textMuted} size={22} />
        <Text style={styles.unavailableText}>Khoảnh khắc này không còn khả dụng</Text>
      </View>
    );
  }

  const thumbUrl = repliedPost.ThumbnailUrl ? getFullMediaUrl(repliedPost.ThumbnailUrl) : null;
  const authorAvatarUrl = repliedPost.AuthorAvatarUrl
    ? getFullMediaUrl(repliedPost.AuthorAvatarUrl)
    : null;
  const authorLabel =
    repliedPost.AuthorName || repliedPost.AuthorUserName || 'Bạn bè';
  const timeLabel = formatRelativeTime(repliedPost.PostCreatedDate)
    .replace(' trước', '')
    .trim();

  const hasExpenseInfo =
    repliedPost.IsExpense &&
    (Boolean(repliedPost.FoodName) ||
      (repliedPost.Amount !== undefined && repliedPost.Amount !== null));

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={() => onPressPost?.(repliedPost.PostId)}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`Xem bài Snap của ${authorLabel}`}
    >
      {thumbUrl ? (
        <Image
          source={{ uri: thumbUrl }}
          style={styles.image}
          contentFit="cover"
          transition={200}
          cachePolicy="memory-disk"
        />
      ) : (
        <View style={[styles.image, styles.placeholderBg]}>
          <ImageOff color={colors.textMuted} size={28} />
        </View>
      )}

      {/* Top-left translucent Author + Time pill (Locket-style) */}
      <View style={styles.topPill}>
        {authorAvatarUrl ? (
          <Image
            source={{ uri: authorAvatarUrl }}
            style={styles.authorAvatar}
            cachePolicy="memory-disk"
          />
        ) : (
          <View style={[styles.authorAvatar, styles.authorAvatarFallback]}>
            <Text style={styles.authorInitial}>
              {(authorLabel[0] || 'S').toUpperCase()}
            </Text>
          </View>
        )}
        <Text style={styles.authorName} numberOfLines={1}>
          {authorLabel}
        </Text>
        {timeLabel ? (
          <Text style={styles.timeText} numberOfLines={1}>
            {timeLabel}
          </Text>
        ) : null}
      </View>

      {/* Bottom translucent Caption / Expense pills */}
      <View style={styles.bottomOverlay}>
        {hasExpenseInfo ? (
          <View style={styles.expensePill}>
            <Wallet color={colors.primary} size={11} />
            <Text style={[styles.expenseText, tabularNums]} numberOfLines={1}>
              {repliedPost.FoodName || 'Chi tiêu'}
              {repliedPost.Amount !== undefined && repliedPost.Amount !== null
                ? ` · ${formatCompactCurrency(repliedPost.Amount)}`
                : ''}
            </Text>
          </View>
        ) : null}

        {repliedPost.Caption ? (
          <View style={styles.captionPill}>
            <Text style={styles.captionText} numberOfLines={2}>
              {repliedPost.Caption}
            </Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    width: 236,
    height: 236,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholderBg: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  topPill: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    alignSelf: 'flex-start',
    maxWidth: 216,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(12, 12, 15, 0.64)',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: radii.pill,
  },
  authorAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  authorAvatarFallback: {
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorInitial: {
    color: colors.onPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  authorName: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '800',
    flexShrink: 1,
  },
  timeText: {
    color: 'rgba(248, 250, 252, 0.78)',
    fontSize: 11,
    fontWeight: '600',
  },
  bottomOverlay: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    alignItems: 'center',
    gap: 5,
  },
  expensePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(12, 12, 15, 0.76)',
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    maxWidth: '100%',
  },
  expenseText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  captionPill: {
    backgroundColor: 'rgba(12, 12, 15, 0.68)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    maxWidth: '100%',
  },
  captionText: {
    color: colors.text,
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  unavailableCard: {
    width: 224,
    paddingVertical: 18,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    gap: 8,
  },
  unavailableText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
});
