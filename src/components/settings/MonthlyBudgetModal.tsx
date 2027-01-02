import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Pressable,
} from 'react-native';
import { X, Wallet, Trash2 } from 'lucide-react-native';
import {
  colors,
  commonStyles,
  radii,
  spacing,
  tabularNums,
  touchTarget,
  typography,
} from '../../theme';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { formatCompactCurrency, formatNumericInput } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';
import { snapToast } from '../../utils/snapToast';

interface MonthlyBudgetModalProps {
  visible: boolean;
  onClose: () => void;
}

const BUDGET_PRESETS = [2_000_000, 3_000_000, 5_000_000, 10_000_000];

export const MonthlyBudgetModal: React.FC<MonthlyBudgetModalProps> = ({ visible, onClose }) => {
  const monthlyExpenseBudget = useSettingsStore((s) => s.monthlyExpenseBudget);
  const isUpdatingRemote = useSettingsStore((s) => s.isUpdatingRemote);
  const updateRemoteSettings = useSettingsStore((s) => s.updateRemoteSettings);

  const [rawDigits, setRawDigits] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (visible) {
      setRawDigits(
        monthlyExpenseBudget && monthlyExpenseBudget > 0
          ? String(Math.round(monthlyExpenseBudget))
          : ''
      );
      setErrorMsg('');
    }
  }, [visible, monthlyExpenseBudget]);

  const handleTextChange = (text: string) => {
    const digits = text.replace(/[^0-9]/g, '');
    setRawDigits(digits);
    if (errorMsg) setErrorMsg('');
  };

  const handleSave = async () => {
    setErrorMsg('');
    const numericValue = rawDigits ? parseInt(rawDigits, 10) : 0;
    if (!numericValue || numericValue <= 0) {
      setErrorMsg('Vui lòng nhập hạn mức lớn hơn 0 ₫ (hoặc bấm Tắt hạn mức).');
      return;
    }

    const res = await updateRemoteSettings({ MonthlyExpenseBudget: numericValue });
    if (res.ok) {
      haptics.success();
      snapToast.success('Đã lưu hạn mức ngân sách tháng');
      onClose();
    } else {
      setErrorMsg(res.message || 'Không thể lưu hạn mức.');
    }
  };

  const handleClearBudget = async () => {
    setErrorMsg('');
    const res = await updateRemoteSettings({ ClearMonthlyExpenseBudget: true });
    if (res.ok) {
      haptics.light();
      snapToast.info('Đã tắt hạn mức ngân sách tháng');
      onClose();
    } else {
      setErrorMsg(res.message || 'Không thể tắt hạn mức.');
    }
  };

  const parsedValue = rawDigits ? parseInt(rawDigits, 10) : 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
      >
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.dragHandleWrap}>
            <View style={styles.dragHandle} />
          </View>

          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Wallet color={colors.primary} size={19} />
              <Text style={typography.h3}>Hạn mức ngân sách tháng</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng thiết lập hạn mức"
              hitSlop={touchTarget.hitSlopSm}
            >
              <X color={colors.textSecondary} size={20} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <Text style={styles.helperText}>
              Đặt mục tiêu chi tiêu hàng tháng để theo dõi thanh tiến độ trên tab Chi tiêu (cảnh báo vàng từ 80% và cảnh báo đỏ khi chạm 100%).
            </Text>

            {errorMsg ? (
              <View style={commonStyles.errorBanner}>
                <Text style={commonStyles.errorBannerText}>{errorMsg}</Text>
              </View>
            ) : null}

            <Input
              label="Số tiền mục tiêu mỗi tháng (VND)"
              placeholder="Ví dụ: 5.000.000"
              value={formatNumericInput(rawDigits)}
              onChangeText={handleTextChange}
              keyboardType="numeric"
              style={tabularNums}
              rightIcon={<Text style={styles.currencySuffix}>₫</Text>}
            />

            <Text style={styles.presetLabel}>Chọn nhanh</Text>
            <View style={styles.presetRow}>
              {BUDGET_PRESETS.map((preset) => {
                const selected = parsedValue === preset;
                return (
                  <TouchableOpacity
                    key={preset}
                    style={[styles.presetChip, selected && styles.presetChipActive]}
                    onPress={() => {
                      haptics.selection();
                      setRawDigits(String(preset));
                      setErrorMsg('');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Chọn hạn mức ${formatCompactCurrency(preset)}`}
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.presetChipText,
                        tabularNums,
                        selected && styles.presetChipTextActive,
                      ]}
                    >
                      {formatCompactCurrency(preset)} ₫
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Button
              title="Lưu hạn mức"
              onPress={handleSave}
              isLoading={isUpdatingRemote}
              size="large"
              style={{ marginTop: 8 }}
            />

            {monthlyExpenseBudget && monthlyExpenseBudget > 0 ? (
              <TouchableOpacity
                style={styles.clearBtn}
                disabled={isUpdatingRemote}
                onPress={handleClearBudget}
                accessibilityRole="button"
                accessibilityLabel="Tắt hạn mức ngân sách tháng"
              >
                <Trash2 color={colors.error} size={16} />
                <Text style={styles.clearBtnText}>Tắt hạn mức ngân sách</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  dismissArea: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    maxHeight: '88%',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  dragHandleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: spacing.lg,
    paddingBottom: 32,
  },
  helperText: {
    ...typography.bodyMuted,
    fontSize: 13,
    marginBottom: spacing.base,
  },
  currencySuffix: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '800',
  },
  presetLabel: {
    color: colors.textSecondary,
    fontSize: 12.5,
    fontWeight: '600',
    marginBottom: 8,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: spacing.base,
  },
  presetChip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  presetChipText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  presetChipTextActive: {
    color: colors.primary,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: touchTarget.minSize,
    marginTop: 12,
  },
  clearBtnText: {
    color: colors.error,
    fontSize: 14,
    fontWeight: '700',
  },
});
