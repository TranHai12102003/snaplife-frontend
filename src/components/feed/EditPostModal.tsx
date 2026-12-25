import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Switch,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Animated,
} from 'react-native';
import { X } from 'lucide-react-native';
import {
  colors,
  commonStyles,
  radii,
  spacing,
  tabularNums,
  touchTarget,
  typography,
} from '../../theme';
import { Button } from '../common/Button';
import { CategoryIcon } from '../common/CategoryIcon';
import { LocationPickerInput } from '../common/LocationPickerInput';
import { AudiencePickerStrip } from './AudiencePickerStrip';
import { PostDetailVModel, PrivacyLevel } from '../../types/post.types';
import { postApi } from '../../api/postApi';
import { useExpenseStore } from '../../stores/useExpenseStore';
import { formatNumericInput } from '../../utils/formatters';
import {
  CAPTION_EFFECTIVE_FONT_SIZE,
  DEFAULT_CAPTION_MAX_WIDTH,
  fitCaptionToSingleLine,
} from '../../utils/captionWidth';
import { haptics } from '../../utils/haptics';

interface EditPostModalProps {
  visible: boolean;
  post: PostDetailVModel | null;
  onClose: () => void;
  onSaved: (updated: PostDetailVModel) => void;
}

const QUICK_AMOUNTS = [
  { label: '+10k', value: 10_000 },
  { label: '+25k', value: 25_000 },
  { label: '+50k', value: 50_000 },
  { label: '+100k', value: 100_000 },
];

export const EditPostModal: React.FC<EditPostModalProps> = ({
  visible,
  post,
  onClose,
  onSaved,
}) => {
  const categories = useExpenseStore((state) => state.categories);
  const fetchCategories = useExpenseStore((state) => state.fetchCategories);

  const [content, setContent] = useState('');
  const [locationName, setLocationName] = useState('');
  const [latitude, setLatitude] = useState<number | undefined>(undefined);
  const [longitude, setLongitude] = useState<number | undefined>(undefined);
  const [privacy, setPrivacy] = useState<PrivacyLevel>(PrivacyLevel.Friends);
  const [recipientUserIds, setRecipientUserIds] = useState<string[]>([]);
  const [isExpense, setIsExpense] = useState(false);
  const [amountRaw, setAmountRaw] = useState('');
  const [foodName, setFoodName] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [captionLimitWarning, setCaptionLimitWarning] = useState(false);

  const captionShakeX = useRef(new Animated.Value(0)).current;
  const warningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
    };
  }, []);

  const triggerCaptionLimitShake = () => {
    haptics.medium();
    setCaptionLimitWarning(true);
    if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
    warningTimerRef.current = setTimeout(() => setCaptionLimitWarning(false), 260);

    captionShakeX.stopAnimation();
    captionShakeX.setValue(0);
    Animated.sequence([
      Animated.timing(captionShakeX, { toValue: -7, duration: 42, useNativeDriver: true }),
      Animated.timing(captionShakeX, { toValue: 7, duration: 42, useNativeDriver: true }),
      Animated.timing(captionShakeX, { toValue: -5, duration: 40, useNativeDriver: true }),
      Animated.timing(captionShakeX, { toValue: 5, duration: 40, useNativeDriver: true }),
      Animated.timing(captionShakeX, { toValue: 0, duration: 46, useNativeDriver: true }),
    ]).start();
  };

  const handleCaptionChange = (raw: string) => {
    const { text, exceeded } = fitCaptionToSingleLine(
      raw,
      DEFAULT_CAPTION_MAX_WIDTH,
      CAPTION_EFFECTIVE_FONT_SIZE
    );
    if (exceeded) {
      triggerCaptionLimitShake();
    }
    setContent(text);
  };

  useEffect(() => {
    if (visible) {
      if (categories.length === 0) fetchCategories();
      if (post) {
        setContent(
          fitCaptionToSingleLine(
            post.Content || '',
            DEFAULT_CAPTION_MAX_WIDTH,
            CAPTION_EFFECTIVE_FONT_SIZE
          ).text
        );
        setLocationName(post.LocationName || '');
        setLatitude(post.Latitude);
        setLongitude(post.Longitude);
        setPrivacy(post.Privacy ?? PrivacyLevel.Friends);
        setRecipientUserIds(
          Array.isArray(post.RecipientUserIds) ? post.RecipientUserIds : []
        );
        setIsExpense(Boolean(post.IsExpense));
        setAmountRaw(post.Amount ? String(Math.round(post.Amount)) : '');
        setFoodName(post.FoodName || '');
        setSelectedCategoryId(post.ExpenseCategoryId ?? null);
        setErrorMsg('');
      }
    }
  }, [visible, post, categories.length, fetchCategories]);

  const parsedAmount = amountRaw ? parseInt(amountRaw, 10) : 0;

  const handleSave = async () => {
    if (!post) return;
    if (privacy === PrivacyLevel.SpecificFriends && recipientUserIds.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất một người bạn để chia sẻ.');
      return;
    }

    setErrorMsg('');
    setIsSaving(true);

    try {
      const finalAmount = isExpense && parsedAmount > 0 ? parsedAmount : undefined;
      const trimmedLocation = locationName.trim() || undefined;
      const finalLat = trimmedLocation ? latitude : undefined;
      const finalLng = trimmedLocation ? longitude : undefined;
      const trimmedCaption = fitCaptionToSingleLine(
        content,
        DEFAULT_CAPTION_MAX_WIDTH,
        CAPTION_EFFECTIVE_FONT_SIZE
      ).text.trim();
      const nextRecipients =
        privacy === PrivacyLevel.SpecificFriends ? recipientUserIds : undefined;

      const res = await postApi.updatePost(post.Id, {
        Content: trimmedCaption || undefined,
        LocationName: trimmedLocation,
        Latitude: finalLat,
        Longitude: finalLng,
        Privacy: privacy,
        RecipientUserIds: nextRecipients,
        IsPinned: post.IsPinned,
        IsExpense: isExpense,
        Amount: finalAmount,
        Currency: post.Currency || 'VND',
        FoodName: isExpense ? foodName.trim() || undefined : undefined,
        ExpenseCategoryId: isExpense ? selectedCategoryId ?? undefined : undefined,
        ShowAmountToFriends: false,
      });

      if (res.IsSuccess) {
        haptics.success();
        const matchedCat = categories.find((c) => c.Id === selectedCategoryId);
        const mergedPost: PostDetailVModel = {
          ...post,
          Content: trimmedCaption || undefined,
          LocationName: trimmedLocation,
          Latitude: finalLat,
          Longitude: finalLng,
          Privacy: privacy,
          RecipientUserIds: nextRecipients,
          IsExpense: isExpense,
          Amount: finalAmount,
          FoodName: isExpense ? foodName.trim() || undefined : undefined,
          ExpenseCategoryId: isExpense ? selectedCategoryId ?? undefined : undefined,
          ExpenseCategoryName: isExpense ? matchedCat?.Name ?? post.ExpenseCategoryName : undefined,
          ShowAmountToFriends: false,
        };
        onSaved(mergedPost);
        onClose();
      } else {
        setErrorMsg(res.Message || 'Không thể cập nhật bài Snap.');
      }
    } catch (error: unknown) {
      const err = error as {
        response?: { data?: { Message?: string; message?: string } };
        message?: string;
      };
      setErrorMsg(
        err?.response?.data?.Message ||
          err?.response?.data?.message ||
          err?.message ||
          'Đã xảy ra lỗi khi lưu bài Snap.'
      );
    } finally {
      setIsSaving(false);
    }
  };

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
            <Text style={typography.h3}>Chỉnh sửa Snap</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng chỉnh sửa Snap"
              hitSlop={touchTarget.hitSlopSm}
            >
              <X color={colors.textSecondary} size={20} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {errorMsg ? (
              <View style={commonStyles.errorBanner}>
                <Text style={commonStyles.errorBannerText}>{errorMsg}</Text>
              </View>
            ) : null}

            {/* Privacy / Specific Friends Audience Strip */}
            <Text style={styles.label}>
              Phạm vi chia sẻ
              {privacy === PrivacyLevel.SpecificFriends && recipientUserIds.length > 0
                ? ` (${recipientUserIds.length} bạn bè)`
                : ''}
            </Text>
            <View style={styles.audienceStripBox}>
              <AudiencePickerStrip
                compact
                privacy={privacy}
                recipientUserIds={recipientUserIds}
                onChange={(next) => {
                  setPrivacy(next.privacy);
                  setRecipientUserIds(next.recipientUserIds);
                }}
              />
            </View>

            {/* Single-Line Caption (width-limited with shake feedback) */}
            <Text style={styles.label}>Cảm nghĩ / Caption</Text>
            <Animated.View style={{ transform: [{ translateX: captionShakeX }] }}>
              <TextInput
                value={content}
                onChangeText={handleCaptionChange}
                placeholder="Thêm một tin nhắn ngắn..."
                placeholderTextColor={colors.textMuted}
                multiline={false}
                numberOfLines={1}
                scrollEnabled={false}
                blurOnSubmit
                returnKeyType="done"
                style={[
                  styles.singleLineCaptionInput,
                  captionLimitWarning && styles.singleLineCaptionInputWarning,
                ]}
              />
            </Animated.View>

            {/* Location */}
            <Text style={styles.label}>Địa điểm / Quán ăn</Text>
            <LocationPickerInput
              locationName={locationName}
              latitude={latitude}
              longitude={longitude}
              onChangeLocation={(next) => {
                setLocationName(next.locationName);
                setLatitude(next.latitude);
                setLongitude(next.longitude);
              }}
            />

            {/* Expense Toggle */}
            <View style={styles.switchRow}>
              <View style={commonStyles.flex1}>
                <Text style={styles.switchTitle}>Gắn chi tiêu vào Snap</Text>
                <Text style={styles.switchSub}>Đồng bộ vào Dashboard & Food Calendar</Text>
              </View>
              <Switch
                value={isExpense}
                onValueChange={setIsExpense}
                trackColor={{ false: colors.surfaceLight, true: colors.primary }}
                thumbColor={colors.text}
              />
            </View>

            {isExpense ? (
              <View style={styles.expenseBox}>
                <Text style={styles.label}>Số tiền (VND)</Text>
                <View style={styles.amountWrap}>
                  <TextInput
                    value={formatNumericInput(amountRaw)}
                    onChangeText={(t) => setAmountRaw(t.replace(/[^0-9]/g, ''))}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                    style={[styles.amountInput, tabularNums]}
                  />
                  <Text style={styles.currencyLabel}>VND</Text>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.quickRow}
                  style={{ marginBottom: spacing.md }}
                >
                  {QUICK_AMOUNTS.map((chip) => (
                    <TouchableOpacity
                      key={chip.label}
                      style={styles.quickChip}
                      onPress={() => setAmountRaw(String((parsedAmount || 0) + chip.value))}
                    >
                      <Text style={[styles.quickChipText, tabularNums]}>{chip.label}</Text>
                    </TouchableOpacity>
                  ))}
                  {parsedAmount > 0 ? (
                    <TouchableOpacity
                      style={[styles.quickChip, styles.clearChip]}
                      onPress={() => setAmountRaw('')}
                    >
                      <Text style={styles.clearChipText}>Xóa</Text>
                    </TouchableOpacity>
                  ) : null}
                </ScrollView>

                <Text style={styles.label}>Tên món / Nội dung</Text>
                <TextInput
                  value={foodName}
                  onChangeText={setFoodName}
                  placeholder="Ví dụ: Bún bò Huế, Cà phê sữa đá..."
                  placeholderTextColor={colors.textMuted}
                  style={styles.textInput}
                />

                <Text style={styles.label}>Danh mục</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.quickRow}
                  style={{ marginBottom: spacing.md }}
                >
                  {categories.map((cat) => {
                    const selected = selectedCategoryId === cat.Id;
                    return (
                      <TouchableOpacity
                        key={cat.Id}
                        style={[styles.catPill, selected && styles.catPillActive]}
                        onPress={() => setSelectedCategoryId(cat.Id)}
                      >
                        <CategoryIcon
                          name={cat.Name}
                          color={selected ? colors.primary : undefined}
                          size={15}
                        />
                        <Text style={[styles.catText, selected && styles.catTextActive]}>
                          {cat.Name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            <Button
              title="Lưu thay đổi"
              onPress={handleSave}
              isLoading={isSaving}
              size="large"
              style={{ marginTop: 8 }}
            />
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
    maxHeight: '90%',
    borderWidth: 1,
    borderColor: colors.borderStrong,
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
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  audienceStripBox: {
    marginBottom: spacing.base,
  },
  singleLineCaptionInput: {
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    height: 48,
    color: colors.text,
    fontSize: 14,
    marginBottom: spacing.base,
  },
  singleLineCaptionInputWarning: {
    borderColor: colors.primary,
  },
  iconInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    height: 48,
    marginBottom: spacing.base,
  },
  iconTextInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginBottom: 8,
  },
  switchTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  switchSub: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  expenseBox: {
    marginTop: 4,
  },
  amountWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 14,
    height: 54,
    marginBottom: 10,
  },
  amountInput: {
    flex: 1,
    color: colors.primary,
    fontSize: 24,
    fontWeight: '800',
  },
  currencyLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  quickRow: {
    gap: 8,
  },
  quickChip: {
    paddingHorizontal: 13,
    height: 34,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickChipText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  clearChip: {
    backgroundColor: colors.oweBg,
    borderColor: 'rgba(251, 113, 133, 0.35)',
  },
  clearChipText: {
    color: colors.owe,
    fontSize: 12,
    fontWeight: '700',
  },
  textInput: {
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    height: 48,
    color: colors.text,
    fontSize: 14,
    marginBottom: spacing.md,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 13,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  catPillActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  catText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  catTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
});
