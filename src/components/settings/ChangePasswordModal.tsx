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
import { X, Eye, EyeOff, KeyRound } from 'lucide-react-native';
import { colors, commonStyles, radii, spacing, touchTarget, typography } from '../../theme';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { authApi } from '../../api/authApi';
import { useAuthStore } from '../../stores/useAuthStore';
import { extractApiErrorMessage } from '../../utils/apiError';
import { haptics } from '../../utils/haptics';
import { snapToast } from '../../utils/snapToast';

interface ChangePasswordModalProps {
  visible: boolean;
  onClose: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ visible, onClose }) => {
  const user = useAuthStore((s) => s.user);
  const setAuth = useAuthStore((s) => s.setAuth);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (visible) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      setErrorMsg('');
    }
  }, [visible]);

  const handleSubmit = async () => {
    setErrorMsg('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setErrorMsg('Vui lòng nhập đầy đủ các trường mật khẩu.');
      return;
    }

    if (newPassword.length < 6) {
      setErrorMsg('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Mật khẩu xác nhận không khớp.');
      return;
    }

    if (currentPassword === newPassword) {
      setErrorMsg('Mật khẩu mới phải khác mật khẩu hiện tại.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.changePassword({
        CurrentPassword: currentPassword,
        NewPassword: newPassword,
        ConfirmNewPassword: confirmPassword,
      });

      if (res.IsSuccess && res.Token) {
        await setAuth(res.Token, res.User ?? user ?? undefined, res.RefreshToken);
        haptics.success();
        snapToast.success('Đã đổi mật khẩu và đăng xuất các thiết bị khác');
        onClose();
      } else {
        setErrorMsg(res.Message || 'Không thể đổi mật khẩu. Vui lòng kiểm tra lại.');
      }
    } catch (err: unknown) {
      setErrorMsg(extractApiErrorMessage(err, 'Mật khẩu hiện tại không chính xác hoặc có lỗi xảy ra.'));
    } finally {
      setIsSubmitting(false);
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
            <View style={styles.headerTitleRow}>
              <KeyRound color={colors.primary} size={19} />
              <Text style={typography.h3}>Đổi mật khẩu</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng đổi mật khẩu"
              hitSlop={touchTarget.hitSlopSm}
            >
              <X color={colors.textSecondary} size={20} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <Text style={styles.helperText}>
              Sau khi đổi mật khẩu, các thiết bị khác sẽ tự động bị đăng xuất để bảo vệ tài khoản của bạn.
            </Text>

            {errorMsg ? (
              <View style={commonStyles.errorBanner}>
                <Text style={commonStyles.errorBannerText}>{errorMsg}</Text>
              </View>
            ) : null}

            <Input
              label="Mật khẩu hiện tại"
              placeholder="Nhập mật khẩu đang dùng"
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry={!showCurrent}
              autoCapitalize="none"
              rightIcon={
                <TouchableOpacity
                  onPress={() => setShowCurrent((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={showCurrent ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
                  hitSlop={touchTarget.hitSlopMd}
                >
                  {showCurrent ? (
                    <EyeOff color={colors.textSecondary} size={18} />
                  ) : (
                    <Eye color={colors.textSecondary} size={18} />
                  )}
                </TouchableOpacity>
              }
            />

            <Input
              label="Mật khẩu mới"
              placeholder="Tối thiểu 6 ký tự"
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry={!showNew}
              autoCapitalize="none"
              rightIcon={
                <TouchableOpacity
                  onPress={() => setShowNew((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={showNew ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                  hitSlop={touchTarget.hitSlopMd}
                >
                  {showNew ? (
                    <EyeOff color={colors.textSecondary} size={18} />
                  ) : (
                    <Eye color={colors.textSecondary} size={18} />
                  )}
                </TouchableOpacity>
              }
            />

            <Input
              label="Xác nhận mật khẩu mới"
              placeholder="Nhập lại mật khẩu mới"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showConfirm}
              autoCapitalize="none"
              rightIcon={
                <TouchableOpacity
                  onPress={() => setShowConfirm((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={showConfirm ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                  hitSlop={touchTarget.hitSlopMd}
                >
                  {showConfirm ? (
                    <EyeOff color={colors.textSecondary} size={18} />
                  ) : (
                    <Eye color={colors.textSecondary} size={18} />
                  )}
                </TouchableOpacity>
              }
            />

            <Button
              title="Cập nhật mật khẩu"
              onPress={handleSubmit}
              isLoading={isSubmitting}
              size="large"
              style={{ marginTop: 6 }}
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
});
