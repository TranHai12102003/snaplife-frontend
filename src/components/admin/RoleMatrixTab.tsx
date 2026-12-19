import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import {
  Plus,
  Save,
  RotateCcw,
  Trash2,
  Check,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { colors, radii, spacing, tabularNums, touchTarget } from '../../theme';
import { adminPermissionApi } from '../../api/adminPermissionApi';
import {
  ActionVModel,
  FunctionPermissionItemVModel,
  RoleVModel,
} from '../../types/permission.types';
import { ACTION_BITS, PERMISSION_FUNCTIONS } from '../../constants/permissions';
import { usePermission } from '../../hooks/usePermission';
import {
  extractBits,
  hasPermission,
  toBinaryString,
  toggleBit,
} from '../../utils/permissionEngine';
import { haptics } from '../../utils/haptics';
import {
  confirmDialog,
  extractApiErrorMessage,
  isSystemRole,
} from './adminHelpers';

interface RoleMatrixTabProps {
  roles: RoleVModel[];
  actions: ActionVModel[];
  onRolesChanged: () => Promise<void>;
  onToast: (message: string, variant?: 'success' | 'error' | 'info') => void;
}

export const RoleMatrixTab: React.FC<RoleMatrixTabProps> = ({
  roles,
  actions,
  onRolesChanged,
  onToast,
}) => {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const { can } = usePermission();

  const canCreateRole = can(PERMISSION_FUNCTIONS.ROLES, ACTION_BITS.CREATE);
  const canDeleteRole = can(PERMISSION_FUNCTIONS.ROLES, ACTION_BITS.DELETE);
  const canAssignPermissions = can(PERMISSION_FUNCTIONS.ROLES, ACTION_BITS.ASSIGN_REVOKE);

  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [matrixItems, setMatrixItems] = useState<FunctionPermissionItemVModel[]>([]);
  const [editedMasks, setEditedMasks] = useState<Record<string, number>>({});
  const [isLoadingMatrix, setIsLoadingMatrix] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Create role modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [isCreatingRole, setIsCreatingRole] = useState(false);

  const sortedActions = useMemo(
    () => [...actions].filter((a) => a.IsActive).sort((a, b) => a.SortOrder - b.SortOrder || a.Id - b.Id),
    [actions]
  );

  const bitWidth = useMemo(() => Math.max(9, sortedActions.length), [sortedActions.length]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.Id === selectedRoleId) ?? null,
    [roles, selectedRoleId]
  );

  // Auto-select first role when roles list loads or selected role disappears
  useEffect(() => {
    if (roles.length === 0) {
      setSelectedRoleId(null);
      return;
    }
    if (!selectedRoleId || !roles.some((r) => r.Id === selectedRoleId)) {
      setSelectedRoleId(roles[0].Id);
    }
  }, [roles, selectedRoleId]);

  const loadRolePermissions = useCallback(
    async (roleId: string) => {
      setIsLoadingMatrix(true);
      try {
        const res = await adminPermissionApi.getRolePermissions(roleId, true);
        if (res.IsSuccess && res.Data) {
          const items = [...res.Data.Permissions].sort((a, b) => a.SortOrder - b.SortOrder);
          setMatrixItems(items);
          const initialMasks: Record<string, number> = {};
          const initialExpanded: Record<string, boolean> = {};
          items.forEach((item, index) => {
            initialMasks[item.FunctionId] = item.PermissionMask;
            initialExpanded[item.FunctionId] = index < 3;
          });
          setEditedMasks(initialMasks);
          setExpandedIds((prev) => (Object.keys(prev).length > 0 ? prev : initialExpanded));
        } else {
          onToast(res.Message || 'Không thể tải ma trận quyền của vai trò.', 'error');
        }
      } catch (err) {
        onToast(extractApiErrorMessage(err, 'Lỗi khi tải ma trận phân quyền.'), 'error');
      } finally {
        setIsLoadingMatrix(false);
      }
    },
    [onToast]
  );

  useEffect(() => {
    if (selectedRoleId) {
      loadRolePermissions(selectedRoleId);
    }
  }, [selectedRoleId, loadRolePermissions]);

  const hasUnsavedChanges = useMemo(() => {
    return matrixItems.some(
      (item) => (editedMasks[item.FunctionId] ?? item.PermissionMask) !== item.PermissionMask
    );
  }, [matrixItems, editedMasks]);

  const handleToggleBit = (fnItem: FunctionPermissionItemVModel, actionId: number) => {
    if (!canAssignPermissions) return;
    if (!hasPermission(fnItem.SupportedMask, actionId)) return;
    haptics.selection();
    setEditedMasks((prev) => {
      const current = prev[fnItem.FunctionId] ?? fnItem.PermissionMask;
      return {
        ...prev,
        [fnItem.FunctionId]: toggleBit(current, actionId),
      };
    });
  };

  const handleToggleAllForFunction = (fnItem: FunctionPermissionItemVModel) => {
    if (!canAssignPermissions) return;
    if (fnItem.SupportedMask <= 0) return;
    haptics.light();
    setEditedMasks((prev) => {
      const current = prev[fnItem.FunctionId] ?? fnItem.PermissionMask;
      const isAllSelected = hasPermission(current, fnItem.SupportedMask);
      return {
        ...prev,
        [fnItem.FunctionId]: isAllSelected ? 0 : fnItem.SupportedMask,
      };
    });
  };

  const handleResetChanges = () => {
    haptics.light();
    const restored: Record<string, number> = {};
    matrixItems.forEach((item) => {
      restored[item.FunctionId] = item.PermissionMask;
    });
    setEditedMasks(restored);
  };

  const handleSaveMatrix = async () => {
    if (!selectedRoleId || !canAssignPermissions || isSaving) return;
    setIsSaving(true);
    try {
      const entries = matrixItems.map((item) => ({
        FunctionId: item.FunctionId,
        PermissionMask: editedMasks[item.FunctionId] ?? item.PermissionMask,
      }));
      const res = await adminPermissionApi.updateRolePermissions(selectedRoleId, entries);
      if (res.IsSuccess && res.Data) {
        const updated = [...res.Data.Permissions].sort((a, b) => a.SortOrder - b.SortOrder);
        setMatrixItems(updated);
        const syncedMasks: Record<string, number> = {};
        updated.forEach((item) => {
          syncedMasks[item.FunctionId] = item.PermissionMask;
        });
        setEditedMasks(syncedMasks);
        haptics.success();
        onToast(`Đã lưu ma trận quyền cho vai trò "${selectedRole?.Name}".`, 'success');
      } else {
        onToast(res.Message || 'Không thể lưu ma trận quyền.', 'error');
      }
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Lỗi khi lưu ma trận quyền.'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateRole = async () => {
    const trimmedName = newRoleName.trim();
    if (!trimmedName) {
      onToast('Vui lòng nhập tên vai trò.', 'error');
      return;
    }
    setIsCreatingRole(true);
    try {
      const res = await adminPermissionApi.createRole({
        Name: trimmedName,
        Description: newRoleDesc.trim() || undefined,
        IsActive: true,
      });
      if (res.IsSuccess && res.Data) {
        haptics.success();
        setIsCreateModalOpen(false);
        setNewRoleName('');
        setNewRoleDesc('');
        await onRolesChanged();
        setSelectedRoleId(res.Data.Id);
        onToast(`Đã tạo vai trò "${res.Data.Name}".`, 'success');
      } else {
        onToast(res.Message || 'Không thể tạo vai trò.', 'error');
      }
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Lỗi khi tạo vai trò.'), 'error');
    } finally {
      setIsCreatingRole(false);
    }
  };

  const handleDeleteRole = () => {
    if (!selectedRole || isSystemRole(selectedRole.Name) || !canDeleteRole) return;
    confirmDialog(
      'Xóa vai trò',
      `Bạn có chắc chắn muốn xóa vai trò "${selectedRole.Name}"? Hành động này không thể hoàn tác.`,
      'Xóa',
      async () => {
        try {
          const res = await adminPermissionApi.deleteRole(selectedRole.Id);
          if (res.IsSuccess) {
            haptics.medium();
            onToast(`Đã xóa vai trò "${selectedRole.Name}".`, 'success');
            await onRolesChanged();
          } else {
            onToast(res.Message || 'Không thể xóa vai trò.', 'error');
          }
        } catch (err) {
          onToast(extractApiErrorMessage(err, 'Lỗi khi xóa vai trò.'), 'error');
        }
      }
    );
  };

  const toggleExpand = (fnId: string) => {
    setExpandedIds((prev) => ({ ...prev, [fnId]: !prev[fnId] }));
  };

  const allExpanded = useMemo(
    () => matrixItems.length > 0 && matrixItems.every((item) => expandedIds[item.FunctionId]),
    [matrixItems, expandedIds]
  );

  const handleToggleExpandAll = () => {
    const nextVal = !allExpanded;
    const nextState: Record<string, boolean> = {};
    matrixItems.forEach((item) => {
      nextState[item.FunctionId] = nextVal;
    });
    setExpandedIds(nextState);
  };

  return (
    <View style={styles.container}>
      {/* Role Selector Bar */}
      <View style={styles.roleBarRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rolePillsContainer}
        >
          {roles.map((role) => {
            const active = role.Id === selectedRoleId;
            return (
              <TouchableOpacity
                key={role.Id}
                style={[styles.rolePill, active && styles.rolePillActive]}
                onPress={() => {
                  haptics.selection();
                  setSelectedRoleId(role.Id);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <ShieldCheck
                  size={15}
                  color={active ? colors.onPrimary : colors.primary}
                />
                <Text style={[styles.rolePillText, active && styles.rolePillTextActive]}>
                  {role.Name}
                </Text>
                <View style={[styles.roleCountBadge, active && styles.roleCountBadgeActive]}>
                  <Text
                    style={[
                      styles.roleCountText,
                      tabularNums,
                      active && styles.roleCountTextActive,
                    ]}
                  >
                    {role.UserCount}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}

          {canCreateRole ? (
            <TouchableOpacity
              style={styles.addRolePill}
              onPress={() => {
                haptics.light();
                setIsCreateModalOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Tạo vai trò mới"
            >
              <Plus size={15} color={colors.primary} />
              <Text style={styles.addRoleText}>Tạo vai trò</Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      </View>

      {/* Selected Role Action Header */}
      {selectedRole ? (
        <View style={styles.actionHeaderCard}>
          <View style={styles.actionHeaderInfo}>
            <View style={styles.roleTitleRow}>
              <Text style={styles.roleTitle}>{selectedRole.Name}</Text>
              {isSystemRole(selectedRole.Name) ? (
                <View style={styles.systemBadge}>
                  <Text style={styles.systemBadgeText}>Hệ thống</Text>
                </View>
              ) : null}
              {hasUnsavedChanges ? (
                <View style={styles.dirtyBadge}>
                  <Text style={styles.dirtyBadgeText}>Chưa lưu</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.roleSubtitle}>
              {selectedRole.Description ||
                `${selectedRole.UserCount} người dùng · Nhấn ô để bật/tắt bit quyền`}
            </Text>
          </View>

          <View style={styles.actionHeaderButtons}>
            {!isWide && matrixItems.length > 0 ? (
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={handleToggleExpandAll}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryBtnText}>
                  {allExpanded ? 'Thu gọn' : 'Mở tất cả'}
                </Text>
              </TouchableOpacity>
            ) : null}

            {canDeleteRole && !isSystemRole(selectedRole.Name) ? (
              <TouchableOpacity
                style={styles.dangerIconBtn}
                onPress={handleDeleteRole}
                accessibilityRole="button"
                accessibilityLabel="Xóa vai trò"
              >
                <Trash2 size={16} color={colors.error} />
              </TouchableOpacity>
            ) : null}

            {hasUnsavedChanges ? (
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={handleResetChanges}
                disabled={isSaving}
                accessibilityRole="button"
                accessibilityLabel="Hoàn tác thay đổi"
              >
                <RotateCcw size={14} color={colors.textSecondary} />
                <Text style={styles.secondaryBtnText}>Hoàn tác</Text>
              </TouchableOpacity>
            ) : null}

            {canAssignPermissions ? (
              <TouchableOpacity
                style={[
                  styles.saveBtn,
                  (!hasUnsavedChanges || isSaving) && styles.saveBtnDisabled,
                ]}
                onPress={handleSaveMatrix}
                disabled={!hasUnsavedChanges || isSaving}
                accessibilityRole="button"
                accessibilityLabel="Lưu ma trận phân quyền"
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Save size={15} color={colors.onPrimary} />
                )}
                <Text style={styles.saveBtnText}>
                  {isSaving ? 'Đang lưu...' : 'Lưu ma trận'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Matrix Content */}
      {isLoadingMatrix ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Đang tải ma trận nhị phân...</Text>
        </View>
      ) : matrixItems.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Chưa có chức năng nào để phân quyền.</Text>
        </View>
      ) : isWide ? (
        /* WEB & TABLET: Wide Binary Matrix Table */
        <View style={styles.tableWrapper}>
          <ScrollView horizontal showsHorizontalScrollIndicator>
            <View>
              {/* Table Header */}
              <View style={styles.tableHeaderRow}>
                <View style={styles.fnColHeader}>
                  <Text style={styles.tableHeaderText}>Chức năng (Function)</Text>
                </View>
                <View style={styles.allColHeader}>
                  <Text style={styles.tableHeaderText}>All</Text>
                </View>
                {sortedActions.map((action) => (
                  <View key={action.Id} style={styles.actionColHeader}>
                    <Text style={styles.actionColName} numberOfLines={1}>
                      {action.Name}
                    </Text>
                    <Text style={[styles.actionColBit, tabularNums]}>{action.Id}</Text>
                  </View>
                ))}
                <View style={styles.maskColHeader}>
                  <Text style={styles.tableHeaderText}>Mask / Binary</Text>
                </View>
              </View>

              {/* Table Rows */}
              {matrixItems.map((item, idx) => {
                const currentMask = editedMasks[item.FunctionId] ?? item.PermissionMask;
                const isChanged = currentMask !== item.PermissionMask;
                const isAll =
                  item.SupportedMask > 0 && hasPermission(currentMask, item.SupportedMask);
                const isChild = Boolean(item.ParentId);

                return (
                  <View
                    key={item.FunctionId}
                    style={[
                      styles.tableRow,
                      idx % 2 === 1 && styles.tableRowAlt,
                      isChanged && styles.tableRowDirty,
                    ]}
                  >
                    <View style={styles.fnColCell}>
                      <Text
                        style={[styles.fnNameText, isChild && styles.fnNameChild]}
                        numberOfLines={1}
                      >
                        {isChild ? '↳ ' : ''}
                        {item.FunctionName}
                      </Text>
                      <Text style={styles.fnCodeText}>{item.FunctionId}</Text>
                    </View>

                    <View style={styles.allColCell}>
                      {item.SupportedMask > 0 ? (
                        <TouchableOpacity
                          style={[
                            styles.allToggleBox,
                            isAll && styles.allToggleBoxActive,
                            !canAssignPermissions && styles.disabledOpacity,
                          ]}
                          onPress={() => handleToggleAllForFunction(item)}
                          disabled={!canAssignPermissions}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: isAll }}
                        >
                          {isAll ? <Check size={14} color={colors.onPrimary} /> : null}
                        </TouchableOpacity>
                      ) : (
                        <Text style={styles.unsupportedDash}>—</Text>
                      )}
                    </View>

                    {sortedActions.map((action) => {
                      const supported = hasPermission(item.SupportedMask, action.Id);
                      const granted = supported && hasPermission(currentMask, action.Id);

                      return (
                        <View key={action.Id} style={styles.actionColCell}>
                          {supported ? (
                            <TouchableOpacity
                              style={[
                                styles.bitCheckbox,
                                granted && styles.bitCheckboxActive,
                                !canAssignPermissions && styles.disabledOpacity,
                              ]}
                              onPress={() => handleToggleBit(item, action.Id)}
                              disabled={!canAssignPermissions}
                              accessibilityRole="checkbox"
                              accessibilityLabel={`${item.FunctionName} - ${action.Name}`}
                              accessibilityState={{ checked: granted }}
                            >
                              {granted ? (
                                <Check size={14} color={colors.onPrimary} strokeWidth={3} />
                              ) : null}
                            </TouchableOpacity>
                          ) : (
                            <Text style={styles.unsupportedDash}>—</Text>
                          )}
                        </View>
                      );
                    })}

                    <View style={styles.maskColCell}>
                      <Text style={[styles.maskDecText, tabularNums]}>{currentMask}</Text>
                      <Text style={[styles.maskBinText, tabularNums]}>
                        {toBinaryString(currentMask, bitWidth)}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      ) : (
        /* MOBILE: Accordion Function Cards */
        <View style={styles.mobileList}>
          {matrixItems.map((item) => {
            const currentMask = editedMasks[item.FunctionId] ?? item.PermissionMask;
            const isChanged = currentMask !== item.PermissionMask;
            const expanded = Boolean(expandedIds[item.FunctionId]);
            const supportedActions = sortedActions.filter((a) =>
              hasPermission(item.SupportedMask, a.Id)
            );
            const grantedCount = extractBits(currentMask).length;
            const isAll =
              item.SupportedMask > 0 && hasPermission(currentMask, item.SupportedMask);

            return (
              <View
                key={item.FunctionId}
                style={[styles.mobileCard, isChanged && styles.mobileCardDirty]}
              >
                <TouchableOpacity
                  style={styles.mobileCardHeader}
                  onPress={() => {
                    haptics.selection();
                    toggleExpand(item.FunctionId);
                  }}
                  accessibilityRole="button"
                >
                  <View style={styles.mobileCardTitleCol}>
                    <View style={styles.mobileTitleLine}>
                      <Text style={styles.fnNameText} numberOfLines={1}>
                        {item.ParentId ? '↳ ' : ''}
                        {item.FunctionName}
                      </Text>
                    </View>
                    <Text style={styles.fnCodeText}>
                      {item.FunctionId} · Mask: {currentMask}
                    </Text>
                  </View>

                  <View style={styles.mobileCardRight}>
                    <View
                      style={[
                        styles.countPill,
                        grantedCount > 0 && styles.countPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.countPillText,
                          tabularNums,
                          grantedCount > 0 && styles.countPillTextActive,
                        ]}
                      >
                        {grantedCount}/{supportedActions.length}
                      </Text>
                    </View>
                    {expanded ? (
                      <ChevronUp size={18} color={colors.textSecondary} />
                    ) : (
                      <ChevronDown size={18} color={colors.textSecondary} />
                    )}
                  </View>
                </TouchableOpacity>

                {expanded ? (
                  <View style={styles.mobileCardBody}>
                    {supportedActions.length === 0 ? (
                      <Text style={styles.noActionHint}>
                        Chức năng này chưa được gán Action nào.
                      </Text>
                    ) : (
                      <>
                        {canAssignPermissions ? (
                          <TouchableOpacity
                            style={styles.mobileSelectAllRow}
                            onPress={() => handleToggleAllForFunction(item)}
                            accessibilityRole="button"
                          >
                            <View
                              style={[
                                styles.allToggleBox,
                                isAll && styles.allToggleBoxActive,
                              ]}
                            >
                              {isAll ? <Check size={13} color={colors.onPrimary} /> : null}
                            </View>
                            <Text style={styles.mobileSelectAllText}>
                              {isAll ? 'Bỏ chọn tất cả quyền' : 'Chọn tất cả quyền hỗ trợ'}
                            </Text>
                          </TouchableOpacity>
                        ) : null}

                        <View style={styles.chipWrap}>
                          {supportedActions.map((action) => {
                            const granted = hasPermission(currentMask, action.Id);
                            return (
                              <TouchableOpacity
                                key={action.Id}
                                style={[
                                  styles.actionChip,
                                  granted && styles.actionChipActive,
                                  !canAssignPermissions && styles.disabledOpacity,
                                ]}
                                onPress={() => handleToggleBit(item, action.Id)}
                                disabled={!canAssignPermissions}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: granted }}
                              >
                                <Text
                                  style={[
                                    styles.actionChipIcon,
                                    granted && styles.actionChipTextActive,
                                  ]}
                                >
                                  {granted ? '✓' : '+'}
                                </Text>
                                <Text
                                  style={[
                                    styles.actionChipLabel,
                                    granted && styles.actionChipTextActive,
                                  ]}
                                >
                                  {action.Name}
                                </Text>
                                <Text
                                  style={[
                                    styles.actionChipBit,
                                    tabularNums,
                                    granted && styles.actionChipBitActive,
                                  ]}
                                >
                                  {action.Id}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>

                        <View style={styles.mobileMaskFooter}>
                          <Text style={styles.mobileMaskLabel}>Binary:</Text>
                          <Text style={[styles.maskBinText, tabularNums]}>
                            {toBinaryString(currentMask, bitWidth)}
                          </Text>
                        </View>
                      </>
                    )}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}

      {/* Create Role Modal */}
      <Modal
        visible={isCreateModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsCreateModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Tạo vai trò mới</Text>
              <TouchableOpacity
                onPress={() => setIsCreateModalOpen(false)}
                style={styles.modalCloseBtn}
                hitSlop={touchTarget.hitSlopSm}
              >
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Tên vai trò *</Text>
            <TextInput
              style={styles.input}
              value={newRoleName}
              onChangeText={setNewRoleName}
              placeholder="VD: ContentModerator, Auditor..."
              placeholderTextColor={colors.textMuted}
              autoCapitalize="words"
            />

            <Text style={styles.fieldLabel}>Mô tả</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={newRoleDesc}
              onChangeText={setNewRoleDesc}
              placeholder="Mô tả phạm vi quyền của vai trò này"
              placeholderTextColor={colors.textMuted}
              multiline
              numberOfLines={3}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setIsCreateModalOpen(false)}
                disabled={isCreatingRole}
              >
                <Text style={styles.secondaryBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, isCreatingRole && styles.saveBtnDisabled]}
                onPress={handleCreateRole}
                disabled={isCreatingRole}
              >
                {isCreatingRole ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Plus size={15} color={colors.onPrimary} />
                )}
                <Text style={styles.saveBtnText}>
                  {isCreatingRole ? 'Đang tạo...' : 'Tạo vai trò'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  roleBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rolePillsContainer: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rolePillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  rolePillText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  rolePillTextActive: {
    color: colors.onPrimary,
  },
  roleCountBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
  },
  roleCountBadgeActive: {
    backgroundColor: 'rgba(12, 12, 15, 0.2)',
  },
  roleCountText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  roleCountTextActive: {
    color: colors.onPrimary,
  },
  addRolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  addRoleText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  actionHeaderCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.base,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  actionHeaderInfo: {
    flex: 1,
    minWidth: 200,
    gap: 4,
  },
  roleTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  roleTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
  },
  roleSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  systemBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.infoBg,
  },
  systemBadgeText: {
    color: colors.info,
    fontSize: 11,
    fontWeight: '700',
  },
  dirtyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.pendingBg,
  },
  dirtyBadgeText: {
    color: colors.warning,
    fontSize: 11,
    fontWeight: '700',
  },
  actionHeaderButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryBtnText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  dangerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.oweBg,
    borderWidth: 1,
    borderColor: 'rgba(251, 113, 133, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
  },
  saveBtnDisabled: {
    opacity: 0.45,
  },
  saveBtnText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  loadingState: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: spacing.md,
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  emptyState: {
    paddingVertical: 40,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: 14,
  },

  // Wide Matrix Table
  tableWrapper: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceLight,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderStrong,
    minHeight: 52,
  },
  tableHeaderText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  fnColHeader: {
    width: 210,
    paddingHorizontal: 14,
  },
  allColHeader: {
    width: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionColHeader: {
    width: 78,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  actionColName: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '700',
  },
  actionColBit: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  maskColHeader: {
    width: 132,
    paddingHorizontal: 12,
    alignItems: 'flex-end',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tableRowAlt: {
    backgroundColor: 'rgba(255, 255, 255, 0.015)',
  },
  tableRowDirty: {
    backgroundColor: 'rgba(255, 200, 55, 0.05)',
  },
  fnColCell: {
    width: 210,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  fnNameText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  fnNameChild: {
    color: colors.textSecondary,
    fontWeight: '600',
  },
  fnCodeText: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 2,
    fontFamily: 'monospace',
  },
  allColCell: {
    width: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allToggleBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allToggleBoxActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  actionColCell: {
    width: 78,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bitCheckbox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bitCheckboxActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  unsupportedDash: {
    color: colors.borderStrong,
    fontSize: 14,
    fontWeight: '600',
  },
  maskColCell: {
    width: 132,
    paddingHorizontal: 12,
    alignItems: 'flex-end',
  },
  maskDecText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  maskBinText: {
    color: colors.textMuted,
    fontSize: 11,
    fontFamily: 'monospace',
    marginTop: 2,
  },
  disabledOpacity: {
    opacity: 0.55,
  },

  // Mobile Accordion Cards
  mobileList: {
    gap: spacing.sm,
  },
  mobileCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  mobileCardDirty: {
    borderColor: colors.photoPillBorder,
  },
  mobileCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.base,
    minHeight: 58,
  },
  mobileCardTitleCol: {
    flex: 1,
    marginRight: spacing.sm,
  },
  mobileTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mobileCardRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  countPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
  },
  countPillActive: {
    backgroundColor: colors.primaryTint,
  },
  countPillText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  countPillTextActive: {
    color: colors.primary,
  },
  mobileCardBody: {
    paddingHorizontal: spacing.base,
    paddingBottom: spacing.base,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  noActionHint: {
    color: colors.textMuted,
    fontSize: 12,
    paddingVertical: 4,
  },
  mobileSelectAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 38,
    paddingVertical: 4,
  },
  mobileSelectAllText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionChipActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  actionChipIcon: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '800',
  },
  actionChipLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  actionChipTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  actionChipBit: {
    color: colors.textMuted,
    fontSize: 11,
    fontFamily: 'monospace',
  },
  actionChipBitActive: {
    color: colors.primary,
  },
  mobileMaskFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  mobileMaskLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },

  // Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.base,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceLight,
  },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
});
