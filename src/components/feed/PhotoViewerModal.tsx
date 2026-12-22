import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Animated,
  PanResponder,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { X, MapPin } from 'lucide-react-native';
import { PostDetailVModel } from '../../types/post.types';
import { colors, radii, spacing, tabularNums, touchTarget } from '../../theme';
import { formatCurrency, formatRelativeTime, getFullMediaUrl } from '../../utils/formatters';
import { CategoryIcon } from '../common/CategoryIcon';
import { haptics } from '../../utils/haptics';

interface PhotoViewerModalProps {
  visible: boolean;
  post: PostDetailVModel | null;
  onClose: () => void;
}

export const PhotoViewerModal: React.FC<PhotoViewerModalProps> = ({
  visible,
  post,
  onClose,
}) => {
  const translateY = useRef(new Animated.Value(0)).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (visible) {
      translateY.setValue(0);
    }
  }, [visible, translateY]);

  const dismiss = () => {
    Animated.timing(translateY, {
      toValue: 320,
      duration: 160,
      useNativeDriver: true,
    }).start(() => onCloseRef.current());
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_evt, g) =>
        Math.abs(g.dy) > 10 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_evt, g) => {
        translateY.setValue(g.dy);
      },
      onPanResponderRelease: (_evt, g) => {
        if (Math.abs(g.dy) > 100 || Math.abs(g.vy) > 0.8) {
          haptics.light();
          dismiss();
        } else {
          Animated.spring(translateY, {
            toValue: 0,
            friction: 7,
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;

  if (!post) return null;

  const mediaUrl = post.Medias?.[0]?.FileUrl
    ? getFullMediaUrl(post.Medias[0].FileUrl, 'full')
    : null;
  const authorAvatar = post.Author?.AvatarUrl
    ? getFullMediaUrl(post.Author.AvatarUrl, 'avatar')
    : null;
  const authorName = post.Author?.FullName || post.Author?.UserName || 'Snap Friend';
  const canRevealAmount = post.IsExpense && (post.ShowAmountToFriends || post.IsOwner);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root}>
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          {/* Top Bar */}
          <View style={styles.topBar}>
            <View style={styles.authorRow}>
              {authorAvatar ? (
                <Image source={{ uri: authorAvatar }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Text style={styles.avatarInitial}>{authorName[0]?.toUpperCase() || 'S'}</Text>
                </View>
              )}
              <View>
                <Text style={styles.authorName}>{authorName}</Text>
                <Text style={styles.timeText}>{formatRelativeTime(post.CreatedDate)}</Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng xem ảnh toàn màn hình"
              hitSlop={touchTarget.hitSlopSm}
            >
              <X color={colors.text} size={24} />
            </TouchableOpacity>
          </View>

          {/* Draggable Full-Screen Image */}
          <Animated.View
            {...panResponder.panHandlers}
            style={[styles.imageStage, { transform: [{ translateY }] }]}
          >
            {mediaUrl ? (
              <Image
                source={{ uri: mediaUrl }}
                style={styles.fullImage}
                contentFit="contain"
                cachePolicy="memory-disk"
              />
            ) : null}
          </Animated.View>

          {/* Bottom Metadata Overlay */}
          <View style={styles.bottomBar}>
            {post.IsExpense && (canRevealAmount || post.FoodName || post.ExpenseCategoryName) ? (
              <View style={styles.expensePill}>
                <CategoryIcon name={post.ExpenseCategoryName || post.FoodName} size={15} />
                <Text style={styles.expenseText}>
                  {post.FoodName || post.ExpenseCategoryName || 'Chi tiêu'}
                  {canRevealAmount && post.Amount !== undefined ? (
                    <>
                      {' · '}
                      <Text style={[styles.expenseAmount, tabularNums]}>
                        {formatCurrency(post.Amount, post.Currency)}
                      </Text>
                    </>
                  ) : null}
                </Text>
              </View>
            ) : null}

            {post.LocationName ? (
              <View style={styles.locationRow}>
                <MapPin color={colors.textSecondary} size={14} />
                <Text style={styles.locationText}>{post.LocationName}</Text>
              </View>
            ) : null}

            {post.Content ? <Text style={styles.captionText}>{post.Content}</Text> : null}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  safeArea: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.base,
    paddingVertical: 10,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  avatarFallback: {
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '800',
  },
  authorName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  timeText: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  bottomBar: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.base,
    gap: 8,
  },
  expensePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 7,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.pill,
  },
  expenseText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  expenseAmount: {
    color: colors.primary,
    fontWeight: '800',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  locationText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  captionText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
});
