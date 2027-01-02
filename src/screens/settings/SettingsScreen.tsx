import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Constants from 'expo-constants';
import {
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Smartphone,
  UserX,
  Lock,
  Ban,
  Wallet,
  Bell,
  FileText,
  ShieldCheck,
  Info,
  LogOut,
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
import { useAuthStore } from '../../stores/useAuthStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { MainStackParamList } from '../../navigation/MainNavigator';
import { formatCurrency } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';
import { snapAlert } from '../../utils/snapAlert';
import { snapToast } from '../../utils/snapToast';
import { ChangePasswordModal } from '../../components/settings/ChangePasswordModal';
import { DeactivateAccountModal } from '../../components/settings/DeactivateAccountModal';
import { MonthlyBudgetModal } from '../../components/settings/MonthlyBudgetModal';
import { LegalDocumentModal, LegalDocType } from '../../components/settings/LegalDocumentModal';

export const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const logout = useAuthStore((s) => s.logout);

  const isPrivate = useSettingsStore((s) => s.isPrivate);
  const monthlyExpenseBudget = useSettingsStore((s) => s.monthlyExpenseBudget);
  const inAppMessageBannerEnabled = useSettingsStore((s) => s.inAppMessageBannerEnabled);
  const isUpdatingRemote = useSettingsStore((s) => s.isUpdatingRemote);

  const fetchRemoteSettings = useSettingsStore((s) => s.fetchRemoteSettings);
  const updateRemoteSettings = useSettingsStore((s) => s.updateRemoteSettings);
  const setInAppMessageBannerEnabled = useSettingsStore((s) => s.setInAppMessageBannerEnabled);

  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showDeactivate, setShowDeactivate] = useState(false);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);

  useFocusEffect(
    useCallback(() => {
      fetchRemoteSettings();
    }, [fetchRemoteSettings])
  );

  const handleTogglePrivate = async (nextVal: boolean) => {
    haptics.selection();
    const res = await updateRemoteSettings({ IsPrivate: nextVal });
    if (res.ok) {
      snapToast.success(
        nextVal ? 'Đã bật chế độ Tài khoản riêng tư' : 'Đã chuyển sang Tài khoản công khai'
      );
    } else {
      snapToast.error(res.message || 'Không thể cập nhật quyền riêng tư.');
    }
  };

  const handleToggleBanner = async (nextVal: boolean) => {
    await setInAppMessageBannerEnabled(nextVal);
  };

  const handleLogoutAllDevices = () => {
    snapAlert.confirm({
      title: 'Đăng xuất khỏi tất cả thiết bị?',
      message:
        'Toàn bộ phiên đăng nhập trên điện thoại, máy tính và trình duyệt (bao gồm thiết bị này) sẽ bị thu hồi ngay lập tức.',
      confirmText: 'Đăng xuất tất cả',
      cancelText: 'Hủy',
      destructive: true,
      onConfirm: async () => {
        await logout({ allDevices: true });
        snapToast.info('Đã đăng xuất khỏi tất cả thiết bị');
      },
    });
  };

  const handleLogoutCurrent = () => {
    snapAlert.confirm({
      title: 'Đăng xuất',
      message: 'Bạn có chắc chắn muốn đăng xuất khỏi SnapLife?',
      confirmText: 'Đăng xuất',
      cancelText: 'Hủy',
      destructive: true,
      onConfirm: () => logout(),
    });
  };

  const appVersion = Constants.expoConfig?.version || '1.0.0';

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      <View style={commonStyles.screenHeader}>
        <View style={commonStyles.row}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Quay lại trang cá nhân"
            hitSlop={touchTarget.hitSlopSm}
          >
            <ChevronLeft color={colors.text} size={24} />
          </TouchableOpacity>
          <Text style={typography.h3}>Cài đặt</Text>
        </View>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={commonStyles.scrollContent}>
        {/* Group 1: Tài khoản & Bảo mật */}
        <Text style={styles.sectionHeader}>TÀI KHOẢN & BẢO MẬT</Text>
        <View style={styles.groupCard}>
          <TouchableOpacity
            style={styles.rowItem}
            onPress={() => {
              haptics.light();
              setShowChangePassword(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Đổi mật khẩu"
          >
            <View style={[styles.iconBox, { backgroundColor: colors.primaryTint }]}>
              <KeyRound color={colors.primary} size={18} />
            </View>
            <View style={styles.rowContent}>
              <Text style={styles.rowTitle}>Đổi mật khẩu</Text>
              <Text style={styles.rowSubtitle}>Cập nhật mật khẩu và thu hồi phiên máy khác</Text>
            </View>
            <ChevronRight color={colors.textMuted} size={18} />
          </TouchableOpacity>

          <View style={styles.rowDivider} />

          <TouchableOpacity
            style={styles.rowItem}
            onPress={() => {
              haptics.light();
              handleLogoutAllDevices();
            }}
            accessibilityRole="button"
            accessibilityLabel="Đăng xuất khỏi tất cả thiết bị"
          >
            <View style={[styles.iconBox, { backgroundColor: colors.infoBg }]}>
              <Smartphone color={colors.info} size={18} />
            </View>
            <View style={styles.rowContent}>
              <Text style={styles.rowTitle}>Đăng xuất khỏi tất cả thiết bị</Text>
              <Text style={styles.rowSubtitle}>Thu hồi ngay mọi phiên đang đăng nhập</Text>
            </View>
            <ChevronRight color={colors.textMuted} size={18} />
          </TouchableOpacity>

          <View style={styles.rowDivider} />

          <TouchableOpacity
            style={styles.rowItem}
            onPress={() => {
              haptics.light();
              setShowDeactivate(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Vô hiệu hóa tài khoản"
          >
            <View style={[styles.iconBox, { backgroundColor: colors.oweBg }]}>
              <UserX color={colors.error} size={18} />
            </View>
            <View style={styles.rowContent}>
              <Text style={[styles.rowTitle, { color: colors.error }]}>Vô hiệu hóa tài khoản</Text>
              <Text style={styles.rowSubtitle}>Tạm khóa hồ sơ và ẩn khỏi SnapLife</Text>
            </View>
            <ChevronRight color={colors.textMuted} size={18} />
          </TouchableOpacity>
        </View>

        {/* Group 2: Quyền riêng tư & Mạng xã hội */}
        <Text style={styles.sectionHeader}>QUYỀN RIÊNG TƯ & MẠNG XÃ HỘI</Text>
        <View style={styles.groupCard}>
          <View style={styles.rowItem}>
            <View style={[styles.iconBox, { backgroundColor: colors.primaryTint }]}>
              <Lock color={colors.primary} size={18} />
            </View>
            <View style={styles.rowContent}>
              <Text style={styles.rowTitle}>Tài khoản riêng tư</Text>
              <Text style={styles.rowSubtitle}>
                Ẩn khỏi tìm kiếm mờ; người lạ chỉ thấy khi nhập đúng @username
              </Text>
            </View>
            <Switch
              value={isPrivate}
              disabled={isUpdatingRemote}
              onValueChange={handleTogglePrivate}
              trackColor={{ false: colors.surfaceLight, true: colors.primary }}
              thumbColor={isPrivate ? colors.onPrimary : colors.textSecondary}
              accessibilityLabel="Tài khoản riêng tư"
            />
          </View>

          <View style={styles.rowDivider} />

          <TouchableOpacity
            style={styles.rowItem}
            onPress={() => {
              haptics.light();
              navigation.navigate('BlockedUsers');
            }}
            accessibilityRole="button"
            accessibilityLabel="Mở danh sách người dùng đã chặn"
          >
            <View style={[styles.iconBox, { backgroundColor: colors.secondaryTint }]}>
              <Ban color={colors.secondary} size={18} />
            </View>
            <View style={styles.rowContent}>
              <Text style={styles.rowTitle}>Danh sách đã chặn</Text>
              <Text style={styles.rowSubtitle}>Xem và bỏ chặn người dùng</Text>
            </View>
            <ChevronRight color={colors.textMuted} size={18} />
          </TouchableOpacity>
        </View>

        {/* Group 3: Chi tiêu & Ngân sách */}
        <Text style={styles.sectionHeader}>CHI TIÊU & NGÂN SÁCH</Text>
        <View style={styles.groupCard}>
          <TouchableOpacity
            style={styles.rowItem}
            onPress={() => {
              haptics.light();
              setShowBudgetModal(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Thiết lập hạn mức ngân sách tháng"
          >
            <View style={[styles.iconBox, { backgroundColor: colors.receiveBg }]}>
              <Wallet color={colors.receive} size={18} />
            </View>
            <View style={styles.rowContent}>
              <Text style={styles.rowTitle}>Hạn mức ngân sách tháng</Text>
              <Text style={[styles.rowSubtitle, tabularNums]}>
                {monthlyExpenseBudget && monthlyExpenseBudget > 0
                  ? `Đang đặt: ${formatCurrency(monthlyExpenseBudget)}`
                  : 'Chưa thiết lập'}
              </Text>
            </View>
            <ChevronRight color={colors.textMuted} size={18} />
          </TouchableOpacity>
        </View>

        {/* Group 4: Thông báo & Trải nghiệm */}
        <Text style={styles.sectionHeader}>THÔNG BÁO & TRẢI NGHIỆM</Text>
        <View style={styles.groupCard}>
          <View style={styles.rowItem}>
            <View style={[styles.iconBox, { backgroundColor: colors.infoBg }]}>
              <Bell color={colors.info} size={18} />
            </View>
            <View style={styles.rowContent}>
              <Text style={styles.rowTitle}>Banner tin nhắn trong ứng dụng</Text>
              <Text style={styles.rowSubtitle}>Hiện thông báo nổi khi có tin nhắn mới</Text>
            </View>
            <Switch
              value={inAppMessageBannerEnabled}
              onValueChange={handleToggleBanner}
              trackColor={{ false: colors.surfaceLight, true: colors.primary }}
              thumbColor={inAppMessageBannerEnabled ? colors.onPrimary : colors.textSecondary}
              accessibilityLabel="Banner tin nhắn trong ứng dụng"
            />
          </View>
        </View>

        {/* Group 5: Thông tin ứng dụng */}
        <Text style={styles.sectionHeader}>THÔNG TIN ỨNG DỤNG</Text>
        <View style={styles.groupCard}>
          <TouchableOpacity
            style={styles.rowItem}
            onPress={() => {
              haptics.light();
              setLegalDoc('terms');
            }}
            accessibilityRole="button"
            accessibilityLabel="Xem điều khoản sử dụng"
          >
            <View style={[styles.iconBox, { backgroundColor: colors.surfaceLight }]}>
              <FileText color={colors.textSecondary} size={18} />
            </View>
            <View style={styles.rowContent}>
              <Text style={styles.rowTitle}>Điều khoản sử dụng</Text>
            </View>
            <ChevronRight color={colors.textMuted} size={18} />
          </TouchableOpacity>

          <View style={styles.rowDivider} />

          <TouchableOpacity
            style={styles.rowItem}
            onPress={() => {
              haptics.light();
              setLegalDoc('privacy');
            }}
            accessibilityRole="button"
            accessibilityLabel="Xem chính sách quyền riêng tư"
          >
            <View style={[styles.iconBox, { backgroundColor: colors.surfaceLight }]}>
              <ShieldCheck color={colors.textSecondary} size={18} />
            </View>
            <View style={styles.rowContent}>
              <Text style={styles.rowTitle}>Chính sách quyền riêng tư</Text>
            </View>
            <ChevronRight color={colors.textMuted} size={18} />
          </TouchableOpacity>

          <View style={styles.rowDivider} />

          <View style={styles.rowItem}>
            <View style={[styles.iconBox, { backgroundColor: colors.surfaceLight }]}>
              <Info color={colors.textSecondary} size={18} />
            </View>
            <View style={styles.rowContent}>
              <Text style={styles.rowTitle}>Phiên bản ứng dụng</Text>
            </View>
            <Text style={[styles.versionText, tabularNums]}>v{appVersion}</Text>
          </View>
        </View>

        {/* Footer: Logout */}
        <TouchableOpacity
          style={styles.logoutCardBtn}
          onPress={() => {
            haptics.light();
            handleLogoutCurrent();
          }}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Đăng xuất khỏi tài khoản"
        >
          <LogOut color={colors.error} size={19} />
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </TouchableOpacity>
      </ScrollView>

      <ChangePasswordModal
        visible={showChangePassword}
        onClose={() => setShowChangePassword(false)}
      />

      <DeactivateAccountModal
        visible={showDeactivate}
        onClose={() => setShowDeactivate(false)}
      />

      <MonthlyBudgetModal
        visible={showBudgetModal}
        onClose={() => setShowBudgetModal(false)}
      />

      <LegalDocumentModal
        visible={legalDoc !== null}
        docType={legalDoc}
        onClose={() => setLegalDoc(null)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -10,
    marginRight: 4,
  },
  sectionHeader: {
    ...typography.micro,
    color: colors.textMuted,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    marginLeft: 4,
    letterSpacing: 0.6,
  },
  groupCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    paddingVertical: 14,
    minHeight: 58,
    gap: 12,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowContent: {
    flex: 1,
  },
  rowTitle: {
    color: colors.text,
    fontSize: 14.5,
    fontWeight: '700',
  },
  rowSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  rowDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: 64,
  },
  versionText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '700',
  },
  logoutCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: spacing.xl,
    minHeight: 52,
    borderRadius: radii.lg,
    backgroundColor: colors.oweBg,
    borderWidth: 1,
    borderColor: colors.errorBorder,
  },
  logoutText: {
    color: colors.error,
    fontSize: 15,
    fontWeight: '800',
  },
});
