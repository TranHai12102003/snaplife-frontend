import React from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Edit3, Pin, Trash2 } from 'lucide-react-native';
import { colors, radii, spacing } from '../../theme';
import { PostDetailVModel } from '../../types/post.types';

export interface PostOwnerActionSheetProps {
  visible: boolean;
  post: PostDetailVModel | null;
  onClose: () => void;
  onTogglePin: (post: PostDetailVModel) => void;
  onEdit: (post: PostDetailVModel) => void;
  onDelete: (post: PostDetailVModel) => void;
}

export const PostOwnerActionSheet: React.FC<PostOwnerActionSheetProps> = ({
  visible,
  post,
  onClose,
  onTogglePin,
  onEdit,
  onDelete,
}) => {
  return (
    <Modal
      visible={visible && post !== null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.dismiss} onPress={onClose} />
        <View style={styles.card}>
          <Text style={styles.title}>Tùy chọn bài Snap</Text>

          <TouchableOpacity
            style={styles.row}
            onPress={() => post && onTogglePin(post)}
            accessibilityRole="button"
          >
            <Pin color={colors.primary} size={20} />
            <Text style={styles.rowText}>
              {post?.IsPinned ? 'Bỏ ghim khỏi trang cá nhân' : 'Ghim lên trang cá nhân'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.row}
            onPress={() => {
              if (!post) return;
              onClose();
              onEdit(post);
            }}
            accessibilityRole="button"
          >
            <Edit3 color={colors.text} size={20} />
            <Text style={styles.rowText}>Chỉnh sửa nội dung & chi tiêu</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.row}
            onPress={() => post && onDelete(post)}
            accessibilityRole="button"
          >
            <Trash2 color={colors.owe} size={20} />
            <Text style={[styles.rowText, { color: colors.owe }]}>Xóa bài Snap</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancel}
            onPress={onClose}
            accessibilityRole="button"
          >
            <Text style={styles.cancelText}>Đóng</Text>
          </TouchableOpacity>
        </View>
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
  dismiss: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  card: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    paddingBottom: 28,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  title: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 50,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  cancel: {
    marginTop: 10,
    minHeight: 46,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
});
