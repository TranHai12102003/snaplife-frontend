import React, { useState, useRef, useEffect, memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Pressable,
  Platform,
  Easing,
  useWindowDimensions,
  ActivityIndicator,
} from 'react-native';
import { Image } from 'expo-image';
import {
  MapPin,
  Heart,
  ImageOff,
  Lock,
  Pin,
  MoreHorizontal,
  Sparkles,
  SmilePlus,
} from 'lucide-react-native';
import { PostDetailVModel, PrivacyLevel, ReactionType } from '../../types/post.types';
import { colors, radii, tabularNums, touchTarget } from '../../theme';
import { formatRelativeTime, getFullMediaUrl } from '../../utils/formatters';
import { getLocalPostPreview } from '../../utils/localMediaCache';
import { EmojiPickerModal } from './EmojiPickerModal';
import { EmojiBurstOverlay, EmojiBurstTrigger } from './EmojiBurstOverlay';
import {
  CANONICAL_EMOJIS,
  DEFAULT_QUICK_EMOJIS,
  REACTION_EMOJIS,
  areSameEmoji,
  inferReactionTypeFromEmoji,
  resolvePostTopEmojis,
  resolvePostUserEmoji,
} from '../../constants/reactions';
import { haptics } from '../../utils/haptics';

export interface PostCardProps {
  post: PostDetailVModel;
  onReact: (postId: number, reactionType: ReactionType, emoji?: string) => void;
  onReactionPress?: (postId: number) => void;
  onOpenQuickReply?: (post: PostDetailVModel) => void;
  onOwnerMenuPress?: (post: PostDetailVModel) => void;
  onPhotoPress?: (post: PostDetailVModel) => void;
  viewportHeight?: number;
}

export { REACTION_EMOJIS };

const DOUBLE_TAP_MS = 280;

const PostCardComponent: React.FC<PostCardProps> = ({
  post,
  onReact,
  onReactionPress,
  onOpenQuickReply,
  onOwnerMenuPress,
  onPhotoPress,
  viewportHeight,
}) => {
  const { width: windowWidth } = useWindowDimensions();
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [emojiBurst, setEmojiBurst] = useState<EmojiBurstTrigger | null>(null);
  const burstKeyRef = useRef(0);

  const singleTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPhotoTapRef = useRef(0);

  const quickEmojiScales = useRef([
    new Animated.Value(1),
    new Animated.Value(1),
    new Animated.Value(1),
  ]).current;
  const heartScale = useRef(new Animated.Value(0)).current;
  const heartOpacity = useRef(new Animated.Value(0)).current;
  const heartTranslateY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    return () => {
      if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
    };
  }, []);

  const rawMediaUrl = post.Medias?.[0]?.FileUrl ?? null;
  const mediaUrl = rawMediaUrl ? getFullMediaUrl(rawMediaUrl, 'feed') : null;
  const localPreviewUri = getLocalPostPreview(post.Id, rawMediaUrl);
  const authorAvatar = post.Author?.AvatarUrl
    ? getFullMediaUrl(post.Author.AvatarUrl, 'avatar')
    : null;
  const authorDisplayName = post.Author?.FullName || post.Author?.UserName || 'Snap Friend';
  const activeUserEmoji = resolvePostUserEmoji(post.UserReactionEmoji, post.UserReaction);

  const [isImageLoading, setIsImageLoading] = useState(Boolean(mediaUrl && !localPreviewUri));

  useEffect(() => {
    setIsImageLoading(Boolean(mediaUrl && !localPreviewUri));
  }, [mediaUrl, localPreviewUri]);

  const triggerEmojiBurstByChar = (emoji: string) => {
    if (!emoji) return;
    burstKeyRef.current += 1;
    setEmojiBurst({ emoji, key: burstKeyRef.current });
  };

  const triggerQuickEmojiPop = (slotIndex: number) => {
    const anim = quickEmojiScales[slotIndex];
    if (!anim) return;
    anim.stopAnimation();
    Animated.sequence([
      Animated.timing(anim, {
        toValue: 0.8,
        duration: 55,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(anim, {
        toValue: 1.26,
        duration: 110,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(anim, {
        toValue: 1.0,
        duration: 115,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  };

  const triggerDoubleTapHeart = () => {
    heartScale.setValue(0.25);
    heartOpacity.setValue(1);
    heartTranslateY.setValue(0);

    Animated.sequence([
      Animated.spring(heartScale, {
        toValue: 1.25,
        friction: 4,
        tension: 180,
        useNativeDriver: true,
      }),
      Animated.delay(140),
      Animated.parallel([
        Animated.timing(heartTranslateY, {
          toValue: -32,
          duration: 260,
          useNativeDriver: true,
        }),
        Animated.timing(heartOpacity, {
          toValue: 0,
          duration: 260,
          useNativeDriver: true,
        }),
        Animated.timing(heartScale, {
          toValue: 1.4,
          duration: 260,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  };

  const handlePhotoPress = () => {
    // Post owners cannot self-react: single tap opens fullscreen photo immediately with zero delay
    if (post.IsOwner) {
      if (onPhotoPress && mediaUrl) {
        onPhotoPress(post);
      }
      return;
    }

    const now = Date.now();
    if (now - lastPhotoTapRef.current < DOUBLE_TAP_MS) {
      if (singleTapTimer.current) {
        clearTimeout(singleTapTimer.current);
        singleTapTimer.current = null;
      }
      lastPhotoTapRef.current = 0;
      haptics.medium();
      triggerDoubleTapHeart();
      if (!areSameEmoji(activeUserEmoji, CANONICAL_EMOJIS.heart)) {
        onReact(post.Id, ReactionType.Like, CANONICAL_EMOJIS.heart);
      }
    } else {
      lastPhotoTapRef.current = now;
      if (onPhotoPress && mediaUrl) {
        if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
        singleTapTimer.current = setTimeout(() => {
          singleTapTimer.current = null;
          onPhotoPress(post);
        }, DOUBLE_TAP_MS);
      }
    }
  };

  const handleQuickEmojiPress = (emoji: string, slotIndex: number) => {
    if (post.IsOwner) return;
    haptics.light();
    triggerQuickEmojiPop(slotIndex);
    if (!areSameEmoji(activeUserEmoji, emoji)) {
      triggerEmojiBurstByChar(emoji);
    }
    onReact(post.Id, inferReactionTypeFromEmoji(emoji), emoji);
  };

  const handlePickerSelectEmoji = (emoji: string) => {
    if (post.IsOwner) return;
    if (!areSameEmoji(activeUserEmoji, emoji)) {
      triggerEmojiBurstByChar(emoji);
    }
    onReact(post.Id, inferReactionTypeFromEmoji(emoji), emoji);
  };

  const displayReactions = (() => {
    if (post.LikeCount <= 0) return [];
    const resolvedTop = resolvePostTopEmojis(post.TopReactionEmojis, post.TopReactions);
    if (resolvedTop.length > 0) {
      return resolvedTop.slice(0, Math.min(3, post.LikeCount));
    }
    if (activeUserEmoji) {
      return [activeUserEmoji];
    }
    return [CANONICAL_EMOJIS.heart];
  })();

  // 3 quick-react slots: default [❤️, 😂, 🤤]; if user chose another emoji, show it in slot 3
  const quickEmojiSlots: string[] = (() => {
    if (
      activeUserEmoji &&
      !DEFAULT_QUICK_EMOJIS.some((d) => areSameEmoji(d, activeUserEmoji))
    ) {
      return [DEFAULT_QUICK_EMOJIS[0], DEFAULT_QUICK_EMOJIS[1], activeUserEmoji];
    }
    return DEFAULT_QUICK_EMOJIS;
  })();

  const fullWidth = Math.min(windowWidth - 10, 460);
  const dockWidth = Math.max(240, fullWidth - 16);
  const hasSubMeta = Boolean(
    post.LocationName || post.Privacy === PrivacyLevel.Private || (post.IsPinned && post.IsOwner)
  );
  const verticalChrome = hasSubMeta ? 182 : 158;
  const availablePhotoHeight = viewportHeight
    ? Math.max(260, viewportHeight - verticalChrome)
    : fullWidth;
  const photoSize = Math.min(fullWidth, availablePhotoHeight);
  const webGlassStyle =
    Platform.OS === 'web' ? ({ backdropFilter: 'blur(12px)' } as any) : null;
  const showTopOverlay = Boolean(post.IsOwner && onOwnerMenuPress);

  return (
    <View
      style={[
        styles.locketPage,
        viewportHeight ? { height: viewportHeight } : undefined,
      ]}
    >
      {/* Cohesive Centered Locket Stack: Photo -> Meta -> Bottom Dock */}
      <View style={[styles.locketStack, { width: fullWidth }]}>
        <View style={[styles.locketPhotoFrame, { width: photoSize, height: photoSize }]}>
          <Pressable
            onPress={handlePhotoPress}
            style={styles.locketPhotoPressable}
            accessibilityHint={
              post.IsOwner
                ? 'Chạm để xem toàn màn hình'
                : 'Chạm để xem toàn màn hình, chạm hai lần để thả tim nhanh'
            }
          >
            {mediaUrl ? (
              <>
                <Image
                  source={{ uri: mediaUrl }}
                  placeholder={localPreviewUri ? { uri: localPreviewUri } : undefined}
                  placeholderContentFit="cover"
                  style={styles.image}
                  contentFit="cover"
                  transition={localPreviewUri ? 0 : 180}
                  cachePolicy="memory-disk"
                  onLoad={() => setIsImageLoading(false)}
                  onError={() => setIsImageLoading(false)}
                />
                {isImageLoading ? (
                  <View style={styles.imageLoadingOverlay} pointerEvents="none">
                    <ActivityIndicator color={colors.primary} size="small" />
                  </View>
                ) : null}
              </>
            ) : (
              <View style={[styles.image, styles.noImage]}>
                <ImageOff color={colors.textMuted} size={32} />
                <Text style={styles.noImageText}>Không có ảnh hiển thị</Text>
              </View>
            )}

            {/* Double-Tap Floating Heart Feedback & Locket Rising Emoji Burst (friends only) */}
            {!post.IsOwner ? (
              <>
                <EmojiBurstOverlay burst={emojiBurst} />
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.floatingHeart,
                    {
                      opacity: heartOpacity,
                      transform: [{ scale: heartScale }, { translateY: heartTranslateY }],
                    },
                  ]}
                >
                  <Heart
                    color={colors.secondary}
                    fill={colors.secondary}
                    size={88}
                    strokeWidth={1.5}
                  />
                </Animated.View>
              </>
            ) : null}
          </Pressable>

          {/* Top Overlay: Owner Menu (···) */}
          {showTopOverlay ? (
            <View style={styles.locketTopOverlay} pointerEvents="box-none">
              <View />
              {post.IsOwner && onOwnerMenuPress ? (
                <TouchableOpacity
                  style={[styles.locketOwnerBtn, webGlassStyle]}
                  onPress={() => {
                    haptics.light();
                    onOwnerMenuPress(post);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Tùy chọn bài Snap"
                  hitSlop={touchTarget.hitSlopSm}
                >
                  <MoreHorizontal color={colors.text} size={19} />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          {/* Bottom Overlay: Centered Single-Line Caption Pill */}
          {post.Content ? (
            <View style={styles.locketBottomOverlay} pointerEvents="box-none">
              <View style={[styles.locketCaptionPill, webGlassStyle]}>
                <Text
                  style={styles.locketCaptionText}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  ellipsizeMode="tail"
                >
                  {post.Content}
                </Text>
              </View>
            </View>
          ) : null}
        </View>

        {/* Centered Author + Time Meta Row directly below photo */}
        <View style={styles.locketMetaBlock}>
          <View style={styles.locketMetaPrimaryRow}>
            {authorAvatar ? (
              <Image
                source={{ uri: authorAvatar }}
                style={styles.locketMetaAvatar}
                cachePolicy="memory-disk"
              />
            ) : (
              <View style={[styles.locketMetaAvatar, styles.avatarPlaceholder]}>
                <Text style={styles.locketMetaAvatarInitial}>
                  {authorDisplayName[0]?.toUpperCase() || 'S'}
                </Text>
              </View>
            )}

            <Text style={styles.locketMetaAuthorName} numberOfLines={1}>
              {post.IsOwner ? 'Bạn' : authorDisplayName}
            </Text>
            <Text style={styles.locketMetaTimeText} numberOfLines={1}>
              {formatRelativeTime(post.CreatedDate)}
            </Text>
          </View>

          {hasSubMeta ? (
            <View style={styles.locketMetaSubRow}>
              {post.IsPinned && post.IsOwner ? (
                <Pin color={colors.primary} size={13} strokeWidth={2.4} />
              ) : null}
              {post.Privacy === PrivacyLevel.Private ? (
                <Lock color={colors.textSecondary} size={13} />
              ) : null}
              {post.LocationName ? (
                <>
                  <MapPin color={colors.primary} size={13} />
                  <Text style={styles.locketMetaLocationText} numberOfLines={1}>
                    {post.LocationName}
                  </Text>
                </>
              ) : post.Privacy === PrivacyLevel.Private ? (
                <Text style={styles.locketMetaLocationText}>Chỉ mình tôi</Text>
              ) : post.IsPinned && post.IsOwner ? (
                <Text style={styles.locketMetaLocationText}>Đã ghim</Text>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Bottom Dock: Owner -> Activity Pill | Friend -> Unified Reply & Quick-React Pill */}
        <View style={[styles.locketBottomDock, { width: dockWidth }]}>
          {post.IsOwner ? (
            <TouchableOpacity
              style={[
                styles.locketActivityPill,
                post.LikeCount > 0 && styles.locketActivityPillActive,
              ]}
              onPress={() => {
                if (post.LikeCount <= 0) return;
                haptics.light();
                onReactionPress?.(post.Id);
              }}
              activeOpacity={post.LikeCount > 0 ? 0.75 : 1}
              disabled={post.LikeCount === 0}
              accessibilityRole="button"
              accessibilityLabel={
                post.LikeCount > 0
                  ? `Xem ${post.LikeCount} hoạt động cảm xúc`
                  : 'Chưa có hoạt động nào'
              }
            >
              {post.LikeCount > 0 ? (
                <>
                  {displayReactions.length > 0 ? (
                    <View style={styles.reactionStack}>
                      {displayReactions.map((emoji, idx) => (
                        <View
                          key={`${emoji}-${idx}`}
                          style={[
                            styles.reactionBadge,
                            { zIndex: 10 - idx, marginLeft: idx > 0 ? -6 : 0 },
                          ]}
                        >
                          <Text style={styles.reactionBadgeText}>{emoji}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  <Text
                    style={[
                      styles.locketActivityText,
                      styles.locketActivityTextActive,
                      tabularNums,
                    ]}
                  >
                    {post.LikeCount} hoạt động
                  </Text>
                </>
              ) : (
                <>
                  <Sparkles color={colors.textSecondary} size={18} strokeWidth={2} />
                  <Text style={styles.locketActivityText}>Chưa có hoạt động nào!</Text>
                </>
              )}
            </TouchableOpacity>
          ) : (
            <>
              <View style={styles.locketUnifiedPill}>
                <TouchableOpacity
                  style={styles.locketReplyTrigger}
                  onPress={() => {
                    haptics.light();
                    onOpenQuickReply?.(post);
                  }}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={`Gửi tin nhắn cho ${authorDisplayName}`}
                >
                  <Text style={styles.locketReplyPlaceholder} numberOfLines={1}>
                    Gửi tin nhắn...
                  </Text>
                </TouchableOpacity>

                <View style={styles.locketQuickEmojiGroup}>
                  {quickEmojiSlots.map((emoji, idx) => {
                    const isSelected = areSameEmoji(activeUserEmoji, emoji);
                    return (
                      <TouchableOpacity
                        key={`${emoji}-${idx}`}
                        style={[
                          styles.locketQuickEmojiBtn,
                          isSelected && styles.locketQuickEmojiBtnActive,
                        ]}
                        onPress={() => handleQuickEmojiPress(emoji, idx)}
                        activeOpacity={0.75}
                        accessibilityRole="button"
                        accessibilityLabel={
                          isSelected ? `Gỡ biểu cảm ${emoji}` : `Thả biểu cảm ${emoji}`
                        }
                      >
                        <Animated.View
                          style={{ transform: [{ scale: quickEmojiScales[idx] }] }}
                        >
                          <Text style={styles.locketQuickEmojiText}>{emoji}</Text>
                        </Animated.View>
                      </TouchableOpacity>
                    );
                  })}

                  <TouchableOpacity
                    style={[
                      styles.locketMoreEmojiBtn,
                      showEmojiPicker && styles.locketMoreEmojiBtnActive,
                    ]}
                    onPress={() => {
                      haptics.light();
                      setShowEmojiPicker(true);
                    }}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel="Mở bảng chọn nhiều biểu cảm"
                  >
                    <SmilePlus
                      color={showEmojiPicker ? colors.primary : colors.text}
                      size={22}
                      strokeWidth={2}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              <EmojiPickerModal
                visible={showEmojiPicker}
                selectedEmoji={activeUserEmoji}
                onSelectEmoji={handlePickerSelectEmoji}
                onClose={() => setShowEmojiPicker(false)}
              />
            </>
          )}
        </View>
      </View>
    </View>
  );
};

export const PostCard = memo(PostCardComponent);

const styles = StyleSheet.create({
  locketPage: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    overflow: 'visible',
    zIndex: 1,
  },
  locketStack: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  locketPhotoFrame: {
    borderRadius: 42,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.42,
    shadowRadius: 20,
    elevation: 10,
  },
  locketPhotoPressable: {
    width: '100%',
    height: '100%',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  noImage: {
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  noImageText: {
    color: colors.textMuted,
    fontSize: 13,
  },
  floatingHeart: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locketTopOverlay: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  locketOwnerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(12, 12, 15, 0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locketBottomOverlay: {
    position: 'absolute',
    bottom: 16,
    left: 12,
    right: 12,
    alignItems: 'center',
  },
  locketCaptionPill: {
    alignSelf: 'center',
    maxWidth: '94%',
    backgroundColor: 'rgba(12, 12, 15, 0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: radii.pill,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  locketCaptionText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
    textAlign: 'center',
  },
  locketMetaBlock: {
    marginTop: 16,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingHorizontal: 8,
  },
  locketMetaPrimaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    maxWidth: '100%',
  },
  locketMetaAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  avatarPlaceholder: {
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  locketMetaAvatarInitial: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  locketMetaAuthorName: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    flexShrink: 1,
  },
  locketMetaTimeText: {
    color: colors.textSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
  locketMetaSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 6,
    maxWidth: '92%',
  },
  locketMetaLocationText: {
    color: colors.textSecondary,
    fontSize: 13.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  locketBottomDock: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    marginTop: 22,
    overflow: 'visible',
    zIndex: 100,
  },
  locketActivityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    minHeight: 52,
    paddingHorizontal: 26,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  locketActivityPillActive: {
    borderColor: colors.photoPillBorder,
    backgroundColor: colors.surfaceLight,
  },
  reactionStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  reactionBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactionBadgeText: {
    fontSize: 12,
    lineHeight: 15,
  },
  locketActivityText: {
    color: colors.textSecondary,
    fontSize: 15,
    fontWeight: '700',
  },
  locketActivityTextActive: {
    color: colors.text,
  },
  locketUnifiedPill: {
    width: '100%',
    height: 56,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 18,
    paddingRight: 6,
  },
  locketReplyTrigger: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    paddingRight: 4,
  },
  locketReplyPlaceholder: {
    color: colors.textSecondary,
    fontSize: 15.5,
    fontWeight: '500',
  },
  locketQuickEmojiGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  locketQuickEmojiBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  locketQuickEmojiBtnActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  locketQuickEmojiText: {
    fontSize: 23,
    lineHeight: 28,
  },
  locketMoreEmojiBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locketMoreEmojiBtnActive: {
    backgroundColor: colors.primaryTint,
  },
  imageLoadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
