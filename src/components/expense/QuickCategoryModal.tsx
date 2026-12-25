import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Pressable,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { X, Check } from 'lucide-react-native';
import { colors, commonStyles, radii, spacing, touchTarget, typography } from '../../theme';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { expenseApi } from '../../api/expenseApi';
import { useExpenseStore } from '../../stores/useExpenseStore';
import { haptics } from '../../utils/haptics';

interface QuickCategoryModalProps {
  visible: boolean;
  onClose: () => void;
  onCreated?: (createdName: string) => void;
}

const COLOR_SWATCHES = [
  colors.categories.breakfast,
  colors.categories.lunch,
  colors.categories.dinner,
  colors.categories.coffee,
  colors.categories.groceries,
  colors.categories.transport,
  colors.categories.shopping,
];

export const QuickCategoryModal: React.FC<QuickCategoryModalProps> = ({
  visible,
  onClose,
  onCreated,
}) => {
  const fetchCategories = useExpenseStore((state) => state.fetchCategories);
  const [name, setName] = useState('');
  const [selectedColor, setSelectedColor] = useState<string>(COLOR_SWATCHES[0]);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (visible) {
      setName('');
      setSelectedColor(COLOR_SWATCHES[0]);
      setErrorMsg('');
    }
  }, [visible]);

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg('Vui lòng nhập tên danh mục.');
      return;
    }

    setErrorMsg('');
    setIsSaving(true);
    try {
      const res = await expenseApi.createCategory({
        Name: trimmed,
        Color: selectedColor,
      });
      if (res.IsSuccess) {
        haptics.success();
        await fetchCategories();
        onCreated?.(trimmed);
        onClose();
      } else {
        setErrorMsg(res.Message || 'Không thể tạo danh mục mới.');
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { Message?: string } }; message?: string };
      setErrorMsg(err?.response?.data?.Message || err?.message || 'Lỗi khi tạo danh mục.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
      >
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={typography.h3}>Thêm danh mục mới</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng thêm danh mục"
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

          <Input
            label="Tên danh mục"
            placeholder="Ví dụ: Ăn vặt, Xem phim, Thể thao..."
            value={name}
            onChangeText={(t) => {
              setName(t);
              if (errorMsg) setErrorMsg('');
            }}
            maxLength={40}
            autoFocus
          />

          <Text style={styles.colorLabel}>Chọn màu hiển thị</Text>
          <View style={styles.swatchRow}>
            {COLOR_SWATCHES.map((swatch) => {
              const active = selectedColor === swatch;
              return (
                <TouchableOpacity
                  key={swatch}
                  onPress={() => {
                    haptics.selection();
                    setSelectedColor(swatch);
                  }}
                  style={[
                    styles.swatch,
                    { backgroundColor: swatch },
                    active && styles.swatchActive,
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                >
                  {active ? <Check color={colors.onPrimary} size={16} strokeWidth={3} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>

          <Button
            title="Tạo danh mục"
            onPress={handleCreate}
            isLoading={isSaving}
            size="medium"
            style={{ marginTop: 18 }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  dismissArea: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.base,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  colorLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  swatchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchActive: {
    borderWidth: 2.5,
    borderColor: colors.text,
    transform: [{ scale: 1.08 }],
  },
});
