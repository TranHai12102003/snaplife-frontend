import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Image } from 'expo-image';
import { Users, Lock, Check } from 'lucide-react-native';
import { PrivacyLevel } from '../../types/post.types';
import { UserSummaryVModel } from '../../types/user.types';
import { relationshipApi } from '../../api/relationshipApi';
import { useAuthStore } from '../../stores/useAuthStore';
import { colors, spacing } from '../../theme';
import { getFullMediaUrl } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';

interface AudiencePickerStripProps {
  privacy: PrivacyLevel;
  recipientUserIds: string[];
  onChange: (next: { privacy: PrivacyLevel; recipientUserIds: string[] }) => void;
  compact?: boolean;
}

function getShortName(friend: UserSummaryVModel): string {
  const full = friend.FullName?.trim();
  if (full) {
    const parts = full.split(/\s+/);
    return parts[parts.length - 1] || full;
  }
  return friend.UserName || 'Bạn';
}

function getInitials(friend: UserSummaryVModel): string {
  const full = friend.FullName?.trim();
  if (full) {
    const parts = full.split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
    }
    return full.slice(0, 2).toUpperCase();
  }
  return (friend.UserName?.slice(0, 2) || 'SL').toUpperCase();
}

export const AudiencePickerStrip: React.FC<AudiencePickerStripProps> = ({
  privacy,
  recipientUserIds,
  onChange,
  compact = false,
}) => {
  const userId = useAuthStore((s) => s.user?.Id);
  const [friends, setFriends] = useState<UserSummaryVModel[]>([]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    relationshipApi
      .getFriends(userId, { PageNumber: 1, PageSize: 100 })
      .then((res) => {
        if (active) setFriends(res.Records || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userId]);

  const isAllSelected = privacy === PrivacyLevel.Friends || privacy === PrivacyLevel.Public;
  const isPrivateSelected = privacy === PrivacyLevel.Private;

  const handleSelectAll = () => {
    haptics.selection();
    onChange({ privacy: PrivacyLevel.Friends, recipientUserIds: [] });
  };

  const handleSelectPrivate = () => {
    haptics.selection();
    onChange({ privacy: PrivacyLevel.Private, recipientUserIds: [] });
  };

  const handleToggleFriend = (friendId: string) => {
    haptics.selection();
    const currentSet =
      privacy === PrivacyLevel.SpecificFriends
        ? new Set(recipientUserIds)
        : new Set<string>();

    if (currentSet.has(friendId)) {
      currentSet.delete(friendId);
    } else {
      currentSet.add(friendId);
    }

    const nextIds = Array.from(currentSet);
    if (nextIds.length === 0) {
      onChange({ privacy: PrivacyLevel.Friends, recipientUserIds: [] });
    } else {
      onChange({ privacy: PrivacyLevel.SpecificFriends, recipientUserIds: nextIds });
    }
  };

  const ringSize = compact ? 48 : 54;
  const innerSize = ringSize - 8;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[
        styles.stripContent,
        compact && styles.stripContentCompact,
      ]}
    >
      {/* 1. All Friends (Default) */}
      <TouchableOpacity
        style={styles.itemCol}
        onPress={handleSelectAll}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityState={{ selected: isAllSelected }}
        accessibilityLabel="Gửi đến tất cả bạn bè"
      >
        <View
          style={[
            styles.ring,
            { width: ringSize, height: ringSize, borderRadius: ringSize / 2 },
            isAllSelected && styles.ringActive,
          ]}
        >
          <View
            style={[
              styles.iconCircle,
              { width: innerSize, height: innerSize, borderRadius: innerSize / 2 },
            ]}
          >
            <Users
              color={isAllSelected ? colors.text : colors.textSecondary}
              size={compact ? 18 : 20}
            />
          </View>
        </View>
        <Text
          style={[styles.itemLabel, isAllSelected && styles.itemLabelActive]}
          numberOfLines={1}
        >
          Tất cả
        </Text>
      </TouchableOpacity>

      {/* 2. Only Me (Private Journal) */}
      <TouchableOpacity
        style={styles.itemCol}
        onPress={handleSelectPrivate}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityState={{ selected: isPrivateSelected }}
        accessibilityLabel="Chỉ mình tôi"
      >
        <View
          style={[
            styles.ring,
            { width: ringSize, height: ringSize, borderRadius: ringSize / 2 },
            isPrivateSelected && styles.ringActive,
          ]}
        >
          <View
            style={[
              styles.iconCircle,
              { width: innerSize, height: innerSize, borderRadius: innerSize / 2 },
            ]}
          >
            <Lock
              color={isPrivateSelected ? colors.text : colors.textSecondary}
              size={compact ? 17 : 19}
            />
          </View>
        </View>
        <Text
          style={[styles.itemLabel, isPrivateSelected && styles.itemLabelActive]}
          numberOfLines={1}
        >
          Mình tôi
        </Text>
      </TouchableOpacity>

      {/* 3. Specific Friends (Multi-select Locket-style) */}
      {friends.map((friend) => {
        const isSelected =
          privacy === PrivacyLevel.SpecificFriends &&
          recipientUserIds.includes(friend.Id);
        const avatarUri = friend.AvatarUrl
          ? getFullMediaUrl(friend.AvatarUrl, 'avatar')
          : null;
        const shortName = getShortName(friend);

        return (
          <TouchableOpacity
            key={friend.Id}
            style={styles.itemCol}
            onPress={() => handleToggleFriend(friend.Id)}
            activeOpacity={0.8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isSelected }}
            accessibilityLabel={`Chọn gửi đến ${friend.FullName || friend.UserName || shortName}`}
          >
            <View
              style={[
                styles.ring,
                { width: ringSize, height: ringSize, borderRadius: ringSize / 2 },
                isSelected && styles.ringActive,
              ]}
            >
              {avatarUri ? (
                <Image
                  source={{ uri: avatarUri }}
                  style={{
                    width: innerSize,
                    height: innerSize,
                    borderRadius: innerSize / 2,
                  }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              ) : (
                <View
                  style={[
                    styles.iconCircle,
                    { width: innerSize, height: innerSize, borderRadius: innerSize / 2 },
                  ]}
                >
                  <Text style={styles.initialsText}>{getInitials(friend)}</Text>
                </View>
              )}

              {isSelected ? (
                <View style={styles.checkBadge}>
                  <Check color={colors.onPrimary} size={10} strokeWidth={3} />
                </View>
              ) : null}
            </View>
            <Text
              style={[styles.itemLabel, isSelected && styles.itemLabelActive]}
              numberOfLines={1}
            >
              {shortName}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  stripContent: {
    paddingHorizontal: spacing.sm,
    gap: 14,
    alignItems: 'center',
  },
  stripContentCompact: {
    paddingHorizontal: 0,
    gap: 10,
  },
  itemCol: {
    alignItems: 'center',
    width: 60,
  },
  ring: {
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ringActive: {
    borderColor: colors.primary,
    borderWidth: 2.5,
  },
  iconCircle: {
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '800',
  },
  checkBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.background,
  },
  itemLabel: {
    marginTop: 6,
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: 60,
  },
  itemLabelActive: {
    color: colors.primary,
    fontWeight: '700',
  },
});
