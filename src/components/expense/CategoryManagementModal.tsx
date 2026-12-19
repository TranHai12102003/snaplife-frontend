import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Pressable,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { X, Plus, Trash2, Lock, Tag } from 'lucide-react-native';
import { colors, commonStyles, radii, spacing, touchTarget, typography } from '../../theme';
import { expenseApi } from '../../api/expenseApi';
import { useExpenseStore } from '../../stores/useExpenseStore';
import { ExpenseCategoryVModel } from '../../types/expense.types';
import { CategoryIcon, getCategoryVisual } from '../common/CategoryIcon';
import { haptics } from '../../utils/haptics';

interface CategoryManagementModalProps {
  visible: boolean;
  onClose: () => void;
  onPressCreate: () => void;
  onCategoriesChanged?: () => void;
}

export const CategoryManagementModal: React.FC<CategoryManagementModalProps> = ({
  visible,
  onClose,
  onPressCreate,
  onCategoriesChanged,
}) => {
  const categories = useExpenseStore((state) => state.categories);
  const isLoadingCategories = useExpenseStore((state) => state.isLoadingCategories);
  const fetchCategories = useExpenseStore((state) => state.fetchCategories);

  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (visible) {
      setErrorMsg('');
      fetchCategories();
    }
  }, [visible, fetchCategories]);

  const customCategories = categories.filter((c) => !c.IsDefault && c.CanDelete);
  const defaultCategories = categories.filter((c) => c.IsDefault || !c.CanDelete);

  const executeDelete = async (category: ExpenseCategoryVModel) => {
    setErrorMsg('');
    setDeletingId(category.Id);
    try {
      const res = await expenseApi.deleteCategory(category.Id);
      if (res.IsSuccess) {
        haptics.success();
        await fetchCategories();
        onCategoriesChanged?.();
      } else {
        setErrorMsg(res.Message || 'Không thể xóa danh mục này.');
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { Message?: string } }; message?: string };
      setErrorMsg(err?.response?.data?.Message || err?.message || 'Lỗi khi xóa danh mục.');
    } finally {
      setDeletingId(null);
    }
  };

  const confirmDelete = (category: ExpenseCategoryVModel) => {
    haptics.medium();
    const message = `Xóa danh mục "${category.Name}"? Các Snap chi tiêu cũ đã gắn danh mục này vẫn được giữ lại.`;

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(message)) {
        executeDelete(category);
      }
      return;
    }

    Alert.alert('Xóa danh mục', message, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: () => executeDelete(category),
      },
    ]);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissArea} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Tag color={colors.primary} size={18} />
              <Text style={typography.h3}>Danh mục chi tiêu</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng quản lý danh mục"
              hitSlop={touchTarget.hitSlopSm}
            >
              <X color={colors.textSecondary} size={20} />
            </TouchableOpacity>
          </View>

          {errorMsg ? (
            <View style={commonStyles.errorBanner}>
              <Text style={commonStyles.errorBannerText}>{errorMsg}</Text>
            </View>
          ) : null}

          {/* Quick Create CTA */}
          <TouchableOpacity
            onPress={() => {
              haptics.light();
              onPressCreate();
            }}
            style={styles.createBtn}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Tạo danh mục cá nhân mới"
          >
            <Plus color={colors.onPrimary} size={18} strokeWidth={2.5} />
            <Text style={styles.createBtnText}>Tạo danh mục cá nhân mới</Text>
          </TouchableOpacity>

          {isLoadingCategories && categories.length === 0 ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={colors.primary} size="small" />
              <Text style={styles.loadingText}>Đang tải danh mục...</Text>
            </View>
          ) : (
            <ScrollView
              style={styles.listScroll}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Custom Categories */}
              <Text style={styles.groupLabel}>
                Danh mục của bạn ({customCategories.length})
              </Text>

              {customCategories.length > 0 ? (
                customCategories.map((cat) => {
                  const visual = getCategoryVisual(cat.Name, cat.Color);
                  const isDeleting = deletingId === cat.Id;
                  return (
                    <View key={cat.Id} style={styles.row}>
                      <View
                        style={[
                          styles.iconBox,
                          { backgroundColor: `${visual.color}24`, borderColor: `${visual.color}55` },
                        ]}
                      >
                        <CategoryIcon name={cat.Name} color={visual.color} size={16} />
                      </View>
                      <Text style={styles.catName} numberOfLines={1}>
                        {cat.Name}
                      </Text>
                      <TouchableOpacity
                        onPress={() => confirmDelete(cat)}
                        disabled={isDeleting || deletingId !== null}
                        style={styles.deleteBtn}
                        accessibilityRole="button"
                        accessibilityLabel={`Xóa danh mục ${cat.Name}`}
                        hitSlop={touchTarget.hitSlopSm}
                      >
                        {isDeleting ? (
                          <ActivityIndicator color={colors.error} size="small" />
                        ) : (
                          <Trash2 color={colors.error} size={18} />
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })
              ) : (
                <View style={styles.emptyCustomBox}>
                  <Text style={styles.emptyCustomText}>
                    Bạn chưa tạo danh mục riêng nào. Bấm nút phía trên để thêm (VD: Ăn vặt, Xem phim, Thể thao...).
                  </Text>
                </View>
              )}

              {/* System Default Categories */}
              <Text style={[styles.groupLabel, { marginTop: spacing.base }]}>
                Danh mục mặc định ({defaultCategories.length})
              </Text>

              {defaultCategories.map((cat) => {
                const visual = getCategoryVisual(cat.Name, cat.Color);
                return (
                  <View key={cat.Id} style={styles.row}>
                    <View
                      style={[
                        styles.iconBox,
                        { backgroundColor: `${visual.color}24`, borderColor: `${visual.color}55` },
                      ]}
                    >
                      <CategoryIcon name={cat.Name} color={visual.color} size={16} />
                    </View>
                    <Text style={styles.catName} numberOfLines={1}>
                      {cat.Name}
                    </Text>
                    <View style={styles.lockBadge}>
                      <Lock color={colors.textMuted} size={12} />
                      <Text style={styles.lockText}>Mặc định</Text>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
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
    maxHeight: '82%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.borderStrong,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    marginBottom: spacing.base,
  },
  createBtnText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  loadingBox: {
    paddingVertical: spacing.xxl,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  listScroll: {
    flexGrow: 0,
  },
  listContent: {
    paddingBottom: spacing.md,
  },
  groupLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
    borderWidth: 1,
  },
  catName: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    marginRight: 8,
  },
  deleteBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.oweBg,
  },
  lockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  lockText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  emptyCustomBox: {
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  emptyCustomText: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
});
