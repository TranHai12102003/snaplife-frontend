import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { X } from 'lucide-react-native';
import { colors, radii, spacing } from '../../theme';
import { InAppChatBanner, useChatStore } from '../../stores/useChatStore';
import { getFullMediaUrl } from '../../utils/formatters';

interface InAppMessageBannerProps {
  onOpenConversation: (banner: InAppChatBanner) => void;
}

const AUTO_DISMISS_MS = 4200;

export const InAppMessageBanner: React.FC<InAppMessageBannerProps> = ({
  onOpenConversation,
}) => {
  const insets = useSafeAreaInsets();
  const banner = useChatStore((s) => s.bannerNotification);
  const dismissBanner = useChatStore((s) => s.dismissBanner);

  const translateY = useRef(new Animated.Value(-120)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!banner) return;

    translateY.setValue(-110);
    opacity.setValue(0);

    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        friction: 7,
        tension: 110,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      dismissBanner();
    }, AUTO_DISMISS_MS);

    return () => clearTimeout(timer);
  }, [banner, dismissBanner, translateY, opacity]);

  if (!banner) return null;

  const avatarUrl = banner.senderAvatarUrl ? getFullMediaUrl(banner.senderAvatarUrl) : null;
  const thumbUrl = banner.snapThumbnailUrl ? getFullMediaUrl(banner.snapThumbnailUrl) : null;

  return (
    <Animated.View
      style={[
        styles.wrapper,
        {
          top: Math.max(insets.top, 12) + 6,
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.92}
        style={styles.card}
        onPress={() => {
          dismissBanner();
          onOpenConversation(banner);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Tin nhắn mới từ ${banner.senderName}: ${banner.previewText}`}
      >
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.avatar} cachePolicy="memory-disk" />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarInitial}>
              {(banner.senderName[0] || 'S').toUpperCase()}
            </Text>
          </View>
        )}

        <View style={styles.body}>
          <Text style={styles.senderName} numberOfLines={1}>
            {banner.senderName}
          </Text>
          <Text style={styles.previewText} numberOfLines={1}>
            {banner.previewText}
          </Text>
        </View>

        {thumbUrl ? (
          <Image source={{ uri: thumbUrl }} style={styles.snapThumb} cachePolicy="memory-disk" />
        ) : null}

        <TouchableOpacity
          style={styles.closeBtn}
          onPress={dismissBanner}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel="Đóng thông báo"
        >
          <X color={colors.textMuted} size={15} />
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: spacing.base,
    right: spacing.base,
    zIndex: 9999,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    paddingVertical: 10,
    paddingHorizontal: 12,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  avatarFallback: {
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '800',
  },
  body: {
    flex: 1,
    gap: 2,
  },
  senderName: {
    color: colors.text,
    fontSize: 13.5,
    fontWeight: '800',
  },
  previewText: {
    color: colors.textSecondary,
    fontSize: 12.5,
    fontWeight: '500',
  },
  snapThumb: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
