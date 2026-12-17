import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Switch,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Pressable,
} from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { X, Camera, MapPin, Lock } from 'lucide-react-native';
import { colors, commonStyles, radii, spacing, touchTarget, typography } from '../../theme';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { UserProfileVModel } from '../../types/user.types';
import { MeVModel } from '../../types/auth.types';
import { userApi } from '../../api/userApi';
import { mediaApi } from '../../api/mediaApi';
import { getFullMediaUrl } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';

interface EditProfileModalProps {
  visible: boolean;
  profile: UserProfileVModel | null;
  fallbackUser?: MeVModel | null;
  onClose: () => void;
  onSaved: (updated: UserProfileVModel | null) => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  visible,
  profile,
  fallbackUser,
  onClose,
  onSaved,
}) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [bio, setBio] = useState('');
  const [address, setAddress] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);

  const [pickedAvatarUri, setPickedAvatarUri] = useState<string | null>(null);
  const [pickedAvatarName, setPickedAvatarName] = useState('avatar.jpg');
  const [pickedAvatarMime, setPickedAvatarMime] = useState('image/jpeg');

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (visible) {
      const fullNameParts = (fallbackUser?.FullName || '').trim().split(/\s+/);
      const fallbackLast = fullNameParts.length > 1 ? fullNameParts[0] : '';
      const fallbackFirst =
        fullNameParts.length > 1 ? fullNameParts.slice(1).join(' ') : fullNameParts[0] || '';

      setFirstName(profile?.FirstName ?? fallbackFirst);
      setLastName(profile?.LastName ?? fallbackLast);
      setBio(profile?.Bio ?? fallbackUser?.Bio ?? '');
      setAddress(profile?.Address ?? '');
      setIsPrivate(Boolean(profile?.IsPrivate));
      setPickedAvatarUri(null);
      setErrorMsg('');
    }
  }, [visible, profile, fallbackUser]);

  const handlePickAvatar = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Cấp quyền', 'Vui lòng cấp quyền thư viện ảnh để đổi ảnh đại diện.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets?.[0]?.uri) {
      const asset = result.assets[0];
      setPickedAvatarUri(asset.uri);
      setPickedAvatarName(asset.fileName || 'avatar.jpg');
      setPickedAvatarMime(asset.mimeType || 'image/jpeg');
    }
  };

  const handleSave = async () => {
    setErrorMsg('');
    setIsSaving(true);
    try {
      let uploadedAvatarUrl: string | undefined;
      if (pickedAvatarUri) {
        const uploadRes = await mediaApi.uploadFile(
          pickedAvatarUri,
          pickedAvatarName,
          pickedAvatarMime,
          'avatars'
        );
        uploadedAvatarUrl = uploadRes.FileUrl;
      }

      const res = await userApi.updateProfile({
        FirstName: firstName.trim(),
        LastName: lastName.trim(),
        Bio: bio.trim(),
        Address: address.trim(),
        IsPrivate: isPrivate,
        ...(uploadedAvatarUrl ? { AvatarUrl: uploadedAvatarUrl } : {}),
      });

      if (res.IsSuccess) {
        haptics.success();
        onSaved(res.Data || null);
        onClose();
      } else {
        setErrorMsg(res.Message || 'Không thể cập nhật hồ sơ.');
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
          'Đã xảy ra lỗi khi lưu hồ sơ.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const resolvedAvatarUrl = profile?.AvatarUrl || fallbackUser?.AvatarUrl;
  const displayAvatar =
    pickedAvatarUri || (resolvedAvatarUrl ? getFullMediaUrl(resolvedAvatarUrl) : null);
  const initial = (
    firstName?.[0] ||
    profile?.UserName?.[0] ||
    fallbackUser?.UserName?.[0] ||
    'S'
  ).toUpperCase();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.dragHandleWrap}>
            <View style={styles.dragHandle} />
          </View>

          <View style={styles.header}>
            <Text style={typography.h3}>Chỉnh sửa hồ sơ</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng chỉnh sửa hồ sơ"
              hitSlop={touchTarget.hitSlopSm}
            >
              <X color={colors.textSecondary} size={20} />
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {errorMsg ? (
              <View style={commonStyles.errorBanner}>
                <Text style={commonStyles.errorBannerText}>{errorMsg}</Text>
              </View>
            ) : null}

            {/* Avatar Picker */}
            <View style={styles.avatarSection}>
              <TouchableOpacity
                onPress={handlePickAvatar}
                activeOpacity={0.85}
                style={styles.avatarTouch}
                accessibilityRole="button"
                accessibilityLabel="Đổi ảnh đại diện"
              >
                {displayAvatar ? (
                  <Image source={{ uri: displayAvatar }} style={styles.avatar} contentFit="cover" />
                ) : (
                  <View style={[styles.avatar, styles.avatarPlaceholder]}>
                    <Text style={styles.avatarInitial}>{initial}</Text>
                  </View>
                )}
                <View style={styles.cameraBadge}>
                  <Camera color={colors.onPrimary} size={14} strokeWidth={2.4} />
                </View>
              </TouchableOpacity>
              <Text style={styles.avatarHint}>Chạm để đổi ảnh đại diện</Text>
            </View>

            {/* First & Last Name */}
            <View style={styles.nameRow}>
              <View style={styles.nameCol}>
                <Input
                  label="Họ"
                  placeholder="Nguyễn"
                  value={lastName}
                  onChangeText={setLastName}
                />
              </View>
              <View style={styles.nameCol}>
                <Input
                  label="Tên"
                  placeholder="Minh Anh"
                  value={firstName}
                  onChangeText={setFirstName}
                />
              </View>
            </View>

            {/* Bio */}
            <Input
              label="Tiểu sử (Bio)"
              placeholder="Giới thiệu ngắn về bạn..."
              value={bio}
              onChangeText={setBio}
              multiline
              maxLength={200}
              style={styles.bioInput}
            />

            {/* Address */}
            <Input
              label="Khu vực / Địa chỉ"
              placeholder="TP. Hồ Chí Minh, Hà Nội..."
              value={address}
              onChangeText={setAddress}
              leftIcon={<MapPin color={colors.textSecondary} size={18} />}
            />

            {/* Private Account Toggle */}
            <View style={styles.privateRow}>
              <View style={[commonStyles.row, commonStyles.flex1, { gap: 10 }]}>
                <Lock color={colors.primary} size={18} />
                <View style={commonStyles.flex1}>
                  <Text style={styles.privateTitle}>Tài khoản riêng tư</Text>
                  <Text style={styles.privateSub}>Chỉ bạn bè mới nhìn thấy khoảnh khắc của bạn</Text>
                </View>
              </View>
              <Switch
                value={isPrivate}
                onValueChange={setIsPrivate}
                trackColor={{ false: colors.surfaceLight, true: colors.primary }}
                thumbColor={colors.text}
              />
            </View>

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
    maxHeight: '88%',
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
  avatarSection: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  avatarTouch: {
    position: 'relative',
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  avatarPlaceholder: {
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: colors.primary,
    fontSize: 30,
    fontWeight: '800',
  },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
  },
  avatarHint: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 8,
  },
  nameRow: {
    flexDirection: 'row',
    gap: 12,
  },
  nameCol: {
    flex: 1,
  },
  bioInput: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  privateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginBottom: spacing.base,
  },
  privateTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  privateSub: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
});
