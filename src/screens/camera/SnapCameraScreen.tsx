import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Switch,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Animated,
  LayoutChangeEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { Image } from 'expo-image';
import {
  X,
  Image as ImageIcon,
  Send,
  MapPin,
  Wallet,
  ChevronUp,
} from 'lucide-react-native';
import {
  colors,
  commonStyles,
  radii,
  spacing,
  tabularNums,
  touchTarget,
  typography,
} from '../../theme';
import { LocationPickerInput } from '../../components/common/LocationPickerInput';
import {
  SnapGalleryModal,
  PickedGalleryPhoto,
} from '../../components/common/SnapGalleryModal';
import { AudiencePickerStrip } from '../../components/feed/AudiencePickerStrip';
import { ExpenseFieldsForm } from '../../components/expense/ExpenseFieldsForm';
import { QuickCategoryModal } from '../../components/expense/QuickCategoryModal';
import { SnapLiveCamera, CapturedSnapPhoto } from '../../components/camera/SnapLiveCamera';
import { mediaApi } from '../../api/mediaApi';
import { postApi } from '../../api/postApi';
import { PrivacyLevel } from '../../types/post.types';
import { useExpenseStore } from '../../stores/useExpenseStore';
import { useSingleLineCaption } from '../../hooks/useSingleLineCaption';
import { extractApiErrorMessage } from '../../utils/apiError';
import {
  formatCompactCurrency,
  getFullMediaUrl,
} from '../../utils/formatters';
import { rememberLocalPostPreview } from '../../utils/localMediaCache';
import { haptics } from '../../utils/haptics';
import { snapAlert } from '../../utils/snapAlert';
import { AppTabsParamList } from '../../navigation/AppTabs';

type SnapCameraScreenProps = BottomTabScreenProps<AppTabsParamList, 'CameraTab'>;

export const SnapCameraScreen: React.FC<SnapCameraScreenProps> = ({ navigation }) => {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageFileName, setImageFileName] = useState<string>('snap.jpg');
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [locationName, setLocationName] = useState('');
  const [latitude, setLatitude] = useState<number | undefined>(undefined);
  const [longitude, setLongitude] = useState<number | undefined>(undefined);
  const [privacy, setPrivacy] = useState<PrivacyLevel>(PrivacyLevel.Friends);
  const [recipientUserIds, setRecipientUserIds] = useState<string[]>([]);
  const [isExpense, setIsExpense] = useState(false);
  const [foodName, setFoodName] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);

  const [expandedPanel, setExpandedPanel] = useState<'none' | 'location' | 'expense'>('none');
  const [showGalleryModal, setShowGalleryModal] = useState(false);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isRingLightActive, setIsRingLightActive] = useState(false);

  const {
    caption,
    captionLimitWarning,
    captionShakeX,
    handleCaptionChange,
    resetCaption,
    setMaxInnerWidth,
    getTrimmedCaption,
  } = useSingleLineCaption();

  const categories = useExpenseStore((state) => state.categories);
  const fetchCategories = useExpenseStore((state) => state.fetchCategories);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const handlePreviewFrameLayout = (e: LayoutChangeEvent) => {
    const frameWidth = e.nativeEvent.layout.width;
    if (frameWidth > 160) {
      setMaxInnerWidth(Math.max(200, Math.round(frameWidth * 0.9 - 32)));
    }
  };

  useEffect(() => {
    if (Array.isArray(categories) && categories.length > 0 && !selectedCategoryId) {
      setSelectedCategoryId(categories[0].Id);
    }
  }, [categories, selectedCategoryId]);

  const parsedAmount = amountRaw ? parseInt(amountRaw, 10) : 0;

  const handlePhotoReady = (photo: CapturedSnapPhoto | PickedGalleryPhoto) => {
    setIsRingLightActive(false);
    setImageUri(photo.uri);
    setImageFileName(photo.fileName);
    setImageMimeType(photo.mimeType);
    setExpandedPanel('none');
  };

  const resetDraft = () => {
    setImageUri(null);
    setImageFileName('snap.jpg');
    setImageMimeType('image/jpeg');
    resetCaption('');
    setLocationName('');
    setLatitude(undefined);
    setLongitude(undefined);
    setPrivacy(PrivacyLevel.Friends);
    setRecipientUserIds([]);
    setIsExpense(false);
    setFoodName('');
    setAmountRaw('');
    setExpandedPanel('none');
  };

  const handleCancelDraft = () => {
    const hasUnsavedInput = Boolean(
      caption.trim() || locationName.trim() || foodName.trim() || amountRaw.trim()
    );
    if (!hasUnsavedInput) {
      resetDraft();
      return;
    }

    snapAlert.confirm({
      title: 'Hủy bài Snap đang soạn?',
      message: 'Các thông tin bạn đã nhập sẽ không được lưu.',
      confirmText: 'Hủy bài',
      cancelText: 'Tiếp tục soạn',
      destructive: true,
      onConfirm: resetDraft,
    });
  };

  const handlePublish = async () => {
    if (!imageUri || isPublishing) {
      if (!imageUri) {
        snapAlert.warning('Chưa có ảnh', 'Vui lòng chụp hoặc chọn một bức ảnh Snap.');
      }
      return;
    }

    if (privacy === PrivacyLevel.SpecificFriends && recipientUserIds.length === 0) {
      snapAlert.warning('Chưa chọn bạn bè', 'Vui lòng chọn ít nhất một người bạn để gửi Snap.');
      return;
    }

    setIsPublishing(true);

    try {
      const uploadRes = await mediaApi.uploadFile(imageUri, imageFileName, imageMimeType, 'snaps');
      const fileId = uploadRes.FileId;

      const finalAmount = isExpense && parsedAmount > 0 ? parsedAmount : undefined;
      const trimmedLocation = locationName.trim() || undefined;
      const finalLat = trimmedLocation ? latitude : undefined;
      const finalLng = trimmedLocation ? longitude : undefined;
      const trimmedCaption = getTrimmedCaption();

      const postRes = await postApi.createPost({
        MediaFileIds: [fileId],
        Content: trimmedCaption || undefined,
        LocationName: trimmedLocation,
        Latitude: finalLat,
        Longitude: finalLng,
        Privacy: privacy,
        RecipientUserIds:
          privacy === PrivacyLevel.SpecificFriends ? recipientUserIds : undefined,
        IsExpense: isExpense,
        Amount: finalAmount,
        Currency: 'VND',
        FoodName: isExpense ? foodName.trim() || undefined : undefined,
        ExpenseCategoryId: isExpense ? selectedCategoryId || undefined : undefined,
        ShowAmountToFriends: false,
      });

      if (postRes.IsSuccess) {
        haptics.success();
        const createdPostId = (postRes.Data as { PostId?: number } | undefined)?.PostId;
        const remoteUrl = uploadRes.FileUrl || uploadRes.FilePath;
        rememberLocalPostPreview(createdPostId, remoteUrl, imageUri);
        if (remoteUrl) {
          Image.prefetch(getFullMediaUrl(remoteUrl, 'feed')).catch(() => {});
        }
        resetDraft();
        navigation.navigate('FeedTab', {
          refreshTimestamp: Date.now(),
        });
      } else {
        snapAlert.error('Không thể đăng Snap', postRes.Message || 'Vui lòng thử lại sau.');
      }
    } catch (error: unknown) {
      console.error('Publish error:', error);
      snapAlert.error(
        'Đăng bài thất bại',
        extractApiErrorMessage(error, 'Đã xảy ra lỗi trong quá trình tải ảnh và đăng bài.')
      );
    } finally {
      setIsPublishing(false);
    }
  };

  const toggleLocationPanel = () => {
    haptics.selection();
    setExpandedPanel((prev) => (prev === 'location' ? 'none' : 'location'));
  };

  const toggleExpensePanel = () => {
    haptics.selection();
    setExpandedPanel((prev) => {
      const opening = prev !== 'expense';
      if (opening && !isExpense) {
        setIsExpense(true);
      }
      return opening ? 'expense' : 'none';
    });
  };

  const hasLocation = Boolean(locationName.trim());
  const hasGps = typeof latitude === 'number' && typeof longitude === 'number';
  const expenseChipLabel = !isExpense
    ? 'Ghi chi tiêu'
    : parsedAmount > 0
    ? `${formatCompactCurrency(parsedAmount)}${foodName.trim() ? ` · ${foodName.trim()}` : ''}`
    : foodName.trim() || 'Đã bật chi tiêu';

  const ringLightVisible = !imageUri && isRingLightActive;

  return (
    <SafeAreaView
      style={[
        commonStyles.screenContainer,
        ringLightVisible && styles.ringLightScreenContainer,
      ]}
      edges={['top']}
    >
      {/* Top Bar: hidden on live camera (Locket minimal style), compact title when previewing */}
      {imageUri ? (
        <View style={commonStyles.screenHeader}>
          <Text style={typography.h3}>Gửi đến...</Text>
        </View>
      ) : null}

      {!imageUri ? (
        <View style={styles.cameraStage}>
          <SnapLiveCamera
            onPhotoCaptured={handlePhotoReady}
            onPickGallery={() => setShowGalleryModal(true)}
            onRingLightChange={setIsRingLightActive}
          />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={commonStyles.flex1}
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
        >
          <ScrollView
            contentContainerStyle={styles.composerScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Square Photo Frame with Inline 1-Line Caption Overlay (Locket style) */}
            <View
              style={styles.imagePreviewContainer}
              onLayout={handlePreviewFrameLayout}
            >
              <Image source={{ uri: imageUri }} style={styles.imagePreview} contentFit="cover" />

              <View style={styles.captionOverlayWrap}>
                <Animated.View
                  style={[
                    styles.captionOverlayPill,
                    captionLimitWarning && styles.captionOverlayPillWarning,
                    { transform: [{ translateX: captionShakeX }] },
                  ]}
                >
                  <TextInput
                    placeholder="Thêm một tin nhắn"
                    placeholderTextColor="rgba(248, 250, 252, 0.72)"
                    value={caption}
                    onChangeText={handleCaptionChange}
                    multiline={false}
                    numberOfLines={1}
                    scrollEnabled={false}
                    blurOnSubmit
                    returnKeyType="done"
                    style={styles.captionOverlayInput}
                    accessibilityLabel="Nhập cảm nghĩ trên 1 dòng"
                  />
                </Animated.View>
              </View>
            </View>

            {/* Compact Metadata Chips: Location & Personal Expense (tap to expand) */}
            <View style={styles.metaChipsRow}>
              <TouchableOpacity
                style={[
                  styles.metaChip,
                  (hasLocation || expandedPanel === 'location') && styles.metaChipActive,
                ]}
                onPress={toggleLocationPanel}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Thêm hoặc sửa địa điểm"
              >
                <MapPin
                  color={
                    hasLocation || expandedPanel === 'location'
                      ? colors.primary
                      : colors.textSecondary
                  }
                  size={15}
                />
                <Text
                  style={[
                    styles.metaChipText,
                    (hasLocation || expandedPanel === 'location') && styles.metaChipTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {hasLocation ? locationName.trim() : 'Thêm địa điểm'}
                </Text>
                {hasGps ? <View style={styles.gpsDot} /> : null}
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.metaChip,
                  (isExpense || expandedPanel === 'expense') && styles.metaChipActive,
                ]}
                onPress={toggleExpensePanel}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Ghi nhận chi tiêu cá nhân"
              >
                <Wallet
                  color={
                    isExpense || expandedPanel === 'expense'
                      ? colors.primary
                      : colors.textSecondary
                  }
                  size={15}
                />
                <Text
                  style={[
                    styles.metaChipText,
                    tabularNums,
                    (isExpense || expandedPanel === 'expense') && styles.metaChipTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {expenseChipLabel}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Collapsible Location Panel */}
            {expandedPanel === 'location' ? (
              <View style={styles.collapsibleCard}>
                <View style={styles.collapsibleHeader}>
                  <Text style={styles.collapsibleTitle}>Địa điểm / Quán ăn</Text>
                  <TouchableOpacity
                    onPress={() => setExpandedPanel('none')}
                    hitSlop={touchTarget.hitSlopSm}
                  >
                    <ChevronUp color={colors.textSecondary} size={18} />
                  </TouchableOpacity>
                </View>
                <LocationPickerInput
                  locationName={locationName}
                  latitude={latitude}
                  longitude={longitude}
                  onChangeLocation={(next) => {
                    setLocationName(next.locationName);
                    setLatitude(next.latitude);
                    setLongitude(next.longitude);
                  }}
                  placeholder="Ví dụ: Phở Thìn, Highlands Coffee..."
                />
              </View>
            ) : null}

            {/* Collapsible Personal Expense Panel */}
            {expandedPanel === 'expense' ? (
              <View style={styles.collapsibleCard}>
                <View style={styles.switchRow}>
                  <View style={commonStyles.flex1}>
                    <Text style={styles.switchTitle}>Ghi nhận chi tiêu cá nhân</Text>
                    <Text style={styles.switchSubtitle}>
                      Tự động lưu vào Dashboard & Food Calendar
                    </Text>
                  </View>
                  <Switch
                    value={isExpense}
                    onValueChange={setIsExpense}
                    trackColor={{ false: colors.surfaceLight, true: colors.primary }}
                    thumbColor={colors.text}
                  />
                </View>

                {isExpense ? (
                  <View style={styles.expenseSection}>
                    <ExpenseFieldsForm
                      amountRaw={amountRaw}
                      onChangeAmountRaw={setAmountRaw}
                      foodName={foodName}
                      onChangeFoodName={setFoodName}
                      categories={categories}
                      selectedCategoryId={selectedCategoryId}
                      onSelectCategoryId={setSelectedCategoryId}
                      onPressAddCategory={() => setShowAddCategory(true)}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Locket Action Dock: Back to Camera (X) | Big Send Circle | Pick Other Photo from Gallery */}
            <View style={styles.composerActionDock}>
              <TouchableOpacity
                style={styles.composerSideBtn}
                onPress={handleCancelDraft}
                disabled={isPublishing}
                accessibilityRole="button"
                accessibilityLabel="Hủy và quay lại máy ảnh"
              >
                <X color={colors.text} size={24} />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.composerSendBtn, isPublishing && styles.composerSendBtnBusy]}
                onPress={handlePublish}
                disabled={isPublishing}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={
                  privacy === PrivacyLevel.Private ? 'Lưu vào nhật ký' : 'Gửi Snap'
                }
              >
                {isPublishing ? (
                  <ActivityIndicator color={colors.onPrimary} size="small" />
                ) : (
                  <Send color={colors.onPrimary} size={28} strokeWidth={2.3} />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.composerSideBtn}
                onPress={() => {
                  haptics.light();
                  setShowGalleryModal(true);
                }}
                disabled={isPublishing}
                accessibilityRole="button"
                accessibilityLabel="Đổi sang ảnh khác từ thư viện"
              >
                <ImageIcon color={colors.text} size={22} />
              </TouchableOpacity>
            </View>

            {/* Locket-style Audience Avatar Strip (All | Only Me | Multi-select Friends) */}
            <View style={styles.audienceStripWrap}>
              <AudiencePickerStrip
                privacy={privacy}
                recipientUserIds={recipientUserIds}
                onChange={(next) => {
                  setPrivacy(next.privacy);
                  setRecipientUserIds(next.recipientUserIds);
                }}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      <SnapGalleryModal
        visible={showGalleryModal}
        cropSquare
        title="Chọn ảnh Snap"
        onClose={() => setShowGalleryModal(false)}
        onSelectPhoto={handlePhotoReady}
      />

      <QuickCategoryModal
        visible={showAddCategory}
        onClose={() => setShowAddCategory(false)}
        onCreated={(createdName) => {
          const latest = useExpenseStore.getState().categories;
          const match = latest.find(
            (c) => c.Name.toLowerCase() === createdName.toLowerCase()
          );
          if (match) setSelectedCategoryId(match.Id);
        }}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  ringLightScreenContainer: {
    backgroundColor: colors.ringLightBg,
  },
  composerScroll: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: 6,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xl,
  },
  imagePreviewContainer: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 40,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    marginBottom: spacing.md,
    position: 'relative',
    backgroundColor: colors.surface,
  },
  imagePreview: {
    width: '100%',
    height: '100%',
  },
  captionOverlayWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 16,
    alignItems: 'center',
  },
  captionOverlayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(12, 12, 15, 0.64)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: radii.pill,
    paddingHorizontal: 16,
    height: 40,
    minWidth: 180,
    maxWidth: '94%',
  },
  captionOverlayPillWarning: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(28, 22, 12, 0.80)',
  },
  captionOverlayInput: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: 0,
    flexShrink: 1,
    minWidth: 130,
  },
  metaChipsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 10,
    marginBottom: spacing.md,
  },
  metaChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metaChipActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.photoPillBorder,
  },
  metaChipText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  metaChipTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  gpsDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  collapsibleCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.base,
    marginHorizontal: 10,
    marginBottom: spacing.md,
  },
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  collapsibleTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  composerActionDock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingVertical: spacing.md,
  },
  composerSideBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerSendBtn: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  composerSendBtnBusy: {
    opacity: 0.78,
  },
  audienceStripWrap: {
    marginTop: spacing.sm,
    paddingVertical: spacing.xs,
    alignItems: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing.sm,
  },
  switchTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  switchSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  expenseSection: {
    marginTop: 8,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cameraStage: {
    flex: 1,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: 6,
    paddingVertical: spacing.xs,
    justifyContent: 'center',
  },
});
