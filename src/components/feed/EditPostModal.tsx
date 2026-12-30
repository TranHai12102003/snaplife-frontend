import React, { useState, useEffect } from 'react';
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
  touchTarget,
  typography,
} from '../../theme';
import { Button } from '../common/Button';
import { LocationPickerInput } from '../common/LocationPickerInput';
import { ExpenseFieldsForm } from '../expense/ExpenseFieldsForm';
import { AudiencePickerStrip } from './AudiencePickerStrip';
import { PostDetailVModel, PrivacyLevel } from '../../types/post.types';
import { postApi } from '../../api/postApi';
import { useExpenseStore } from '../../stores/useExpenseStore';
import { useSingleLineCaption } from '../../hooks/useSingleLineCaption';
import { extractApiErrorMessage } from '../../utils/apiError';
import { haptics } from '../../utils/haptics';

interface EditPostModalProps {
  visible: boolean;
  post: PostDetailVModel | null;
  onClose: () => void;
  onSaved: (updated: PostDetailVModel) => void;
}

export const EditPostModal: React.FC<EditPostModalProps> = ({
  visible,
  post,
  onClose,
  onSaved,
}) => {
  const categories = useExpenseStore((state) => state.categories);
  const fetchCategories = useExpenseStore((state) => state.fetchCategories);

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

  const {
    caption: content,
    captionLimitWarning,
    captionShakeX,
    handleCaptionChange,
    resetCaption,
    getTrimmedCaption,
  } = useSingleLineCaption();

  useEffect(() => {
    if (visible) {
      if (categories.length === 0) fetchCategories();
      if (post) {
        resetCaption(post.Content || '');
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
  }, [visible, post, categories.length, fetchCategories, resetCaption]);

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
      const trimmedCaption = getTrimmedCaption();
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
      setErrorMsg(extractApiErrorMessage(error, 'Đã xảy ra lỗi khi lưu bài Snap.'));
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
                <ExpenseFieldsForm
                  amountRaw={amountRaw}
                  onChangeAmountRaw={setAmountRaw}
                  foodName={foodName}
                  onChangeFoodName={setFoodName}
                  categories={categories}
                  selectedCategoryId={selectedCategoryId}
                  onSelectCategoryId={setSelectedCategoryId}
                  foodPlaceholder="Ví dụ: Bún bò Huế, Cà phê sữa đá..."
                />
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
});
