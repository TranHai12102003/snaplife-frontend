import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Switch,
  Alert,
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
  Plus,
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
import { CategoryIcon } from '../../components/common/CategoryIcon';
import { LocationPickerInput } from '../../components/common/LocationPickerInput';
import {
  SnapGalleryModal,
  PickedGalleryPhoto,
} from '../../components/common/SnapGalleryModal';
import { AudiencePickerStrip } from '../../components/feed/AudiencePickerStrip';
import { QuickCategoryModal } from '../../components/expense/QuickCategoryModal';
import { SnapLiveCamera, CapturedSnapPhoto } from '../../components/camera/SnapLiveCamera';
import { mediaApi } from '../../api/mediaApi';
import { postApi } from '../../api/postApi';
import { PrivacyLevel } from '../../types/post.types';
import { useExpenseStore } from '../../stores/useExpenseStore';
import {
  formatCompactCurrency,
  formatNumericInput,
  getFullMediaUrl,
} from '../../utils/formatters';
import { rememberLocalPostPreview } from '../../utils/localMediaCache';
import {
  DEFAULT_CAPTION_MAX_WIDTH,
  fitCaptionToSingleLine,
} from '../../utils/captionWidth';
import { haptics } from '../../utils/haptics';
import { AppTabsParamList } from '../../navigation/AppTabs';

type SnapCameraScreenProps = BottomTabScreenProps<AppTabsParamList, 'CameraTab'>;

const QUICK_AMOUNTS = [
  { label: '+10k', value: 10_000 },
  { label: '+25k', value: 25_000 },
  { label: '+50k', value: 50_000 },
  { label: '+100k', value: 100_000 },
];

export const SnapCameraScreen: React.FC<SnapCameraScreenProps> = ({ navigation }) => {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageFileName, setImageFileName] = useState<string>('snap.jpg');
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [caption, setCaption] = useState('');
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
  const [captionLimitWarning, setCaptionLimitWarning] = useState(false);

  const captionShakeX = useRef(new Animated.Value(0)).current;
  const captionMaxInnerWidthRef = useRef(DEFAULT_CAPTION_MAX_WIDTH);
  const warningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const categories = useExpenseStore((state) => state.categories);
  const fetchCategories = useExpenseStore((state) => state.fetchCategories);

  useEffect(() => {
    fetchCategories();
    return () => {
      if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
    };
  }, [fetchCategories]);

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
      captionMaxInnerWidthRef.current,
      14
    );
    if (exceeded) {
      triggerCaptionLimitShake();
    }
    setCaption(text);
  };

  const handlePreviewFrameLayout = (e: LayoutChangeEvent) => {
    const frameWidth = e.nativeEvent.layout.width;
    if (frameWidth > 160) {
      captionMaxInnerWidthRef.current = Math.max(200, Math.round(frameWidth * 0.9 - 32));
    }
  };

  useEffect(() => {
    if (Array.isArray(categories) && categories.length > 0 && !selectedCategoryId) {
      setSelectedCategoryId(categories[0].Id);
    }
  }, [categories, selectedCategoryId]);

  const parsedAmount = amountRaw ? parseInt(amountRaw, 10) : 0;

  const handleAmountChange = (text: string) => {
    const digitsOnly = text.replace(/[^0-9]/g, '');
    setAmountRaw(digitsOnly);
  };

  const handleAddQuickAmount = (delta: number) => {
    const next = (parsedAmount || 0) + delta;
    setAmountRaw(String(next));
  };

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
    setCaption('');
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

    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm('Hủy bài Snap đang soạn?\n\nCác thông tin bạn đã nhập sẽ không được lưu.')
      ) {
        resetDraft();
      }
      return;
    }

    Alert.alert('Hủy bài Snap đang soạn?', 'Các thông tin bạn đã nhập sẽ không được lưu.', [
      { text: 'Tiếp tục soạn', style: 'cancel' },
      { text: 'Hủy bài', style: 'destructive', onPress: resetDraft },
    ]);
  };

  const handlePublish = async () => {
    if (!imageUri || isPublishing) {
      if (!imageUri) {
        Alert.alert('Chưa có ảnh', 'Vui lòng chụp hoặc chọn một bức ảnh Snap.');
      }
      return;
    }

    if (privacy === PrivacyLevel.SpecificFriends && recipientUserIds.length === 0) {
      Alert.alert('Chưa chọn bạn bè', 'Vui lòng chọn ít nhất một người bạn để gửi Snap.');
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
      const trimmedCaption = fitCaptionToSingleLine(
        caption,
        captionMaxInnerWidthRef.current,
        14
      ).text.trim();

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
        Alert.alert('Lỗi', postRes.Message || 'Không thể đăng Snap.');
      }
    } catch (error: unknown) {
      console.error('Publish error:', error);
      const err = error as {
        response?: { data?: { Message?: string; message?: string } };
        message?: string;
      };
      const serverMsg =
        err?.response?.data?.Message ||
        err?.response?.data?.message ||
        err?.message ||
        'Đã xảy ra lỗi trong quá trình tải ảnh và đăng bài.';
      Alert.alert('Thất bại', serverMsg);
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
      {/* Top Bar */}
      <View
        style={[
          commonStyles.screenHeader,
          ringLightVisible && styles.ringLightScreenHeader,
        ]}
      >
        <Text
          style={[
            typography.h3,
            ringLightVisible && styles.ringLightHeaderTitle,
          ]}
        >
          {imageUri ? 'Gửi đến...' : 'Khoảnh khắc Snap'}
        </Text>
      </View>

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
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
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
                    <Text style={styles.inputLabel}>Số tiền (VND)</Text>
                    <View style={styles.amountInputWrap}>
                      <TextInput
                        placeholder="0"
                        placeholderTextColor={colors.textMuted}
                        value={formatNumericInput(amountRaw)}
                        onChangeText={handleAmountChange}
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
                          onPress={() => setAmountRaw('')}
                          accessibilityRole="button"
                          accessibilityLabel="Xóa số tiền"
                        >
                          <Text style={styles.quickChipClearText}>Xóa</Text>
                        </TouchableOpacity>
                      ) : null}
                    </ScrollView>

                    <Text style={styles.inputLabel}>Tên món / Nội dung</Text>
                    <TextInput
                      placeholder="Ví dụ: Phở bò tái lăn, Trà sen vàng..."
                      placeholderTextColor={colors.textMuted}
                      value={foodName}
                      onChangeText={setFoodName}
                      style={styles.textInput}
                    />

                    <Text style={styles.inputLabel}>Danh mục</Text>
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
                              style={[
                                styles.categoryPill,
                                isSelected && styles.categoryPillSelected,
                              ]}
                              onPress={() => setSelectedCategoryId(cat.Id)}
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

                      <TouchableOpacity
                        style={styles.addCategoryPill}
                        onPress={() => {
                          haptics.light();
                          setShowAddCategory(true);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Tạo danh mục chi tiêu mới"
                      >
                        <Plus color={colors.primary} size={15} strokeWidth={2.4} />
                        <Text style={styles.addCategoryText}>Mới</Text>
                      </TouchableOpacity>
                    </ScrollView>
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
    backgroundColor: '#FFF1DB',
  },
  ringLightScreenHeader: {
    borderBottomColor: 'rgba(24, 24, 27, 0.08)',
  },
  ringLightHeaderTitle: {
    color: '#18181B',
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
  inputLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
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
    borderColor: 'rgba(251, 113, 133, 0.35)',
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
