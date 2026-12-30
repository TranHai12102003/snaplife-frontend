import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Plus } from 'lucide-react-native';
import { colors, radii, spacing, tabularNums } from '../../theme';
import { ExpenseCategoryVModel } from '../../types/expense.types';
import { formatNumericInput } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';
import { CategoryIcon } from '../common/CategoryIcon';

const QUICK_AMOUNTS = [
  { label: '+10k', value: 10_000 },
  { label: '+25k', value: 25_000 },
  { label: '+50k', value: 50_000 },
  { label: '+100k', value: 100_000 },
];

export interface ExpenseFieldsFormProps {
  amountRaw: string;
  onChangeAmountRaw: (next: string) => void;
  foodName: string;
  onChangeFoodName: (next: string) => void;
  categories: ExpenseCategoryVModel[];
  selectedCategoryId: number | null;
  onSelectCategoryId: (id: number) => void;
  onPressAddCategory?: () => void;
  foodPlaceholder?: string;
}

/**
 * Shared personal expense fields (VND amount + quick-add chips + food name + categories)
 * used by both SnapCameraScreen and EditPostModal.
 */
export const ExpenseFieldsForm: React.FC<ExpenseFieldsFormProps> = ({
  amountRaw,
  onChangeAmountRaw,
  foodName,
  onChangeFoodName,
  categories,
  selectedCategoryId,
  onSelectCategoryId,
  onPressAddCategory,
  foodPlaceholder = 'Ví dụ: Phở bò tái lăn, Trà sen vàng...',
}) => {
  const parsedAmount = amountRaw ? parseInt(amountRaw, 10) : 0;

  const handleAddQuickAmount = (delta: number) => {
    const next = (parsedAmount || 0) + delta;
    onChangeAmountRaw(String(next));
  };

  return (
    <View>
      <Text style={styles.label}>Số tiền (VND)</Text>
      <View style={styles.amountInputWrap}>
        <TextInput
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          value={formatNumericInput(amountRaw)}
          onChangeText={(text) => onChangeAmountRaw(text.replace(/[^0-9]/g, ''))}
          keyboardType="numeric"
          style={[styles.amountInput, tabularNums]}
        />
        <Text style={styles.currencySuffix}>VND</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.quickAmountsScroll}
        contentContainerStyle={styles.quickAmountsContent}
      >
        {QUICK_AMOUNTS.map((chip) => (
          <TouchableOpacity
            key={chip.label}
            style={styles.quickChip}
            onPress={() => handleAddQuickAmount(chip.value)}
            accessibilityRole="button"
            accessibilityLabel={`Cộng ${chip.label} đồng`}
          >
            <Text style={[styles.quickChipText, tabularNums]}>{chip.label}</Text>
          </TouchableOpacity>
        ))}
        {parsedAmount > 0 ? (
          <TouchableOpacity
            style={[styles.quickChip, styles.quickChipClear]}
            onPress={() => onChangeAmountRaw('')}
            accessibilityRole="button"
            accessibilityLabel="Xóa số tiền"
          >
            <Text style={styles.quickChipClearText}>Xóa</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>

      <Text style={styles.label}>Tên món / Nội dung</Text>
      <TextInput
        placeholder={foodPlaceholder}
        placeholderTextColor={colors.textMuted}
        value={foodName}
        onChangeText={onChangeFoodName}
        style={styles.textInput}
      />

      <Text style={styles.label}>Danh mục</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.categoriesScroll}
        contentContainerStyle={styles.categoriesContent}
      >
        {Array.isArray(categories) &&
          categories.map((cat) => {
            const isSelected = selectedCategoryId === cat.Id;
            return (
              <TouchableOpacity
                key={cat.Id}
                style={[styles.categoryPill, isSelected && styles.categoryPillSelected]}
                onPress={() => onSelectCategoryId(cat.Id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
              >
                <CategoryIcon
                  name={cat.Name}
                  color={isSelected ? colors.primary : undefined}
                  size={15}
                />
                <Text
                  style={[
                    styles.categoryPillText,
                    isSelected && styles.categoryPillTextSelected,
                  ]}
                >
                  {cat.Name}
                </Text>
              </TouchableOpacity>
            );
          })}

        {onPressAddCategory ? (
          <TouchableOpacity
            style={styles.addCategoryPill}
            onPress={() => {
              haptics.light();
              onPressAddCategory();
            }}
            accessibilityRole="button"
            accessibilityLabel="Tạo danh mục chi tiêu mới"
          >
            <Plus color={colors.primary} size={15} strokeWidth={2.4} />
            <Text style={styles.addCategoryText}>Mới</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  amountInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 16,
    height: 54,
    marginBottom: 10,
  },
  amountInput: {
    flex: 1,
    color: colors.primary,
    fontSize: 24,
    fontWeight: '800',
  },
  currencySuffix: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
  },
  quickAmountsScroll: {
    marginBottom: spacing.base,
  },
  quickAmountsContent: {
    gap: spacing.sm,
  },
  quickChip: {
    paddingHorizontal: 14,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickChipText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  quickChipClear: {
    backgroundColor: colors.oweBg,
    borderColor: colors.errorBorder,
  },
  quickChipClearText: {
    color: colors.owe,
    fontSize: 13,
    fontWeight: '700',
  },
  textInput: {
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    height: 46,
    color: colors.text,
    fontSize: 14,
    marginBottom: spacing.base,
  },
  categoriesScroll: {
    marginBottom: spacing.base,
  },
  categoriesContent: {
    gap: spacing.sm,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceLight,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryPillSelected: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  categoryPillText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  categoryPillTextSelected: {
    color: colors.primary,
    fontWeight: '700',
  },
  addCategoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
  },
  addCategoryText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
});
