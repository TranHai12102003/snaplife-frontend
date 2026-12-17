import React, { useState, useEffect } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import {
  Camera,
  Image as ImageIcon,
  X,
  Users,
  Lock,
  Eye,
  EyeOff,
  RotateCcw,
  MapPin,
  Plus,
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
import { Button } from '../../components/common/Button';
import { CategoryIcon } from '../../components/common/CategoryIcon';
import { QuickCategoryModal } from '../../components/expense/QuickCategoryModal';
import { mediaApi } from '../../api/mediaApi';
import { postApi } from '../../api/postApi';
import { PrivacyLevel } from '../../types/post.types';
import { useExpenseStore } from '../../stores/useExpenseStore';
import { formatCurrency, formatNumericInput } from '../../utils/formatters';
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
  const [privacy, setPrivacy] = useState<PrivacyLevel>(PrivacyLevel.Friends);
  const [isExpense, setIsExpense] = useState(true);
  const [showAmountToFriends, setShowAmountToFriends] = useState(true);
  const [foodName, setFoodName] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);

  const categories = useExpenseStore((state) => state.categories);
  const fetchCategories = useExpenseStore((state) => state.fetchCategories);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    if (Array.isArray(categories) && categories.length > 0 && !selectedCategoryId) {
      setSelectedCategoryId(categories[0].Id);
    }
  }, [categories, selectedCategoryId]);

  const parsedAmount = amountRaw ? parseInt(amountRaw, 10) : 0;
  const selectedCategory = Array.isArray(categories)
    ? categories.find((c) => c.Id === selectedCategoryId)
    : undefined;

  const handleAmountChange = (text: string) => {
    const digitsOnly = text.replace(/[^0-9]/g, '');
    setAmountRaw(digitsOnly);
  };

  const handleAddQuickAmount = (delta: number) => {
    const next = (parsedAmount || 0) + delta;
    setAmountRaw(String(next));
  };

  const takePhoto = async () => {
    const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
    if (!permissionResult.granted) {
      Alert.alert('Cấp quyền', 'Vui lòng cấp quyền truy cập máy ảnh để chụp Snap.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets?.[0]?.uri) {
      const asset = result.assets[0];
      setImageUri(asset.uri);
      setImageFileName(asset.fileName || 'snap.jpg');
      setImageMimeType(asset.mimeType || 'image/jpeg');
    }
  };

  const pickImage = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissionResult.granted) {
      Alert.alert('Cấp quyền', 'Vui lòng cấp quyền thư viện ảnh để chọn Snap.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets?.[0]?.uri) {
      const asset = result.assets[0];
      setImageUri(asset.uri);
      setImageFileName(asset.fileName || 'snap.jpg');
      setImageMimeType(asset.mimeType || 'image/jpeg');
    }
  };

  const resetDraft = () => {
    setImageUri(null);
    setImageFileName('snap.jpg');
    setImageMimeType('image/jpeg');
    setCaption('');
    setLocationName('');
    setFoodName('');
    setAmountRaw('');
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
    if (!imageUri) {
      Alert.alert('Chưa có ảnh', 'Vui lòng chụp hoặc chọn một bức ảnh Snap.');
      return;
    }

    setIsPublishing(true);

    try {
      const uploadRes = await mediaApi.uploadFile(imageUri, imageFileName, imageMimeType, 'snaps');
      const fileId = uploadRes.FileId;

      const finalAmount = isExpense && parsedAmount > 0 ? parsedAmount : undefined;

      const postRes = await postApi.createPost({
        MediaFileIds: [fileId],
        Content: caption.trim() || undefined,
        LocationName: locationName.trim() || undefined,
        Privacy: privacy,
        IsExpense: isExpense,
        Amount: finalAmount,
        Currency: 'VND',
        FoodName: isExpense ? foodName.trim() || undefined : undefined,
        ExpenseCategoryId: isExpense ? selectedCategoryId || undefined : undefined,
        ShowAmountToFriends: privacy === PrivacyLevel.Private ? false : showAmountToFriends,
      });

      if (postRes.IsSuccess) {
        haptics.success();
        resetDraft();
        navigation.navigate('FeedTab', { refreshTimestamp: Date.now() });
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

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      {/* Top Bar */}
      <View style={commonStyles.screenHeader}>
        <Text style={typography.h3}>Khoảnh khắc Snap</Text>
        {imageUri ? (
          <TouchableOpacity
            onPress={handleCancelDraft}
            style={styles.cancelBtn}
            accessibilityRole="button"
            accessibilityLabel="Hủy ảnh đã chọn"
            hitSlop={touchTarget.hitSlopSm}
          >
            <X color={colors.textSecondary} size={22} />
          </TouchableOpacity>
        ) : null}
      </View>

      <KeyboardAvoidingView
        style={commonStyles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={commonStyles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Photo Box with Live Expense Pill Preview */}
          {imageUri ? (
            <View style={styles.imagePreviewContainer}>
              <Image source={{ uri: imageUri }} style={styles.imagePreview} contentFit="cover" />

              {/* Live Expense Preview Pill */}
              {isExpense && (foodName.trim() || parsedAmount > 0 || selectedCategory) ? (
                <View style={styles.liveExpensePill}>
                  <CategoryIcon name={selectedCategory?.Name || foodName} size={14} />
                  <Text style={styles.liveExpenseText} numberOfLines={1}>
                    {foodName.trim() || selectedCategory?.Name || 'Chi tiêu'}
                    {parsedAmount > 0 && (showAmountToFriends || privacy === PrivacyLevel.Private) ? (
                      <>
                        {' · '}
                        <Text style={[styles.liveExpenseAmount, tabularNums]}>
                          {formatCurrency(parsedAmount)}
                        </Text>
                      </>
                    ) : null}
                  </Text>
                </View>
              ) : null}

              {/* Quick Replace Photo Button */}
              <TouchableOpacity
                style={styles.retakeBtn}
                onPress={pickImage}
                accessibilityRole="button"
                accessibilityLabel="Chọn ảnh khác"
              >
                <RotateCcw color={colors.text} size={16} />
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.pickerBox}>
              <View style={styles.pickerIconBadge}>
                <Camera color={colors.primary} size={36} />
              </View>
              <Text style={styles.pickerTitle}>Chụp khoảnh khắc ngay</Text>
              <Text style={styles.pickerSubtitle}>
                Chụp đồ ăn, cà phê hoặc hóa đơn để chia sẻ cùng bạn bè và tự động ghi chi tiêu
              </Text>

              <View style={styles.pickerButtonRow}>
                <TouchableOpacity
                  style={styles.pickActionBtn}
                  onPress={takePhoto}
                  accessibilityRole="button"
                  accessibilityLabel="Mở máy ảnh chụp Snap"
                >
                  <Camera color={colors.onPrimary} size={20} />
                  <Text style={styles.pickActionText}>Máy ảnh</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.pickActionBtn, styles.pickActionSecondary]}
                  onPress={pickImage}
                  accessibilityRole="button"
                  accessibilityLabel="Chọn ảnh từ thư viện"
                >
                  <ImageIcon color={colors.text} size={20} />
                  <Text style={[styles.pickActionText, { color: colors.text }]}>Thư viện</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Compose Form (Only when photo is selected) */}
          {imageUri ? (
            <View style={commonStyles.card}>
              {/* Audience / Privacy Selector */}
              <Text style={styles.inputLabel}>Phạm vi chia sẻ</Text>
              <View style={styles.audienceRow}>
                <TouchableOpacity
                  style={[
                    styles.audiencePill,
                    privacy === PrivacyLevel.Friends && styles.audiencePillActive,
                  ]}
                  onPress={() => setPrivacy(PrivacyLevel.Friends)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: privacy === PrivacyLevel.Friends }}
                >
                  <Users
                    color={privacy === PrivacyLevel.Friends ? colors.primary : colors.textSecondary}
                    size={16}
                  />
                  <Text
                    style={[
                      styles.audienceText,
                      privacy === PrivacyLevel.Friends && styles.audienceTextActive,
                    ]}
                  >
                    Tất cả bạn bè
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.audiencePill,
                    privacy === PrivacyLevel.Private && styles.audiencePillActive,
                  ]}
                  onPress={() => setPrivacy(PrivacyLevel.Private)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: privacy === PrivacyLevel.Private }}
                >
                  <Lock
                    color={privacy === PrivacyLevel.Private ? colors.primary : colors.textSecondary}
                    size={16}
                  />
                  <Text
                    style={[
                      styles.audienceText,
                      privacy === PrivacyLevel.Private && styles.audienceTextActive,
                    ]}
                  >
                    Chỉ mình tôi
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Caption */}
              <Text style={styles.inputLabel}>Cảm nghĩ / Caption</Text>
              <TextInput
                placeholder="Hôm nay bạn thưởng thức món gì thế?..."
                placeholderTextColor={colors.textMuted}
                value={caption}
                onChangeText={setCaption}
                style={styles.captionInput}
                multiline
              />

              {/* Location Input */}
              <Text style={styles.inputLabel}>Địa điểm / Quán ăn</Text>
              <View style={styles.locationInputWrap}>
                <MapPin color={colors.textSecondary} size={17} />
                <TextInput
                  placeholder="Ví dụ: Phở Thìn, Highlands Coffee..."
                  placeholderTextColor={colors.textMuted}
                  value={locationName}
                  onChangeText={setLocationName}
                  style={styles.locationInput}
                />
              </View>

              {/* Expense Switch */}
              <View style={styles.switchRow}>
                <View style={commonStyles.flex1}>
                  <Text style={styles.switchTitle}>Ghi nhận chi tiêu món ăn</Text>
                  <Text style={styles.switchSubtitle}>Tự động lưu vào Dashboard & Food Calendar</Text>
                </View>
                <Switch
                  value={isExpense}
                  onValueChange={setIsExpense}
                  trackColor={{ false: colors.surfaceLight, true: colors.primary }}
                  thumbColor={colors.text}
                />
              </View>

              {/* Expense Fields */}
              {isExpense ? (
                <View style={styles.expenseSection}>
                  {/* Hero VND Amount Input */}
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

                  {/* Quick Amount Chips */}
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

                  {/* Food Name */}
                  <Text style={styles.inputLabel}>Tên món / Nội dung</Text>
                  <TextInput
                    placeholder="Ví dụ: Phở bò tái lăn, Trà sen vàng..."
                    placeholderTextColor={colors.textMuted}
                    value={foodName}
                    onChangeText={setFoodName}
                    style={styles.textInput}
                  />

                  {/* Categories with Vector Icons */}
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

                  {/* Show Amount Privacy Toggle (when sharing with friends) */}
                  {privacy !== PrivacyLevel.Private ? (
                    <TouchableOpacity
                      style={styles.privacyToggleRow}
                      onPress={() => setShowAmountToFriends((v) => !v)}
                      activeOpacity={0.75}
                      accessibilityRole="switch"
                      accessibilityState={{ checked: showAmountToFriends }}
                    >
                      <View style={commonStyles.row}>
                        {showAmountToFriends ? (
                          <Eye color={colors.primary} size={18} />
                        ) : (
                          <EyeOff color={colors.textSecondary} size={18} />
                        )}
                        <View style={{ marginLeft: 10 }}>
                          <Text style={styles.privacyToggleTitle}>
                            {showAmountToFriends
                              ? 'Hiện số tiền với bạn bè'
                              : 'Ẩn số tiền (chỉ mình tôi thấy)'}
                          </Text>
                          <Text style={styles.privacyToggleSub}>
                            Bạn bè vẫn thấy ảnh và tên món ăn
                          </Text>
                        </View>
                      </View>
                      <Switch
                        value={showAmountToFriends}
                        onValueChange={setShowAmountToFriends}
                        trackColor={{ false: colors.surfaceLight, true: colors.primary }}
                        thumbColor={colors.text}
                      />
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}

              <Button
                title={privacy === PrivacyLevel.Private ? 'Lưu vào nhật ký' : 'Chia sẻ Snap'}
                onPress={handlePublish}
                isLoading={isPublishing}
                size="large"
                style={styles.publishBtn}
              />
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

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
  cancelBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerBox: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  pickerIconBadge: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.base,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  pickerTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 6,
  },
  pickerSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  pickerButtonRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  pickActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: radii.md,
  },
  pickActionSecondary: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pickActionText: {
    color: colors.onPrimary,
    fontWeight: '700',
    fontSize: 14,
    marginLeft: 8,
  },
  imagePreviewContainer: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radii.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.base,
    position: 'relative',
  },
  imagePreview: {
    width: '100%',
    height: '100%',
  },
  liveExpensePill: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    maxWidth: '85%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.photoPill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  liveExpenseText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  liveExpenseAmount: {
    color: colors.primary,
    fontWeight: '800',
  },
  retakeBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.photoPill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  audienceRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.base,
  },
  audiencePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  audiencePillActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  audienceText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  audienceTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  captionInput: {
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    color: colors.text,
    fontSize: 14,
    minHeight: 56,
    marginBottom: spacing.base,
  },
  locationInputWrap: {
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
  locationInput: {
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
    marginBottom: spacing.sm,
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
    marginTop: 4,
  },
  amountInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 16,
    height: 58,
    marginBottom: 10,
  },
  amountInput: {
    flex: 1,
    color: colors.primary,
    fontSize: 26,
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
    height: 48,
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
    height: 40,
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
    height: 40,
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
  privacyToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: spacing.base,
  },
  privacyToggleTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  privacyToggleSub: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  publishBtn: {
    marginTop: 4,
  },
});
