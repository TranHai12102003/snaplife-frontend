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
  ActivityIndicator,
} from 'react-native';
import { X, AlertTriangle, Eye, EyeOff, UserX } from 'lucide-react-native';
import { colors, commonStyles, radii, spacing, touchTarget, typography } from '../../theme';
import { Input } from '../common/Input';
import { authApi } from '../../api/authApi';
import { useAuthStore } from '../../stores/useAuthStore';
import { extractApiErrorMessage } from '../../utils/apiError';
import { haptics } from '../../utils/haptics';
import { snapToast } from '../../utils/snapToast';

interface DeactivateAccountModalProps {
  visible: boolean;
  onClose: () => void;
}

export const DeactivateAccountModal: React.FC<DeactivateAccountModalProps> = ({
  visible,
  onClose,
}) => {
  const logout = useAuthStore((s) => s.logout);

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (visible) {
      setPassword('');
      setShowPassword(false);
      setErrorMsg('');
    }
  }, [visible]);

  const handleDeactivate = async () => {
    setErrorMsg('');
    if (!password.trim()) {
      setErrorMsg('Vui lòng nhập mật khẩu hiện tại để xác nhận.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.deactivateAccount({ Password: password });
      if (res.IsSuccess) {
        haptics.medium();
        onClose();
        await logout({ skipServerRevoke: true });
        snapToast.info('Tài khoản của bạn đã được vô hiệu hóa');
      } else {
        setErrorMsg(res.Message || 'Không thể vô hiệu hóa tài khoản.');
      }
    } catch (err: unknown) {
      setErrorMsg(extractApiErrorMessage(err, 'Mật khẩu xác nhận không chính xác.'));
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
              <UserX color={colors.error} size={19} />
              <Text style={typography.h3}>Vô hiệu hóa tài khoản</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng vô hiệu hóa tài khoản"
              hitSlop={touchTarget.hitSlopSm}
            >
              <X color={colors.textSecondary} size={20} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <View style={styles.warningCard}>
              <AlertTriangle color={colors.error} size={20} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.warningTitle}>Hành động này sẽ khóa tài khoản ngay lập tức</Text>
                <Text style={styles.warningDesc}>
                  Hồ sơ của bạn sẽ ẩn khỏi tìm kiếm và mọi thiết bị sẽ bị đăng xuất. Bạn không thể tự mở khóa bằng cách đăng nhập lại mà cần quản trị viên kích hoạt lại.
                </Text>
              </View>
            </View>

            {errorMsg ? (
              <View style={commonStyles.errorBanner}>
                <Text style={commonStyles.errorBannerText}>{errorMsg}</Text>
              </View>
            ) : null}

            <Input
              label="Nhập mật khẩu để xác nhận"
              placeholder="Mật khẩu hiện tại của bạn"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              rightIcon={
                <TouchableOpacity
                  onPress={() => setShowPassword((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  hitSlop={touchTarget.hitSlopMd}
                >
                  {showPassword ? (
                    <EyeOff color={colors.textSecondary} size={18} />
                  ) : (
                    <Eye color={colors.textSecondary} size={18} />
                  )}
                </TouchableOpacity>
              }
            />

            <TouchableOpacity
              style={[styles.destructiveBtn, isSubmitting && styles.btnDisabled]}
              disabled={isSubmitting}
              onPress={handleDeactivate}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel="Xác nhận vô hiệu hóa tài khoản"
            >
              {isSubmitting ? (
                <ActivityIndicator color={colors.white} size="small" />
              ) : (
                <Text style={styles.destructiveBtnText}>Xác nhận vô hiệu hóa tài khoản</Text>
              )}
            </TouchableOpacity>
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
  warningCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.oweBg,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    borderRadius: radii.md,
    padding: spacing.base,
    marginBottom: spacing.lg,
  },
  warningTitle: {
    color: colors.error,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  warningDesc: {
    color: colors.textSecondary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  destructiveBtn: {
    backgroundColor: colors.error,
    borderRadius: radii.md,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    paddingHorizontal: spacing.lg,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  destructiveBtnText: {
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
});
