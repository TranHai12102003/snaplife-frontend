import React, { useState, useRef, useEffect, memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  GestureResponderEvent,
  TextInput,
  Pressable,
  Platform,
  Keyboard,
  useWindowDimensions,
} from 'react-native';
import { Image } from 'expo-image';
import {
  MapPin,
  MessageCircle,
  Heart,
  ImageOff,
  Send,
  Lock,
  Users,
  Pin,
  MoreHorizontal,
} from 'lucide-react-native';
import { PostDetailVModel, PrivacyLevel, ReactionType } from '../../types/post.types';
import { colors, commonStyles, radii, spacing, tabularNums, touchTarget } from '../../theme';
import { formatCurrency, formatRelativeTime, getFullMediaUrl } from '../../utils/formatters';
import { ReactionPickerBar, ReactionBarLayout } from './ReactionPickerBar';
import { REACTION_EMOJIS } from '../../constants/reactions';
import { CategoryIcon } from '../common/CategoryIcon';
import { haptics } from '../../utils/haptics';

export interface PostCardProps {
  post: PostDetailVModel;
  onReact: (postId: number, reactionType: ReactionType) => void;
  onCommentPress?: (postId: number) => void;
  onReactionPress?: (postId: number) => void;
  onQuickReply?: (post: PostDetailVModel, text: string) => Promise<boolean | void> | boolean | void;
  onReactionBarVisibilityChange?: (isOpen: boolean) => void;
  onOwnerMenuPress?: (post: PostDetailVModel) => void;
  onPhotoPress?: (post: PostDetailVModel) => void;
  variant?: 'classic' | 'locket';
  viewportHeight?: number;
  onReplyFocusChange?: (isFocused: boolean) => void;
}

export { REACTION_EMOJIS };

const LONG_PRESS_MS = 200;
const DOUBLE_TAP_MS = 280;

const PostCardComponent: React.FC<PostCardProps> = ({
  post,
  onReact,
  onCommentPress,
  onReactionPress,
  onQuickReply,
  onReactionBarVisibilityChange,
  onOwnerMenuPress,
  onPhotoPress,
  variant = 'classic',
  viewportHeight,
  onReplyFocusChange,
}) => {
  const { width: windowWidth } = useWindowDimensions();
  const [showReactions, setShowReactions] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState(-1);
  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [isCaptionExpanded, setIsCaptionExpanded] = useState(false);

  const hoveredIndexRef = useRef(-1);
  const isHolding = useRef(false);
  const isBarOpen = useRef(false);
  const startTouch = useRef({ x: 0, y: 0 });
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const singleTapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const barLayout = useRef<ReactionBarLayout | null>(null);
  const lastPhotoTapRef = useRef(0);
  const replyInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const isReplyFocusedRef = useRef(false);

  // Animations: reaction button pop + double-tap floating heart
  const buttonScale = useRef(new Animated.Value(1)).current;
  const heartScale = useRef(new Animated.Value(0)).current;
  const heartOpacity = useRef(new Animated.Value(0)).current;
  const heartTranslateY = useRef(new Animated.Value(0)).current;

  // Ensure timers and scroll lock are always cleaned up on unmount
  useEffect(() => {
    return () => {
      if (longPressTimer.current) clearTimeout(longPressTimer.current);
      if (singleTapTimer.current) clearTimeout(singleTapTimer.current);
      if (isBarOpen.current) {
        onReactionBarVisibilityChange?.(false);
      }
    };
  }, [onReactionBarVisibilityChange]);

  const mediaUrl = post.Medias?.[0]?.FileUrl ? getFullMediaUrl(post.Medias[0].FileUrl) : null;
  const authorAvatar = post.Author?.AvatarUrl ? getFullMediaUrl(post.Author.AvatarUrl) : null;
  const authorDisplayName = post.Author?.FullName || post.Author?.UserName || 'Snap Friend';
  const currentEmoji = REACTION_EMOJIS.find((r) => r.type === post.UserReaction);

  const triggerButtonPop = () => {
    Animated.sequence([
      Animated.timing(buttonScale, { toValue: 0.78, duration: 65, useNativeDriver: true }),
      Animated.spring(buttonScale, { toValue: 1.28, friction: 4, tension: 180, useNativeDriver: true }),
      Animated.spring(buttonScale, { toValue: 1.0, friction: 5, useNativeDriver: true }),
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
    // If reply input is currently focused, first tap on photo cleanly exits typing mode
    if (isReplyFocusedRef.current) {
      isReplyFocusedRef.current = false;
      replyInputRef.current?.blur();
      Keyboard.dismiss();
      onReplyFocusChange?.(false);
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
      triggerButtonPop();
      if (post.UserReaction !== ReactionType.Like) {
        onReact(post.Id, ReactionType.Like);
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

  const openBar = () => {
    setShowReactions(true);
    isBarOpen.current = true;
    onReactionBarVisibilityChange?.(true);
    haptics.medium();
  };

  const closeBar = () => {
    setShowReactions(false);
    isBarOpen.current = false;
    setHoveredIndex(-1);
    hoveredIndexRef.current = -1;
    onReactionBarVisibilityChange?.(false);
  };

  const handleSelectReaction = (type: ReactionType) => {
    closeBar();
    onReact(post.Id, type);
    triggerButtonPop();
  };

  const handlePressReact = () => {
    haptics.light();
    if (post.UserReaction) {
      onReact(post.Id, post.UserReaction);
    } else {
      onReact(post.Id, ReactionType.Like);
    }
  };

  const handleTouchStart = (e: GestureResponderEvent) => {
    isHolding.current = true;
    startTouch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    if (isBarOpen.current) return;

    longPressTimer.current = setTimeout(() => {
      if (isHolding.current) {
        openBar();
      }
    }, LONG_PRESS_MS);
  };

  const handleTouchMove = (e: GestureResponderEvent) => {
    const { pageX, pageY } = e.nativeEvent;

    if (!isBarOpen.current) {
      const dx = Math.abs(pageX - startTouch.current.x);
      const dy = Math.abs(pageY - startTouch.current.y);
      if (dy > 12 || dx > 14) {
        if (longPressTimer.current) clearTimeout(longPressTimer.current);
        isHolding.current = false;
      }
      return;
    }

    const layout = barLayout.current || {
      pageX: Math.max(8, startTouch.current.x - 24),
      pageY: startTouch.current.y - 78,
      width: 280,
      height: 56,
    };

    // Generous vertical band above & below the bar so dragging thumb up onto icons feels effortless
    const isNearY = pageY >= layout.pageY - 80 && pageY <= layout.pageY + layout.height + 90;

    if (isNearY) {
      const innerPadding = 8;
      const usableWidth = Math.max(layout.width - innerPadding * 2, 1);
      const relativeX = pageX - (layout.pageX + innerPadding);
      const slotW = usableWidth / REACTION_EMOJIS.length;
      const index = Math.floor(relativeX / slotW);

      if (index >= 0 && index < REACTION_EMOJIS.length) {
        if (hoveredIndexRef.current !== index) {
          hoveredIndexRef.current = index;
          setHoveredIndex(index);
        }
        return;
      }
    }

    if (hoveredIndexRef.current !== -1) {
      hoveredIndexRef.current = -1;
      setHoveredIndex(-1);
    }
  };

  const handleTouchEnd = () => {
    isHolding.current = false;
    if (longPressTimer.current) clearTimeout(longPressTimer.current);

    if (!isBarOpen.current) {
      handlePressReact();
      triggerButtonPop();
    } else if (hoveredIndexRef.current !== -1) {
      const selectedType = REACTION_EMOJIS[hoveredIndexRef.current].type;
      haptics.light();
      handleSelectReaction(selectedType);
    } else {
      // Finger lifted without choosing: keep bar open for direct tap, unlock scroll when dismissed
      setHoveredIndex(-1);
      hoveredIndexRef.current = -1;
    }
  };

  const handleTouchCancel = () => {
    isHolding.current = false;
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    // Do not close the bar if already open (locking parent scroll must never dismiss the picker)
    setHoveredIndex(-1);
    hoveredIndexRef.current = -1;
  };

  const handleSendQuickReply = async () => {
    const trimmed = replyText.trim();
    if (!trimmed || isSendingReply) return;
    haptics.light();
    setIsSendingReply(true);
    try {
      const result = await onQuickReply?.(post, trimmed);
      if (result !== false) {
        setReplyText('');
      }
    } finally {
      setIsSendingReply(false);
    }
  };

  const getDisplayReactions = (): string[] => {
    if (post.LikeCount <= 0) return [];
    const result: string[] = [];
    if (post.TopReactions && post.TopReactions.length > 0) {
      post.TopReactions.forEach((type) => {
        const found = REACTION_EMOJIS.find((r) => r.type === type);
        if (found && !result.includes(found.emoji)) {
          result.push(found.emoji);
        }
      });
    } else if (post.UserReaction) {
      const found = REACTION_EMOJIS.find((r) => r.type === post.UserReaction);
      if (found) result.push(found.emoji);
    } else {
      result.push('❤️');
    }
    return result.slice(0, Math.min(3, post.LikeCount));
  };

  const displayReactions = getDisplayReactions();
  const canRevealAmount = post.IsExpense && (post.ShowAmountToFriends || post.IsOwner);
  const showExpensePill =
    post.IsExpense && (canRevealAmount || Boolean(post.FoodName || post.ExpenseCategoryName));

  // Locket-style single-post full-viewport layout
  if (variant === 'locket') {
    const maxFrameWidth = Math.min(windowWidth - 24, 460);
    const availablePhotoHeight = viewportHeight
      ? Math.max(250, viewportHeight - 86)
      : maxFrameWidth;
    const photoWidth = Math.min(maxFrameWidth, availablePhotoHeight);
    const photoHeight = Math.min(availablePhotoHeight, Math.round(photoWidth * 1.08));
    const webGlassStyle =
      Platform.OS === 'web' ? ({ backdropFilter: 'blur(12px)' } as any) : null;

    return (
      <View
        style={[
          styles.locketPage,
          viewportHeight ? { height: viewportHeight } : undefined,
          showReactions && styles.cardElevated,
        ]}
      >
        <View style={[styles.locketColumn, { width: photoWidth }]}>
          {/* Large Rounded Locket Snap Frame (1:1 -> 1:1.08, preserves full photo) */}
          <View
            style={[
              styles.locketPhotoFrame,
              { width: photoWidth, height: photoHeight },
            ]}
          >
            {/* Base Photo Pressable (Single-tap fullscreen / Double-tap heart) */}
            <Pressable
              onPress={handlePhotoPress}
              style={styles.locketPhotoPressable}
              accessibilityHint="Chạm để xem toàn màn hình, chạm hai lần để thả tim nhanh"
            >
              {mediaUrl ? (
                <Image
                  source={{ uri: mediaUrl }}
                  style={styles.image}
                  contentFit="cover"
                  transition={220}
                  cachePolicy="memory-disk"
                />
              ) : (
                <View style={[styles.image, styles.noImage]}>
                  <ImageOff color={colors.textMuted} size={32} />
                  <Text style={styles.noImageText}>Không có ảnh hiển thị</Text>
                </View>
              )}

              {/* Double-Tap Floating Heart Feedback */}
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
            </Pressable>

            {/* Sibling Top Overlay: Translucent Author Pill & Owner Menu */}
            <View style={styles.locketTopOverlay} pointerEvents="box-none">
              <View style={[styles.locketAuthorPill, webGlassStyle]}>
                {authorAvatar ? (
                  <Image
                    source={{ uri: authorAvatar }}
                    style={styles.locketAvatar}
                    cachePolicy="memory-disk"
                  />
                ) : (
                  <View style={[styles.locketAvatar, styles.avatarPlaceholder]}>
                    <Text style={styles.locketAvatarInitial}>
                      {authorDisplayName[0]?.toUpperCase() || 'S'}
                    </Text>
                  </View>
                )}

                <View style={styles.locketAuthorTextWrap}>
                  <View style={styles.locketAuthorLine}>
                    <Text style={styles.locketAuthorName} numberOfLines={1}>
                      {authorDisplayName}
                    </Text>
                    <Text style={styles.locketTimeText} numberOfLines={1}>
                      {formatRelativeTime(post.CreatedDate)}
                    </Text>
                  </View>

                  {post.LocationName || post.Privacy === PrivacyLevel.Private || (post.IsPinned && post.IsOwner) ? (
                    <View style={styles.locketSubLine}>
                      {post.IsPinned && post.IsOwner ? (
                        <Pin color={colors.primary} size={10} strokeWidth={2.5} />
                      ) : null}
                      {post.Privacy === PrivacyLevel.Private ? (
                        <Lock color={colors.textSecondary} size={10} />
                      ) : null}
                      {post.LocationName ? (
                        <>
                          <MapPin color={colors.primary} size={10} />
                          <Text style={styles.locketLocationText} numberOfLines={1}>
                            {post.LocationName}
                          </Text>
                        </>
                      ) : post.Privacy === PrivacyLevel.Private ? (
                        <Text style={styles.locketLocationText}>Riêng tư</Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              </View>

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

            {/* Sibling Bottom Overlay: Centered Caption Pill & Translucent Direct Reply Bar */}
            <View style={styles.locketBottomOverlay} pointerEvents="box-none">
              {post.Content ? (
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={() => setIsCaptionExpanded((v) => !v)}
                  style={[styles.locketCaptionPill, webGlassStyle]}
                >
                  <Text
                    style={styles.locketCaptionText}
                    numberOfLines={isCaptionExpanded ? 5 : 2}
                  >
                    {post.Content}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {!post.IsOwner && onQuickReply ? (
                <View style={[styles.locketReplyBar, webGlassStyle]}>
                  <TextInput
                    ref={replyInputRef}
                    value={replyText}
                    onChangeText={setReplyText}
                    onFocus={() => {
                      isReplyFocusedRef.current = true;
                      onReplyFocusChange?.(true);
                    }}
                    onBlur={() => {
                      isReplyFocusedRef.current = false;
                      onReplyFocusChange?.(false);
                    }}
                    placeholder={`Gửi tin nhắn cho ${authorDisplayName}...`}
                    placeholderTextColor="rgba(248, 250, 252, 0.78)"
                    style={styles.locketReplyInput}
                    returnKeyType="send"
                    onSubmitEditing={handleSendQuickReply}
                  />
                  <TouchableOpacity
                    onPress={handleSendQuickReply}
                    disabled={!replyText.trim() || isSendingReply}
                    style={[
                      styles.locketReplySendBtn,
                      (!replyText.trim() || isSendingReply) && styles.locketReplySendDisabled,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Gửi tin nhắn cho ${authorDisplayName}`}
                    hitSlop={touchTarget.hitSlopSm}
                  >
                    <Send
                      color={replyText.trim() ? colors.onPrimary : 'rgba(248, 250, 252, 0.7)'}
                      size={15}
                      strokeWidth={2.3}
                    />
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          </View>

          {/* Compact Reaction Footer outside photo (overflow: visible so ReactionPickerBar never clips) */}
          <View style={styles.locketFooter}>
            <ReactionPickerBar
              visible={showReactions}
              hoveredIndex={hoveredIndex}
              postReaction={post.UserReaction}
              onSelectEmoji={handleSelectReaction}
              onClose={closeBar}
              onLayoutBar={(layout) => {
                barLayout.current = layout;
              }}
            />

            <View style={styles.footerLeft}>
              <View
                style={styles.locketReactBtn}
                accessibilityRole="button"
                accessibilityLabel={currentEmoji ? `Đã thả ${currentEmoji.label}` : 'Thả biểu cảm'}
                accessibilityHint="Nhấn giữ để chọn 6 biểu cảm"
                onStartShouldSetResponder={() => true}
                onMoveShouldSetResponder={() => true}
                onResponderTerminationRequest={() => !isHolding.current && !isBarOpen.current}
                onResponderGrant={handleTouchStart}
                onResponderMove={handleTouchMove}
                onResponderRelease={handleTouchEnd}
                onResponderTerminate={handleTouchCancel}
              >
                <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                  {currentEmoji ? (
                    <View style={styles.activeEmojiBadge}>
                      <Text style={styles.activeEmojiText}>{currentEmoji.emoji}</Text>
                    </View>
                  ) : (
                    <Heart color={colors.text} size={22} strokeWidth={2} />
                  )}
                </Animated.View>
              </View>

              <TouchableOpacity
                style={styles.reactionCountContainer}
                onPress={() => {
                  haptics.light();
                  onReactionPress?.(post.Id);
                }}
                activeOpacity={post.LikeCount > 0 ? 0.6 : 1}
                disabled={post.LikeCount === 0}
                hitSlop={touchTarget.hitSlopSm}
                accessibilityRole="button"
                accessibilityLabel={`Xem ${post.LikeCount} lượt biểu cảm`}
              >
                {displayReactions.length > 0 && post.LikeCount > 0 ? (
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
                    styles.actionCount,
                    tabularNums,
                    post.UserReaction ? styles.actionCountActive : null,
                  ]}
                >
                  {post.LikeCount > 0 ? post.LikeCount : 'Thả cảm xúc'}
                </Text>
              </TouchableOpacity>
            </View>

            {showExpensePill ? (
              <View style={styles.locketFooterExpensePill}>
                <CategoryIcon name={post.ExpenseCategoryName || post.FoodName} size={13} />
                <Text style={styles.locketExpenseText} numberOfLines={1}>
                  {post.FoodName || post.ExpenseCategoryName || 'Chi tiêu'}
                  {canRevealAmount && post.Amount !== undefined && post.Amount > 0 ? (
                    <>
                      {' · '}
                      <Text style={[styles.expenseAmountText, tabularNums]}>
                        {formatCurrency(post.Amount, post.Currency)}
                      </Text>
                    </>
                  ) : null}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[commonStyles.card, styles.card, showReactions && styles.cardElevated]}>
      {/* Header: Author, Timestamp & Privacy/Group Context */}
      <View style={styles.header}>
        <View style={styles.authorRow}>
          {authorAvatar ? (
            <Image
              source={{ uri: authorAvatar }}
              style={styles.avatar}
              cachePolicy="memory-disk"
            />
          ) : (
            <View style={[styles.avatar, styles.avatarPlaceholder]}>
              <Text style={styles.avatarInitial}>
                {authorDisplayName[0]?.toUpperCase() || 'S'}
              </Text>
            </View>
          )}

          <View style={styles.authorInfo}>
            <View style={styles.nameLine}>
              <Text style={styles.authorName} numberOfLines={1}>
                {authorDisplayName}
              </Text>
              {post.IsPinned && post.IsOwner ? (
                <View style={styles.pinChip}>
                  <Pin color={colors.primary} size={11} strokeWidth={2.4} />
                  <Text style={styles.groupChipText}>Đã ghim</Text>
                </View>
              ) : null}
              {post.Privacy === PrivacyLevel.Private ? (
                <View style={styles.privacyChip}>
                  <Lock color={colors.textSecondary} size={11} />
                  <Text style={styles.privacyChipText}>Riêng tư</Text>
                </View>
              ) : post.GroupId ? (
                <View style={styles.groupChip}>
                  <Users color={colors.primary} size={11} />
                  <Text style={styles.groupChipText}>Hội nhóm</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.subHeaderRow}>
              <Text style={styles.timeText}>{formatRelativeTime(post.CreatedDate)}</Text>
              {post.LocationName ? (
                <>
                  <Text style={styles.dotSeparator}>•</Text>
                  <MapPin color={colors.textSecondary} size={11} />
                  <Text style={styles.locationText} numberOfLines={1}>
                    {post.LocationName}
                  </Text>
                </>
              ) : null}
            </View>
          </View>

          {post.IsOwner && onOwnerMenuPress ? (
            <TouchableOpacity
              style={styles.ownerMenuBtn}
              onPress={() => {
                haptics.light();
                onOwnerMenuPress(post);
              }}
              accessibilityRole="button"
              accessibilityLabel="Tùy chọn bài Snap"
              hitSlop={touchTarget.hitSlopSm}
            >
              <MoreHorizontal color={colors.textSecondary} size={20} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Snap Photo with Double-Tap Quick Heart */}
      <View style={styles.imageOuter}>
        <Pressable
          onPress={handlePhotoPress}
          style={styles.imageContainer}
          accessibilityHint="Chạm hai lần để thả tim nhanh"
        >
          {mediaUrl ? (
            <Image
              source={{ uri: mediaUrl }}
              style={styles.image}
              contentFit="cover"
              transition={220}
              cachePolicy="memory-disk"
            />
          ) : (
            <View style={[styles.image, styles.noImage]}>
              <ImageOff color={colors.textMuted} size={28} />
              <Text style={styles.noImageText}>Không có ảnh hiển thị</Text>
            </View>
          )}

          {/* Double-Tap Floating Heart Feedback */}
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
              size={84}
              strokeWidth={1.5}
            />
          </Animated.View>

          {/* Expense Pill Overlay */}
          {showExpensePill ? (
            <View style={styles.expenseBadge}>
              <CategoryIcon name={post.ExpenseCategoryName || post.FoodName} size={14} />
              <Text style={styles.expenseBadgeText} numberOfLines={1}>
                {post.FoodName || post.ExpenseCategoryName || 'Chi tiêu'}
                {canRevealAmount && post.Amount !== undefined ? (
                  <>
                    {' · '}
                    <Text style={[styles.expenseAmountText, tabularNums]}>
                      {formatCurrency(post.Amount, post.Currency)}
                    </Text>
                  </>
                ) : null}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {/* Caption */}
      {post.Content ? (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => setIsCaptionExpanded((v) => !v)}
          style={styles.contentContainer}
        >
          <Text style={styles.contentText} numberOfLines={isCaptionExpanded ? undefined : 3}>
            <Text style={styles.authorNameInCaption}>
              {post.Author?.UserName || authorDisplayName}{' '}
            </Text>
            {post.Content}
          </Text>
        </TouchableOpacity>
      ) : null}

      {/* Actions Row */}
      <View style={styles.footer}>
        <ReactionPickerBar
          visible={showReactions}
          hoveredIndex={hoveredIndex}
          postReaction={post.UserReaction}
          onSelectEmoji={handleSelectReaction}
          onClose={closeBar}
          onLayoutBar={(layout) => {
            barLayout.current = layout;
          }}
        />

        <View style={styles.footerLeft}>
          {/* Reaction Button: keep responder while holding or dragging across picker bar */}
          <View
            style={styles.actionBtn}
            accessibilityRole="button"
            accessibilityLabel={currentEmoji ? `Đã thả ${currentEmoji.label}` : 'Thả biểu cảm'}
            accessibilityHint="Nhấn giữ để chọn 6 biểu cảm"
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => !isHolding.current && !isBarOpen.current}
            onResponderGrant={handleTouchStart}
            onResponderMove={handleTouchMove}
            onResponderRelease={handleTouchEnd}
            onResponderTerminate={handleTouchCancel}
          >
            <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
              {currentEmoji ? (
                <View style={styles.activeEmojiBadge}>
                  <Text style={styles.activeEmojiText}>{currentEmoji.emoji}</Text>
                </View>
              ) : (
                <Heart color={colors.text} size={22} strokeWidth={2} />
              )}
            </Animated.View>
          </View>

          {/* Overlapping Reaction Summary */}
          <TouchableOpacity
            style={styles.reactionCountContainer}
            onPress={() => {
              haptics.light();
              onReactionPress?.(post.Id);
            }}
            activeOpacity={post.LikeCount > 0 ? 0.6 : 1}
            disabled={post.LikeCount === 0}
            hitSlop={touchTarget.hitSlopSm}
            accessibilityRole="button"
            accessibilityLabel={`Xem ${post.LikeCount} lượt biểu cảm`}
          >
            {displayReactions.length > 0 && post.LikeCount > 0 ? (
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
                styles.actionCount,
                tabularNums,
                post.UserReaction ? styles.actionCountActive : null,
              ]}
            >
              {post.LikeCount}
            </Text>
          </TouchableOpacity>

          {/* Comments Button (only rendered when wired to an active handler — no dead control) */}
          {onCommentPress ? (
            <TouchableOpacity
              style={styles.commentBtn}
              onPress={() => onCommentPress(post.Id)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`${post.CommentCount} bình luận`}
            >
              <MessageCircle color={colors.text} size={21} strokeWidth={2} />
              <Text style={[styles.actionCount, tabularNums]}>{post.CommentCount}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Instant Reply Bar */}
      {!post.IsOwner && onQuickReply ? (
        <View style={styles.replyWrapper}>
          <View style={styles.replyBar}>
            <TextInput
              value={replyText}
              onChangeText={setReplyText}
              placeholder={`Gửi tin nhắn cho ${authorDisplayName}...`}
              placeholderTextColor={colors.textMuted}
              style={styles.replyInput}
              returnKeyType="send"
              onSubmitEditing={handleSendQuickReply}
            />
            <TouchableOpacity
              onPress={handleSendQuickReply}
              disabled={!replyText.trim() || isSendingReply}
              style={[
                styles.replySendBtn,
                (!replyText.trim() || isSendingReply) && styles.replySendDisabled,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Gửi tin nhắn phản hồi cho ${authorDisplayName}`}
              hitSlop={touchTarget.hitSlopSm}
            >
              <Send
                color={replyText.trim() ? colors.onPrimary : colors.textMuted}
                size={15}
                strokeWidth={2.2}
              />
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
    </View>
  );
};

export const PostCard = memo(PostCardComponent);

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.lg,
    overflow: 'visible',
    padding: 0,
    zIndex: 1,
  },
  cardElevated: {
    zIndex: 999,
    elevation: 12,
  },
  header: {
    paddingHorizontal: spacing.base,
    paddingTop: 14,
    paddingBottom: 10,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: spacing.md,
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
  authorInfo: {
    flex: 1,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  authorName: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    flexShrink: 1,
  },
  privacyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  privacyChipText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  groupChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryTint,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  pinChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryTint,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  ownerMenuBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  groupChipText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  subHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  timeText: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 16,
  },
  dotSeparator: {
    color: colors.textMuted,
    marginHorizontal: 6,
    fontSize: 10,
  },
  locationText: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 16,
    marginLeft: 4,
    flexShrink: 1,
  },
  imageOuter: {
    paddingHorizontal: spacing.md,
  },
  imageContainer: {
    width: '100%',
    aspectRatio: 1,
    position: 'relative',
    backgroundColor: colors.background,
    borderRadius: radii.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  noImage: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceLight,
    gap: 8,
  },
  noImageText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  floatingHeart: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -42,
    marginTop: -42,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
  },
  expenseBadge: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    alignSelf: 'flex-start',
    maxWidth: '90%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.photoPill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  expenseBadgeText: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    flexShrink: 1,
  },
  expenseAmountText: {
    color: colors.primary,
    fontWeight: '800',
  },
  contentContainer: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.md,
  },
  contentText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
  authorNameInCaption: {
    fontWeight: '700',
    color: colors.text,
  },
  footer: {
    position: 'relative',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: 6,
    paddingBottom: 8,
    zIndex: 100,
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeEmojiBadge: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeEmojiText: {
    fontSize: 20,
  },
  reactionCountContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 4,
    marginRight: 10,
  },
  reactionStack: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 4,
  },
  reactionBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  reactionBadgeText: {
    fontSize: 10,
    lineHeight: 12,
  },
  actionCount: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 5,
  },
  actionCountActive: {
    color: colors.text,
    fontWeight: '700',
  },
  commentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 10,
  },
  replyWrapper: {
    paddingHorizontal: spacing.base,
    paddingBottom: 14,
  },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 14,
    paddingRight: 6,
    height: 44,
  },
  replyInput: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    paddingVertical: 8,
  },
  replySendBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  replySendDisabled: {
    backgroundColor: 'transparent',
  },

  // Locket Single-Post Full-Viewport Styles
  locketPage: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    overflow: 'visible',
    zIndex: 1,
  },
  locketColumn: {
    alignItems: 'center',
    overflow: 'visible',
  },
  locketPhotoFrame: {
    borderRadius: 32,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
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
  locketTopOverlay: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  locketAuthorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '82%',
    backgroundColor: 'rgba(12, 12, 15, 0.48)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: radii.pill,
    paddingVertical: 5,
    paddingLeft: 6,
    paddingRight: 12,
  },
  locketAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  locketAvatarInitial: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  locketAuthorTextWrap: {
    flexShrink: 1,
  },
  locketAuthorLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  locketAuthorName: {
    color: colors.text,
    fontSize: 13.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  locketTimeText: {
    color: 'rgba(248, 250, 252, 0.78)',
    fontSize: 11.5,
    fontWeight: '600',
  },
  locketSubLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  locketLocationText: {
    color: 'rgba(248, 250, 252, 0.82)',
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  locketOwnerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(12, 12, 15, 0.48)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locketBottomOverlay: {
    position: 'absolute',
    bottom: 14,
    left: 14,
    right: 14,
    gap: 8,
  },
  locketFooterExpensePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '58%',
    flexShrink: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  locketExpenseText: {
    color: colors.text,
    fontSize: 12.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  locketCaptionPill: {
    alignSelf: 'center',
    maxWidth: '94%',
    backgroundColor: 'rgba(12, 12, 15, 0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  locketCaptionText: {
    color: colors.text,
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  locketReplyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(12, 12, 15, 0.48)',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    paddingLeft: 16,
    paddingRight: 6,
    height: 46,
  },
  locketReplyInput: {
    flex: 1,
    color: colors.text,
    fontSize: 13.5,
    fontWeight: '500',
    paddingVertical: 8,
  },
  locketReplySendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locketReplySendDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  locketFooter: {
    position: 'relative',
    width: '100%',
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginTop: 6,
    overflow: 'visible',
    zIndex: 100,
  },
  locketReactBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
});
