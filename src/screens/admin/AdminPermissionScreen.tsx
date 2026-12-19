import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import {
  ArrowLeft,
  RefreshCw,
  Shield,
  ShieldAlert,
  Users,
  Layers,
  Grid3x3,
} from 'lucide-react-native';
import { colors, commonStyles, radii, spacing, touchTarget } from '../../theme';
import { adminPermissionApi } from '../../api/adminPermissionApi';
import { ActionVModel, FunctionVModel, RoleVModel } from '../../types/permission.types';
import { ACTION_BITS, PERMISSION_FUNCTIONS } from '../../constants/permissions';
import { usePermission } from '../../hooks/usePermission';
import { haptics } from '../../utils/haptics';
import { RoleMatrixTab } from '../../components/admin/RoleMatrixTab';
import { UserPermissionsTab } from '../../components/admin/UserPermissionsTab';
import { CatalogTab } from '../../components/admin/CatalogTab';

type AdminTabKey = 'roles' | 'users' | 'catalog';

interface ToastState {
  message: string;
  variant: 'success' | 'error' | 'info';
}

const FALLBACK_ACTIONS: ActionVModel[] = [
  { Id: ACTION_BITS.VIEW, Name: 'View', SortOrder: 1, IsActive: true },
  { Id: ACTION_BITS.CREATE, Name: 'Create', SortOrder: 2, IsActive: true },
  { Id: ACTION_BITS.EDIT, Name: 'Edit', SortOrder: 3, IsActive: true },
  { Id: ACTION_BITS.DELETE, Name: 'Delete', SortOrder: 4, IsActive: true },
  { Id: ACTION_BITS.ACTIVATE, Name: 'Activate', SortOrder: 5, IsActive: true },
  { Id: ACTION_BITS.ASSIGN_REVOKE, Name: 'AssignRevoke', SortOrder: 6, IsActive: true },
  { Id: ACTION_BITS.APPROVE, Name: 'Approve', SortOrder: 7, IsActive: true },
  { Id: ACTION_BITS.IMPORT_EXPORT, Name: 'ImportExport', SortOrder: 8, IsActive: true },
  { Id: ACTION_BITS.LOCK, Name: 'Lock', SortOrder: 9, IsActive: true },
];

export const AdminPermissionScreen: React.FC = () => {
  const navigation = useNavigation();
  const { can, canAccessAdmin } = usePermission();

  const canViewRoles = can(PERMISSION_FUNCTIONS.ROLES, ACTION_BITS.VIEW);
  const canViewUsers = can(PERMISSION_FUNCTIONS.USERS, ACTION_BITS.VIEW);
  const canViewFunctions = can(PERMISSION_FUNCTIONS.FUNCTIONS, ACTION_BITS.VIEW);
  const canViewActions = can(PERMISSION_FUNCTIONS.ACTIONS, ACTION_BITS.VIEW);

  const availableTabs = useMemo(() => {
    const tabs: { key: AdminTabKey; label: string }[] = [];
    if (canViewRoles) tabs.push({ key: 'roles', label: 'Vai trò & Ma trận' });
    if (canViewUsers) tabs.push({ key: 'users', label: 'Người dùng' });
    if (canViewFunctions || canViewActions) {
      tabs.push({ key: 'catalog', label: 'Chức năng & Bit' });
    }
    return tabs;
  }, [canViewRoles, canViewUsers, canViewFunctions, canViewActions]);

  const [activeTab, setActiveTab] = useState<AdminTabKey>(
    availableTabs[0]?.key ?? 'roles'
  );
  const [roles, setRoles] = useState<RoleVModel[]>([]);
  const [actions, setActions] = useState<ActionVModel[]>([]);
  const [functions, setFunctions] = useState<FunctionVModel[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string, variant: 'success' | 'error' | 'info' = 'info') => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      setToast({ message, variant });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 3200);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.key === activeTab)) {
      setActiveTab(availableTabs[0].key);
    }
  }, [availableTabs, activeTab]);

  const loadCatalogData = useCallback(
    async (refresh = false) => {
      if (!canAccessAdmin) {
        setIsInitialLoading(false);
        return;
      }
      if (refresh) setIsRefreshing(true);

      try {
        const tasks: Promise<void>[] = [];

        if (canViewRoles || canViewUsers) {
          tasks.push(
            adminPermissionApi
              .getRoles()
              .then((res) => {
                if (res.IsSuccess && res.Data) setRoles(res.Data);
              })
              .catch(() => {})
          );
        }

        if (canViewActions || canViewRoles || canViewUsers) {
          tasks.push(
            adminPermissionApi
              .getActions(false)
              .then((res) => {
                if (res.IsSuccess && res.Data && res.Data.length > 0) {
                  setActions(res.Data);
                } else {
                  setActions((prev) => (prev.length > 0 ? prev : FALLBACK_ACTIONS));
                }
              })
              .catch(() => {
                setActions((prev) => (prev.length > 0 ? prev : FALLBACK_ACTIONS));
              })
          );
        }

        if (canViewFunctions) {
          tasks.push(
            adminPermissionApi
              .getFunctions(false)
              .then((res) => {
                if (res.IsSuccess && res.Data) setFunctions(res.Data);
              })
              .catch(() => {})
          );
        }

        await Promise.all(tasks);
      } finally {
        setIsInitialLoading(false);
        setIsRefreshing(false);
      }
    },
    [canAccessAdmin, canViewRoles, canViewUsers, canViewActions, canViewFunctions]
  );

  useEffect(() => {
    loadCatalogData(false);
  }, [loadCatalogData]);

  // 403 Fail-Closed Guard
  if (!canAccessAdmin || availableTabs.length === 0) {
    return (
      <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
        <View style={styles.guardContainer}>
          <View style={styles.guardCard}>
            <View style={styles.guardIconCircle}>
              <ShieldAlert size={34} color={colors.error} />
            </View>
            <Text style={styles.guardCode}>403 · Không có quyền truy cập</Text>
            <Text style={styles.guardDesc}>
              Tài khoản hiện tại không có quyền quản trị phân quyền nhị phân. Vui lòng liên hệ
              Quản trị viên hệ thống.
            </Text>
            <TouchableOpacity
              style={styles.guardBackBtn}
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
            >
              <ArrowLeft size={16} color={colors.onPrimary} />
              <Text style={styles.guardBackText}>Quay lại</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const renderTabIcon = (key: AdminTabKey, active: boolean) => {
    const color = active ? colors.onPrimary : colors.textSecondary;
    if (key === 'roles') return <Grid3x3 size={15} color={color} />;
    if (key === 'users') return <Users size={15} color={color} />;
    return <Layers size={15} color={color} />;
  };

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      {/* Top Responsive Header */}
      <View style={styles.headerOuter}>
        <View style={styles.headerInner}>
          <View style={styles.headerLeft}>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              accessibilityLabel="Quay lại"
              hitSlop={touchTarget.hitSlopSm}
            >
              <ArrowLeft size={20} color={colors.text} />
            </TouchableOpacity>

            <View style={styles.headerTitleCol}>
              <View style={styles.headerTitleRow}>
                <Shield size={18} color={colors.primary} />
                <Text style={styles.headerTitle} numberOfLines={1}>
                  Quản trị phân quyền
                </Text>
              </View>
              <View style={styles.binaryBadge}>
                <Text style={styles.binaryBadgeText}>Binary 64-bit RBAC</Text>
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => {
              haptics.light();
              loadCatalogData(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Làm mới dữ liệu phân quyền"
            hitSlop={touchTarget.hitSlopSm}
          >
            {isRefreshing ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <RefreshCw size={18} color={colors.textSecondary} />
            )}
          </TouchableOpacity>
        </View>

        {/* Tab Bar */}
        <View style={styles.tabBarWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabBarScroll}
          >
            {availableTabs.map((tab) => {
              const active = tab.key === activeTab;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.tabPill, active && styles.tabPillActive]}
                  onPress={() => {
                    haptics.selection();
                    setActiveTab(tab.key);
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  {renderTabIcon(tab.key, active)}
                  <Text style={[styles.tabPillText, active && styles.tabPillTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>

      {/* Main Content */}
      <ScrollView
        style={commonStyles.flex1}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => loadCatalogData(true)}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {isInitialLoading ? (
          <View style={styles.initialLoading}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.initialLoadingText}>Đang tải hệ thống phân quyền...</Text>
          </View>
        ) : (
          <>
            {activeTab === 'roles' ? (
              <RoleMatrixTab
                roles={roles}
                actions={actions}
                onRolesChanged={() => loadCatalogData(false)}
                onToast={showToast}
              />
            ) : null}

            {activeTab === 'users' ? (
              <UserPermissionsTab
                roles={roles}
                actions={actions}
                onToast={showToast}
              />
            ) : null}

            {activeTab === 'catalog' ? (
              <CatalogTab
                actions={actions}
                functions={functions}
                onCatalogChanged={() => loadCatalogData(false)}
                onToast={showToast}
              />
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Floating Toast */}
      {toast ? (
        <View pointerEvents="none" style={styles.toastWrapper}>
          <View
            style={[
              styles.toastBanner,
              toast.variant === 'success'
                ? styles.toastSuccess
                : toast.variant === 'error'
                  ? styles.toastError
                  : styles.toastInfo,
            ]}
          >
            <Text
              style={[
                styles.toastText,
                toast.variant === 'success'
                  ? styles.toastTextSuccess
                  : toast.variant === 'error'
                    ? styles.toastTextError
                    : styles.toastTextInfo,
              ]}
            >
              {toast.message}
            </Text>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  headerOuter: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
  },
  headerInner: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.base,
    paddingVertical: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerTitleCol: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    flex: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  binaryBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  binaryBadgeText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBarWrapper: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    paddingHorizontal: spacing.base,
    paddingBottom: 12,
  },
  tabBarScroll: {
    gap: spacing.sm,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabPillText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  tabPillTextActive: {
    color: colors.onPrimary,
  },
  scrollContent: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    padding: spacing.base,
    paddingBottom: 96,
  },
  initialLoading: {
    paddingVertical: 64,
    alignItems: 'center',
    gap: spacing.md,
  },
  initialLoadingText: {
    color: colors.textSecondary,
    fontSize: 14,
  },

  // 403 Guard
  guardContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  guardCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  guardIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.oweBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guardCode: {
    color: colors.error,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  guardDesc: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  guardBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    marginTop: spacing.xs,
  },
  guardBackText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '800',
  },

  // Floating Toast
  toastWrapper: {
    position: 'absolute',
    left: spacing.base,
    right: spacing.base,
    bottom: 24,
    alignItems: 'center',
  },
  toastBanner: {
    maxWidth: 520,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  toastSuccess: {
    backgroundColor: '#102820',
    borderColor: colors.success,
  },
  toastError: {
    backgroundColor: '#2B131A',
    borderColor: colors.error,
  },
  toastInfo: {
    backgroundColor: '#132033',
    borderColor: colors.info,
  },
  toastText: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  toastTextSuccess: {
    color: colors.success,
  },
  toastTextError: {
    color: colors.error,
  },
  toastTextInfo: {
    color: colors.info,
  },
});
