import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, MapPin } from 'lucide-react-native';
import { PostDetailVModel } from '../../types/post.types';
import { colors, spacing, touchTarget } from '../../theme';
import { formatRelativeTime, getFullMediaUrl } from '../../utils/formatters';
import { Avatar } from '../common/Avatar';
import { ZoomableImage } from '../common/ZoomableImage';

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
  if (!post) return null;

  const mediaUrl = post.Medias?.[0]?.FileUrl
    ? getFullMediaUrl(post.Medias[0].FileUrl, 'full')
    : null;
  const authorName = post.Author?.FullName || post.Author?.UserName || 'Snap Friend';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root}>
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          {/* Top Bar */}
          <View style={styles.topBar}>
            <View style={styles.authorRow}>
              <Avatar uri={post.Author?.AvatarUrl} name={authorName} size={36} />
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

          {/* Zoomable Full-Screen Image (Pinch 1x-4x, Pan, Double-Tap, Swipe to Dismiss at 1x) */}
          <View style={styles.imageStage}>
            {mediaUrl ? <ZoomableImage uri={mediaUrl} onSwipeDismiss={onClose} /> : null}
          </View>

          {/* Bottom Metadata Overlay */}
          <View style={styles.bottomBar}>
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
    zIndex: 10,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  bottomBar: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.base,
    gap: 8,
    zIndex: 10,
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
