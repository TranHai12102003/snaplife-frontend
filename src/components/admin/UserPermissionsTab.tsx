import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import {
  Search,
  Lock,
  Unlock,
  Shield,
  Save,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Users,
  Check,
  Star,
} from 'lucide-react-native';
import { colors, radii, spacing, tabularNums } from '../../theme';
import { adminPermissionApi } from '../../api/adminPermissionApi';
import {
  ActionVModel,
  AdminUserSummaryVModel,
  RoleVModel,
  UserFunctionPermissionItemVModel,
  UserPermissionsVModel,
} from '../../types/permission.types';
import { ACTION_BITS, PERMISSION_FUNCTIONS } from '../../constants/permissions';
import { usePermission } from '../../hooks/usePermission';
import {
  combineOr,
  hasPermission,
  toBinaryString,
  toggleBit,
} from '../../utils/permissionEngine';
import { haptics } from '../../utils/haptics';
import { confirmDialog, extractApiErrorMessage } from './adminHelpers';

interface UserPermissionsTabProps {
  roles: RoleVModel[];
  actions: ActionVModel[];
  onToast: (message: string, variant?: 'success' | 'error' | 'info') => void;
}

const PAGE_SIZE = 12;

export const UserPermissionsTab: React.FC<UserPermissionsTabProps> = ({
  roles,
  actions,
  onToast,
}) => {
  const { width } = useWindowDimensions();
  const isSplit = width >= 840;
  const { can } = usePermission();

  const canActivateUser = can(PERMISSION_FUNCTIONS.USERS, ACTION_BITS.ACTIVATE);
  const canAssignUserPerms = can(PERMISSION_FUNCTIONS.USERS, ACTION_BITS.ASSIGN_REVOKE);

  // User list state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [pageNumber, setPageNumber] = useState(1);
  const [users, setUsers] = useState<AdminUserSummaryVModel[]>([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);

  // Selected user detail state
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userDetail, setUserDetail] = useState<UserPermissionsVModel | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  // Editable states
  const [editedRoles, setEditedRoles] = useState<string[]>([]);
  const [editedDirectMasks, setEditedDirectMasks] = useState<Record<string, number>>({});
  const [isSavingRoles, setIsSavingRoles] = useState(false);
  const [isSavingDirect, setIsSavingDirect] = useState(false);
  const [isTogglingActive, setIsTogglingActive] = useState(false);

  const sortedActions = useMemo(
    () =>
      [...actions]
        .filter((a) => a.IsActive)
        .sort((a, b) => a.SortOrder - b.SortOrder || a.Id - b.Id),
    [actions]
  );

  const bitWidth = useMemo(() => Math.max(9, sortedActions.length), [sortedActions.length]);

  // Debounce search text (350ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setPageNumber(1);
      setDebouncedSearch(searchInput.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadUsers = useCallback(async () => {
    setIsLoadingUsers(true);
    try {
      const res = await adminPermissionApi.getUsers({
        PageNumber: pageNumber,
        PageSize: PAGE_SIZE,
        SearchString: debouncedSearch || undefined,
      });
      if (res.IsSuccess && res.Data) {
        const list = res.Data.Records || [];
        setUsers(list);
        setTotalUsers(res.Data.TotalRecords || 0);
        // Auto-select first user on desktop split view when none selected
        if (isSplit && !selectedUserId && list.length > 0) {
          setSelectedUserId(list[0].Id);
        }
      } else {
        onToast(res.Message || 'Không thể tải danh sách người dùng.', 'error');
      }
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Lỗi khi tải danh sách người dùng.'), 'error');
    } finally {
      setIsLoadingUsers(false);
    }
  }, [pageNumber, debouncedSearch, isSplit, selectedUserId, onToast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const syncDetailState = useCallback((detail: UserPermissionsVModel) => {
    const sortedPerms = [...detail.Permissions].sort((a, b) => a.SortOrder - b.SortOrder);
    setUserDetail({ ...detail, Permissions: sortedPerms });
    setEditedRoles([...detail.Roles]);
    const masks: Record<string, number> = {};
    sortedPerms.forEach((p) => {
      masks[p.FunctionId] = p.DirectMask;
    });
    setEditedDirectMasks(masks);
  }, []);

  const loadUserDetail = useCallback(
    async (userId: string) => {
      setIsLoadingDetail(true);
      try {
        const res = await adminPermissionApi.getUserPermissions(userId, true);
        if (res.IsSuccess && res.Data) {
          syncDetailState(res.Data);
        } else {
          onToast(res.Message || 'Không thể tải chi tiết phân quyền người dùng.', 'error');
        }
      } catch (err) {
        onToast(extractApiErrorMessage(err, 'Lỗi khi tải phân quyền người dùng.'), 'error');
      } finally {
        setIsLoadingDetail(false);
      }
    },
    [syncDetailState, onToast]
  );

  useEffect(() => {
    if (selectedUserId) {
      loadUserDetail(selectedUserId);
    } else {
      setUserDetail(null);
    }
  }, [selectedUserId, loadUserDetail]);

  const rolesDirty = useMemo(() => {
    if (!userDetail) return false;
    const orig = [...userDetail.Roles].sort().join('|');
    const curr = [...editedRoles].sort().join('|');
    return orig !== curr;
  }, [userDetail, editedRoles]);

  const directDirty = useMemo(() => {
    if (!userDetail) return false;
    return userDetail.Permissions.some(
      (p) => (editedDirectMasks[p.FunctionId] ?? p.DirectMask) !== p.DirectMask
    );
  }, [userDetail, editedDirectMasks]);

  const handleToggleRole = (roleName: string) => {
    if (!canAssignUserPerms) return;
    haptics.selection();
    setEditedRoles((prev) =>
      prev.includes(roleName) ? prev.filter((r) => r !== roleName) : [...prev, roleName]
    );
  };

  const handleSaveRoles = async () => {
    if (!userDetail || !canAssignUserPerms || isSavingRoles) return;
    setIsSavingRoles(true);
    try {
      const res = await adminPermissionApi.assignUserRoles(userDetail.UserId, editedRoles);
      if (res.IsSuccess && res.Data) {
        syncDetailState(res.Data);
        haptics.success();
        onToast('Đã cập nhật vai trò người dùng.', 'success');
        loadUsers();
      } else {
        onToast(res.Message || 'Không thể cập nhật vai trò.', 'error');
      }
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Lỗi khi lưu vai trò người dùng.'), 'error');
    } finally {
      setIsSavingRoles(false);
    }
  };

  const handleToggleDirectBit = (item: UserFunctionPermissionItemVModel, actionId: number) => {
    if (!canAssignUserPerms) return;
    if (!hasPermission(item.SupportedMask, actionId)) return;
    haptics.selection();
    setEditedDirectMasks((prev) => {
      const curr = prev[item.FunctionId] ?? item.DirectMask;
      return {
        ...prev,
        [item.FunctionId]: toggleBit(curr, actionId),
      };
    });
  };

  const handleResetDirect = () => {
    if (!userDetail) return;
    haptics.light();
    const restored: Record<string, number> = {};
    userDetail.Permissions.forEach((p) => {
      restored[p.FunctionId] = p.DirectMask;
    });
    setEditedDirectMasks(restored);
  };

  const handleSaveDirect = async () => {
    if (!userDetail || !canAssignUserPerms || isSavingDirect) return;
    setIsSavingDirect(true);
    try {
      const entries = userDetail.Permissions.map((p) => ({
        FunctionId: p.FunctionId,
        PermissionMask: editedDirectMasks[p.FunctionId] ?? p.DirectMask,
      }));
      const res = await adminPermissionApi.updateUserPermissions(userDetail.UserId, entries);
      if (res.IsSuccess && res.Data) {
        syncDetailState(res.Data);
        haptics.success();
        onToast('Đã lưu quyền trực tiếp (Direct Claims).', 'success');
        loadUsers();
      } else {
        onToast(res.Message || 'Không thể lưu quyền trực tiếp.', 'error');
      }
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Lỗi khi lưu quyền trực tiếp.'), 'error');
    } finally {
      setIsSavingDirect(false);
    }
  };

  const handleToggleActive = () => {
    if (!userDetail || !canActivateUser || isTogglingActive) return;
    const nextActive = !userDetail.IsActive;
    confirmDialog(
      nextActive ? 'Mở khóa tài khoản' : 'Khóa tài khoản',
      nextActive
        ? `Cho phép "${userDetail.FullName || userDetail.UserName}" đăng nhập và sử dụng hệ thống trở lại?`
        : `Khóa tài khoản "${userDetail.FullName || userDetail.UserName}"? Mọi phiên đăng nhập hiện tại sẽ bị chặn ngay lập tức.`,
      nextActive ? 'Mở khóa' : 'Khóa',
      async () => {
        setIsTogglingActive(true);
        try {
          const res = await adminPermissionApi.setUserActive(userDetail.UserId, nextActive);
          if (res.IsSuccess) {
            haptics.medium();
            onToast(
              nextActive ? 'Đã mở khóa tài khoản người dùng.' : 'Đã khóa tài khoản người dùng.',
              'success'
            );
            await Promise.all([loadUserDetail(userDetail.UserId), loadUsers()]);
          } else {
            onToast(res.Message || 'Không thể cập nhật trạng thái tài khoản.', 'error');
          }
        } catch (err) {
          onToast(extractApiErrorMessage(err, 'Lỗi khi cập nhật trạng thái tài khoản.'), 'error');
        } finally {
          setIsTogglingActive(false);
        }
      },
      !nextActive
    );
  };

  const totalPages = Math.max(1, Math.ceil(totalUsers / PAGE_SIZE));

  const renderUserListPanel = () => (
    <View style={[styles.listPanel, isSplit && styles.listPanelSplit]}>
      {/* Search bar */}
      <View style={styles.searchBox}>
        <Search size={16} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          value={searchInput}
          onChangeText={setSearchInput}
          placeholder="Tìm theo tên, username, email..."
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

      <View style={styles.listMetaRow}>
        <Text style={styles.listMetaText}>
          Tổng cộng <Text style={styles.listMetaBold}>{totalUsers}</Text> người dùng
        </Text>
      </View>

      {isLoadingUsers ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      ) : users.length === 0 ? (
        <View style={styles.centerBox}>
          <Users size={28} color={colors.textMuted} />
          <Text style={styles.emptyText}>Không tìm thấy người dùng phù hợp.</Text>
        </View>
      ) : (
        <View style={styles.userListItems}>
          {users.map((u) => {
            const selected = u.Id === selectedUserId;
            const displayName = u.FullName || u.UserName || 'Người dùng';
            return (
              <TouchableOpacity
                key={u.Id}
                style={[styles.userRowCard, selected && styles.userRowCardSelected]}
                onPress={() => {
                  haptics.selection();
                  setSelectedUserId(u.Id);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <View style={styles.userAvatar}>
                  <Text style={styles.userAvatarText}>
                    {(displayName[0] || 'U').toUpperCase()}
                  </Text>
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: u.IsActive ? colors.success : colors.error },
                    ]}
                  />
                </View>

                <View style={styles.userRowInfo}>
                  <Text style={styles.userRowName} numberOfLines={1}>
                    {displayName}
                  </Text>
                  <Text style={styles.userRowEmail} numberOfLines={1}>
                    {u.Email || `@${u.UserName}`}
                  </Text>

                  <View style={styles.userRowBadges}>
                    {u.Roles.map((role) => (
                      <View key={role} style={styles.miniRoleBadge}>
                        <Text style={styles.miniRoleBadgeText}>{role}</Text>
                      </View>
                    ))}
                    {u.DirectPermissionCount > 0 ? (
                      <View style={styles.miniDirectBadge}>
                        <Text style={styles.miniDirectBadgeText}>
                          ★ {u.DirectPermissionCount}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Pagination */}
      {totalPages > 1 ? (
        <View style={styles.paginationRow}>
          <TouchableOpacity
            style={[styles.pageBtn, pageNumber <= 1 && styles.disabledOpacity]}
            disabled={pageNumber <= 1}
            onPress={() => setPageNumber((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft size={16} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.pageText, tabularNums]}>
            {pageNumber} / {totalPages}
          </Text>
          <TouchableOpacity
            style={[styles.pageBtn, pageNumber >= totalPages && styles.disabledOpacity]}
            disabled={pageNumber >= totalPages}
            onPress={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
          >
            <ChevronRight size={16} color={colors.text} />
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );

  const renderUserDetailPanel = () => {
    if (!selectedUserId) {
      return (
        <View style={[styles.detailPanel, styles.emptyDetailPanel]}>
          <Shield size={32} color={colors.textMuted} />
          <Text style={styles.emptyDetailTitle}>Chọn một người dùng</Text>
          <Text style={styles.emptyText}>
            Chọn tài khoản ở danh sách bên trái để xem RoleMask, DirectMask và EffectiveMask.
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.detailPanel}>
        {/* Back button on Mobile */}
        {!isSplit ? (
          <TouchableOpacity
            style={styles.mobileBackBar}
            onPress={() => {
              haptics.light();
              setSelectedUserId(null);
            }}
            accessibilityRole="button"
          >
            <ChevronLeft size={18} color={colors.primary} />
            <Text style={styles.mobileBackText}>Danh sách người dùng</Text>
          </TouchableOpacity>
        ) : null}

        {isLoadingDetail || !userDetail ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.emptyText}>Đang tải phân quyền người dùng...</Text>
          </View>
        ) : (
          <View style={styles.detailContent}>
            {/* User Header Card */}
            <View style={styles.card}>
              <View style={styles.userHeaderRow}>
                <View style={styles.userHeaderInfo}>
                  <View style={styles.userNameLine}>
                    <Text style={styles.detailName}>
                      {userDetail.FullName || userDetail.UserName || 'Người dùng'}
                    </Text>
                    <View
                      style={[
                        styles.activeBadge,
                        userDetail.IsActive ? styles.activeBadgeOn : styles.activeBadgeOff,
                      ]}
                    >
                      <Text
                        style={[
                          styles.activeBadgeText,
                          userDetail.IsActive
                            ? styles.activeBadgeTextOn
                            : styles.activeBadgeTextOff,
                        ]}
                      >
                        {userDetail.IsActive ? 'Hoạt động' : 'Đang khóa'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.detailSub}>
                    @{userDetail.UserName} · {userDetail.Email || 'Chưa có email'}
                  </Text>
                  <View style={styles.pverRow}>
                    <Text style={styles.pverLabel}>pver:</Text>
                    <Text style={styles.pverCode}>
                      {userDetail.PermissionVersion.slice(0, 12)}
                    </Text>
                  </View>
                </View>

                {canActivateUser ? (
                  <TouchableOpacity
                    style={[
                      styles.lockBtn,
                      userDetail.IsActive ? styles.lockBtnDanger : styles.lockBtnSuccess,
                      isTogglingActive && styles.disabledOpacity,
                    ]}
                    onPress={handleToggleActive}
                    disabled={isTogglingActive}
                    accessibilityRole="button"
                  >
                    {isTogglingActive ? (
                      <ActivityIndicator
                        size="small"
                        color={userDetail.IsActive ? colors.error : colors.success}
                      />
                    ) : userDetail.IsActive ? (
                      <Lock size={15} color={colors.error} />
                    ) : (
                      <Unlock size={15} color={colors.success} />
                    )}
                    <Text
                      style={[
                        styles.lockBtnText,
                        { color: userDetail.IsActive ? colors.error : colors.success },
                      ]}
                    >
                      {userDetail.IsActive ? 'Khóa tài khoản' : 'Mở khóa'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Roles Assignment Card */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View>
                  <Text style={styles.cardTitle}>Vai trò được gán (AspNetUserRoles)</Text>
                  <Text style={styles.cardSub}>
                    Tổng hợp quyền bằng phép OR bitwise giữa các vai trò.
                  </Text>
                </View>
                {canAssignUserPerms && rolesDirty ? (
                  <TouchableOpacity
                    style={[styles.primaryBtn, isSavingRoles && styles.disabledOpacity]}
                    onPress={handleSaveRoles}
                    disabled={isSavingRoles}
                  >
                    {isSavingRoles ? (
                      <ActivityIndicator size="small" color={colors.onPrimary} />
                    ) : (
                      <Save size={14} color={colors.onPrimary} />
                    )}
                    <Text style={styles.primaryBtnText}>Lưu vai trò</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={styles.roleChipsWrap}>
                {roles.map((r) => {
                  const active = editedRoles.includes(r.Name);
                  return (
                    <TouchableOpacity
                      key={r.Id}
                      style={[
                        styles.assignRoleChip,
                        active && styles.assignRoleChipActive,
                        !canAssignUserPerms && styles.disabledOpacity,
                      ]}
                      onPress={() => handleToggleRole(r.Name)}
                      disabled={!canAssignUserPerms}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: active }}
                    >
                      {active ? (
                        <Check size={14} color={colors.onPrimary} strokeWidth={3} />
                      ) : null}
                      <Text
                        style={[
                          styles.assignRoleText,
                          active && styles.assignRoleTextActive,
                        ]}
                      >
                        {r.Name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Direct Claims & Effective Mask Card */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.flex1}>
                  <Text style={styles.cardTitle}>
                    Quyền trực tiếp & Effective Mask
                  </Text>
                  <Text style={styles.cardSub}>
                    EffectiveMask = RoleMask | DirectMask (cấp bổ sung riêng cho tài khoản).
                  </Text>
                </View>

                {canAssignUserPerms ? (
                  <View style={styles.directActionsRow}>
                    {directDirty ? (
                      <TouchableOpacity
                        style={styles.secondaryBtn}
                        onPress={handleResetDirect}
                        disabled={isSavingDirect}
                      >
                        <RotateCcw size={14} color={colors.textSecondary} />
                      </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity
                      style={[
                        styles.primaryBtn,
                        (!directDirty || isSavingDirect) && styles.disabledOpacity,
                      ]}
                      onPress={handleSaveDirect}
                      disabled={!directDirty || isSavingDirect}
                    >
                      {isSavingDirect ? (
                        <ActivityIndicator size="small" color={colors.onPrimary} />
                      ) : (
                        <Save size={14} color={colors.onPrimary} />
                      )}
                      <Text style={styles.primaryBtnText}>Lưu quyền trực tiếp</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>

              {/* Legend */}
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
                  <Text style={styles.legendText}>✓ Từ Vai trò (RoleMask)</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: colors.primary }]} />
                  <Text style={styles.legendText}>★ Quyền trực tiếp (DirectMask)</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: colors.borderStrong }]} />
                  <Text style={styles.legendText}>+ Chưa cấp</Text>
                </View>
              </View>

              {/* Per-Function Cards */}
              <View style={styles.fnCardsList}>
                {userDetail.Permissions.map((item) => {
                  const currentDirect = editedDirectMasks[item.FunctionId] ?? item.DirectMask;
                  const liveEffective = combineOr([item.RoleMask, currentDirect]);
                  const supportedActions = sortedActions.filter((a) =>
                    hasPermission(item.SupportedMask, a.Id)
                  );
                  const isDirty = currentDirect !== item.DirectMask;

                  return (
                    <View
                      key={item.FunctionId}
                      style={[styles.fnPermBox, isDirty && styles.fnPermBoxDirty]}
                    >
                      <View style={styles.fnPermTop}>
                        <View style={styles.flex1}>
                          <Text style={styles.fnPermTitle}>
                            {item.ParentId ? '↳ ' : ''}
                            {item.FunctionName}
                          </Text>
                          <Text style={styles.fnPermCode}>{item.FunctionId}</Text>
                        </View>

                        <View style={styles.maskSummaryCol}>
                          <Text style={[styles.maskTriple, tabularNums]}>
                            Role: <Text style={styles.maskGreen}>{item.RoleMask}</Text> · Direct:{' '}
                            <Text style={styles.maskGold}>{currentDirect}</Text> · Eff:{' '}
                            <Text style={styles.maskWhite}>{liveEffective}</Text>
                          </Text>
                          <Text style={[styles.maskBinarySmall, tabularNums]}>
                            {toBinaryString(liveEffective, bitWidth)}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.chipWrap}>
                        {supportedActions.map((action) => {
                          const fromDirect = hasPermission(currentDirect, action.Id);
                          const fromRole = hasPermission(item.RoleMask, action.Id);

                          return (
                            <TouchableOpacity
                              key={action.Id}
                              style={[
                                styles.permChip,
                                fromDirect
                                  ? styles.permChipDirect
                                  : fromRole
                                    ? styles.permChipRole
                                    : null,
                                !canAssignUserPerms && styles.disabledOpacity,
                              ]}
                              onPress={() => handleToggleDirectBit(item, action.Id)}
                              disabled={!canAssignUserPerms}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: fromDirect || fromRole }}
                            >
                              {fromDirect ? (
                                <Star size={12} color={colors.primary} fill={colors.primary} />
                              ) : fromRole ? (
                                <Check size={12} color={colors.success} strokeWidth={3} />
                              ) : (
                                <Text style={styles.permChipPlus}>+</Text>
                              )}
                              <Text
                                style={[
                                  styles.permChipLabel,
                                  fromDirect
                                    ? styles.permChipLabelDirect
                                    : fromRole
                                      ? styles.permChipLabelRole
                                      : null,
                                ]}
                              >
                                {action.Name}
                              </Text>
                              <Text style={[styles.permChipBit, tabularNums]}>
                                {action.Id}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          </View>
        )}
      </View>
    );
  };

  if (isSplit) {
    return (
      <View style={styles.splitRow}>
        {renderUserListPanel()}
        {renderUserDetailPanel()}
      </View>
    );
  }

  return selectedUserId ? renderUserDetailPanel() : renderUserListPanel();
};

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.base,
  },
  listPanel: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  listPanelSplit: {
    width: 330,
  },
  detailPanel: {
    flex: 1,
    gap: spacing.md,
  },
  emptyDetailPanel: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 56,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  emptyDetailTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    paddingVertical: 8,
  },
  listMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  listMetaText: {
    color: colors.textMuted,
    fontSize: 12,
  },
  listMetaBold: {
    color: colors.text,
    fontWeight: '700',
  },
  centerBox: {
    paddingVertical: 36,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
  userListItems: {
    gap: 8,
  },
  userRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  userRowCardSelected: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  userAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  userAvatarText: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '800',
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: colors.background,
    position: 'absolute',
    right: -1,
    bottom: -1,
  },
  userRowInfo: {
    flex: 1,
    gap: 2,
  },
  userRowName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  userRowEmail: {
    color: colors.textMuted,
    fontSize: 12,
  },
  userRowBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 4,
  },
  miniRoleBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
  },
  miniRoleBadgeText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  miniDirectBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryTint,
  },
  miniDirectBadgeText: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: '700',
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  pageBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  mobileBackBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  mobileBackText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  detailContent: {
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.base,
    gap: spacing.md,
  },
  userHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  userHeaderInfo: {
    flex: 1,
    minWidth: 200,
    gap: 4,
  },
  userNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  detailName: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  detailSub: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  activeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  activeBadgeOn: {
    backgroundColor: colors.receiveBg,
  },
  activeBadgeOff: {
    backgroundColor: colors.oweBg,
  },
  activeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  activeBadgeTextOn: {
    color: colors.success,
  },
  activeBadgeTextOff: {
    color: colors.error,
  },
  pverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  pverLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  pverCode: {
    color: colors.info,
    fontSize: 11,
    fontFamily: 'monospace',
    backgroundColor: colors.infoBg,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  lockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  lockBtnDanger: {
    backgroundColor: colors.oweBg,
    borderColor: 'rgba(251, 113, 133, 0.35)',
  },
  lockBtnSuccess: {
    backgroundColor: colors.receiveBg,
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  lockBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  cardSub: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  directActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
  },
  primaryBtnText: {
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  secondaryBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  assignRoleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  assignRoleChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  assignRoleText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  assignRoleTextActive: {
    color: colors.onPrimary,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  fnCardsList: {
    gap: spacing.sm,
  },
  fnPermBox: {
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  fnPermBoxDirty: {
    borderColor: colors.photoPillBorder,
  },
  fnPermTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  fnPermTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  fnPermCode: {
    color: colors.textMuted,
    fontSize: 11,
    fontFamily: 'monospace',
    marginTop: 2,
  },
  maskSummaryCol: {
    alignItems: 'flex-end',
  },
  maskTriple: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  maskGreen: {
    color: colors.success,
    fontWeight: '800',
  },
  maskGold: {
    color: colors.primary,
    fontWeight: '800',
  },
  maskWhite: {
    color: colors.text,
    fontWeight: '800',
  },
  maskBinarySmall: {
    color: colors.textMuted,
    fontSize: 10,
    fontFamily: 'monospace',
    marginTop: 2,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  permChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  permChipRole: {
    backgroundColor: colors.receiveBg,
    borderColor: 'rgba(52, 211, 153, 0.45)',
  },
  permChipDirect: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  permChipPlus: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  permChipLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  permChipLabelRole: {
    color: colors.success,
    fontWeight: '700',
  },
  permChipLabelDirect: {
    color: colors.primary,
    fontWeight: '700',
  },
  permChipBit: {
    color: colors.textMuted,
    fontSize: 10,
    fontFamily: 'monospace',
  },
  disabledOpacity: {
    opacity: 0.45,
  },
});
