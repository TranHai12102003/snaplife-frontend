import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import {
  Plus,
  Trash2,
  SlidersHorizontal,
  Binary,
  Layers,
  Check,
  X,
} from 'lucide-react-native';
import { colors, radii, spacing, tabularNums, touchTarget } from '../../theme';
import { adminPermissionApi } from '../../api/adminPermissionApi';
import { ActionVModel, FunctionVModel } from '../../types/permission.types';
import { ACTION_BITS, PERMISSION_FUNCTIONS } from '../../constants/permissions';
import { usePermission } from '../../hooks/usePermission';
import {
  combineOr,
  isSingleBit,
  toBinaryString,
} from '../../utils/permissionEngine';
import { haptics } from '../../utils/haptics';
import {
  confirmDialog,
  extractApiErrorMessage,
  getBitExponent,
  getNextAvailableBit,
} from './adminHelpers';

interface CatalogTabProps {
  actions: ActionVModel[];
  functions: FunctionVModel[];
  onCatalogChanged: () => Promise<void>;
  onToast: (message: string, variant?: 'success' | 'error' | 'info') => void;
}

export const CatalogTab: React.FC<CatalogTabProps> = ({
  actions,
  functions,
  onCatalogChanged,
  onToast,
}) => {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const { can } = usePermission();

  const canViewActions = can(PERMISSION_FUNCTIONS.ACTIONS, ACTION_BITS.VIEW);
  const canCreateAction = can(PERMISSION_FUNCTIONS.ACTIONS, ACTION_BITS.CREATE);
  const canDeleteAction = can(PERMISSION_FUNCTIONS.ACTIONS, ACTION_BITS.DELETE);

  const canViewFunctions = can(PERMISSION_FUNCTIONS.FUNCTIONS, ACTION_BITS.VIEW);
  const canCreateFunction = can(PERMISSION_FUNCTIONS.FUNCTIONS, ACTION_BITS.CREATE);
  const canEditFunction = can(PERMISSION_FUNCTIONS.FUNCTIONS, ACTION_BITS.EDIT);
  const canDeleteFunction = can(PERMISSION_FUNCTIONS.FUNCTIONS, ACTION_BITS.DELETE);

  // Create Action Modal
  const [isActionModalOpen, setIsActionModalOpen] = useState(false);
  const [actionIdText, setActionIdText] = useState('');
  const [actionName, setActionName] = useState('');
  const [actionSortText, setActionSortText] = useState('10');
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  // Create Function Modal
  const [isFnModalOpen, setIsFnModalOpen] = useState(false);
  const [fnId, setFnId] = useState('');
  const [fnName, setFnName] = useState('');
  const [fnParentId, setFnParentId] = useState<string | null>(null);
  const [fnUrl, setFnUrl] = useState('');
  const [fnSortText, setFnSortText] = useState('10');
  const [fnSelectedActionIds, setFnSelectedActionIds] = useState<number[]>([]);
  const [isSubmittingFn, setIsSubmittingFn] = useState(false);

  // Assign Actions to Function Modal
  const [assignTargetFn, setAssignTargetFn] = useState<FunctionVModel | null>(null);
  const [assignActionIds, setAssignActionIds] = useState<number[]>([]);
  const [isSubmittingAssign, setIsSubmittingAssign] = useState(false);

  const sortedActions = useMemo(
    () => [...actions].sort((a, b) => a.SortOrder - b.SortOrder || a.Id - b.Id),
    [actions]
  );

  const sortedFunctions = useMemo(
    () => [...functions].sort((a, b) => a.SortOrder - b.SortOrder || a.Id.localeCompare(b.Id)),
    [functions]
  );

  const actionById = useMemo(() => {
    const map: Record<number, ActionVModel> = {};
    actions.forEach((a) => {
      map[a.Id] = a;
    });
    return map;
  }, [actions]);

  const rootFunctions = useMemo(
    () => sortedFunctions.filter((f) => !f.ParentId),
    [sortedFunctions]
  );

  const bitWidth = useMemo(() => Math.max(9, sortedActions.length), [sortedActions.length]);

  const openCreateActionModal = () => {
    haptics.light();
    const suggested = getNextAvailableBit(actions.map((a) => a.Id));
    setActionIdText(String(suggested));
    setActionName('');
    setActionSortText(String(actions.length + 1));
    setIsActionModalOpen(true);
  };

  const parsedActionBit = Number(actionIdText.trim());
  const isBitValid =
    actionIdText.trim().length > 0 &&
    Number.isInteger(parsedActionBit) &&
    isSingleBit(parsedActionBit);

  const handleCreateAction = async () => {
    if (!isBitValid) {
      onToast('Bit Value phải là lũy thừa của 2 (VD: 1, 2, 4, 8, 512...).', 'error');
      return;
    }
    const trimmedName = actionName.trim();
    if (!trimmedName) {
      onToast('Vui lòng nhập tên Action.', 'error');
      return;
    }
    setIsSubmittingAction(true);
    try {
      const res = await adminPermissionApi.createAction({
        Id: parsedActionBit,
        Name: trimmedName,
        SortOrder: Number(actionSortText) || 0,
        IsActive: true,
      });
      if (res.IsSuccess) {
        haptics.success();
        setIsActionModalOpen(false);
        await onCatalogChanged();
        onToast(`Đã thêm Action "${trimmedName}" (Bit ${parsedActionBit}).`, 'success');
      } else {
        onToast(res.Message || 'Không thể tạo Action.', 'error');
      }
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Lỗi khi tạo Action Bit.'), 'error');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleDeleteAction = (action: ActionVModel) => {
    confirmDialog(
      'Xóa Action Bit',
      `Xóa Action "${action.Name}" (Bit ${action.Id})? Lưu ý: Backend sẽ từ chối nếu Action đang được gán trong các chức năng.`,
      'Xóa',
      async () => {
        try {
          const res = await adminPermissionApi.deleteAction(action.Id);
          if (res.IsSuccess) {
            haptics.medium();
            await onCatalogChanged();
            onToast(`Đã xóa Action "${action.Name}".`, 'success');
          } else {
            onToast(res.Message || 'Không thể xóa Action.', 'error');
          }
        } catch (err) {
          onToast(extractApiErrorMessage(err, 'Lỗi khi xóa Action.'), 'error');
        }
      }
    );
  };

  const openCreateFunctionModal = () => {
    haptics.light();
    setFnId('');
    setFnName('');
    setFnParentId('APP');
    setFnUrl('');
    setFnSortText(String(functions.length + 1));
    setFnSelectedActionIds([ACTION_BITS.VIEW]);
    setIsFnModalOpen(true);
  };

  const toggleCreateFnAction = (actionId: number) => {
    haptics.selection();
    setFnSelectedActionIds((prev) =>
      prev.includes(actionId) ? prev.filter((id) => id !== actionId) : [...prev, actionId]
    );
  };

  const handleCreateFunction = async () => {
    const cleanId = fnId.trim().toUpperCase().replace(/\s+/g, '_');
    const cleanName = fnName.trim();
    if (!cleanId || !cleanName) {
      onToast('Vui lòng nhập đầy đủ Mã (Id) và Tên chức năng.', 'error');
      return;
    }
    setIsSubmittingFn(true);
    try {
      const res = await adminPermissionApi.createFunction({
        Id: cleanId,
        Name: cleanName,
        ParentId: fnParentId || null,
        Url: fnUrl.trim() || undefined,
        SortOrder: Number(fnSortText) || 0,
        IsActive: true,
        ActionIds: fnSelectedActionIds,
      });
      if (res.IsSuccess) {
        haptics.success();
        setIsFnModalOpen(false);
        await onCatalogChanged();
        onToast(`Đã thêm chức năng "${cleanName}" (${cleanId}).`, 'success');
      } else {
        onToast(res.Message || 'Không thể tạo chức năng.', 'error');
      }
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Lỗi khi tạo chức năng.'), 'error');
    } finally {
      setIsSubmittingFn(false);
    }
  };

  const openAssignModal = (fn: FunctionVModel) => {
    haptics.light();
    setAssignTargetFn(fn);
    setAssignActionIds([...fn.SupportedActionIds]);
  };

  const toggleAssignAction = (actionId: number) => {
    haptics.selection();
    setAssignActionIds((prev) =>
      prev.includes(actionId) ? prev.filter((id) => id !== actionId) : [...prev, actionId]
    );
  };

  const handleSaveAssignActions = async () => {
    if (!assignTargetFn || isSubmittingAssign) return;
    setIsSubmittingAssign(true);
    try {
      const res = await adminPermissionApi.assignFunctionActions(
        assignTargetFn.Id,
        assignActionIds
      );
      if (res.IsSuccess) {
        haptics.success();
        setAssignTargetFn(null);
        await onCatalogChanged();
        onToast(`Đã cập nhật danh sách Action cho "${assignTargetFn.Name}".`, 'success');
      } else {
        onToast(res.Message || 'Không thể gán Action cho chức năng.', 'error');
      }
    } catch (err) {
      onToast(extractApiErrorMessage(err, 'Lỗi khi gán Action cho chức năng.'), 'error');
    } finally {
      setIsSubmittingAssign(false);
    }
  };

  const handleDeleteFunction = (fn: FunctionVModel) => {
    confirmDialog(
      'Xóa chức năng',
      `Xóa chức năng "${fn.Name}" (${fn.Id})? Hành động này có thể bị từ chối nếu chức năng có mục con.`,
      'Xóa',
      async () => {
        try {
          const res = await adminPermissionApi.deleteFunction(fn.Id);
          if (res.IsSuccess) {
            haptics.medium();
            await onCatalogChanged();
            onToast(`Đã xóa chức năng "${fn.Name}".`, 'success');
          } else {
            onToast(res.Message || 'Không thể xóa chức năng.', 'error');
          }
        } catch (err) {
          onToast(extractApiErrorMessage(err, 'Lỗi khi xóa chức năng.'), 'error');
        }
      }
    );
  };

  return (
    <View style={styles.container}>
      {/* SECTION 1: ACTIONS (BINARY BITS) */}
      {canViewActions ? (
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <Binary size={18} color={colors.primary} />
              <View>
                <Text style={styles.sectionTitle}>Action Bits (dbo.Actions)</Text>
                <Text style={styles.sectionSub}>
                  Mỗi hành động tương ứng 1 bit duy nhất 2ⁿ (hỗ trợ tối đa 62 bit).
                </Text>
              </View>
            </View>
            {canCreateAction ? (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={openCreateActionModal}
                accessibilityRole="button"
              >
                <Plus size={15} color={colors.onPrimary} />
                <Text style={styles.primaryBtnText}>Thêm Action Bit</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.actionGrid}>
            {sortedActions.map((action) => {
              const exp = getBitExponent(action.Id);
              return (
                <View
                  key={action.Id}
                  style={[
                    styles.actionBitCard,
                    isWide ? styles.actionBitCardWide : styles.actionBitCardMobile,
                  ]}
                >
                  <View style={styles.actionBitTop}>
                    <View style={styles.bitBadge}>
                      <Text style={[styles.bitBadgeValue, tabularNums]}>{action.Id}</Text>
                      <Text style={styles.bitBadgeExp}>2^{exp}</Text>
                    </View>
                    {canDeleteAction ? (
                      <TouchableOpacity
                        style={styles.iconDeleteBtn}
                        onPress={() => handleDeleteAction(action)}
                        hitSlop={touchTarget.hitSlopSm}
                        accessibilityLabel={`Xóa ${action.Name}`}
                      >
                        <Trash2 size={14} color={colors.error} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <Text style={styles.actionBitName} numberOfLines={1}>
                    {action.Name}
                  </Text>
                  <Text style={styles.actionBitMeta}>Thứ tự: {action.SortOrder}</Text>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* SECTION 2: FUNCTIONS & ACTION IN FUNCTIONS */}
      {canViewFunctions ? (
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <Layers size={18} color={colors.primary} />
              <View>
                <Text style={styles.sectionTitle}>
                  Danh mục chức năng (dbo.Functions)
                </Text>
                <Text style={styles.sectionSub}>
                  Cấu hình SupportedMask cho từng chức năng thông qua bảng ActionInFunctions.
                </Text>
              </View>
            </View>
            {canCreateFunction ? (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={openCreateFunctionModal}
                accessibilityRole="button"
              >
                <Plus size={15} color={colors.onPrimary} />
                <Text style={styles.primaryBtnText}>Thêm Function</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.fnList}>
            {sortedFunctions.map((fn) => (
              <View key={fn.Id} style={styles.fnCard}>
                <View style={styles.fnCardTop}>
                  <View style={styles.flex1}>
                    <View style={styles.fnTitleLine}>
                      <Text style={styles.fnCardName}>
                        {fn.ParentId ? '↳ ' : ''}
                        {fn.Name}
                      </Text>
                      <View style={styles.fnCodePill}>
                        <Text style={styles.fnCodePillText}>{fn.Id}</Text>
                      </View>
                      {fn.ParentId ? (
                        <View style={styles.parentPill}>
                          <Text style={styles.parentPillText}>Parent: {fn.ParentId}</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[styles.fnMaskLine, tabularNums]}>
                      SupportedMask: <Text style={styles.fnMaskVal}>{fn.SupportedMask}</Text> ·{' '}
                      {toBinaryString(fn.SupportedMask, bitWidth)}
                    </Text>
                  </View>

                  <View style={styles.fnCardBtns}>
                    {canEditFunction ? (
                      <TouchableOpacity
                        style={styles.assignBtn}
                        onPress={() => openAssignModal(fn)}
                        accessibilityRole="button"
                      >
                        <SlidersHorizontal size={14} color={colors.primary} />
                        <Text style={styles.assignBtnText}>Gán Action</Text>
                      </TouchableOpacity>
                    ) : null}
                    {canDeleteFunction ? (
                      <TouchableOpacity
                        style={styles.dangerIconBtn}
                        onPress={() => handleDeleteFunction(fn)}
                        accessibilityRole="button"
                        accessibilityLabel={`Xóa ${fn.Name}`}
                      >
                        <Trash2 size={15} color={colors.error} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>

                <View style={styles.supportedChipsRow}>
                  {fn.SupportedActionIds.length === 0 ? (
                    <Text style={styles.noActionsText}>Chưa gán Action nào</Text>
                  ) : (
                    fn.SupportedActionIds.map((actId) => {
                      const act = actionById[actId];
                      return (
                        <View key={actId} style={styles.supportedChip}>
                          <Text style={styles.supportedChipName}>
                            {act ? act.Name : `Bit ${actId}`}
                          </Text>
                          <Text style={[styles.supportedChipBit, tabularNums]}>{actId}</Text>
                        </View>
                      );
                    })
                  )}
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* MODAL 1: CREATE ACTION BIT */}
      <Modal
        visible={isActionModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsActionModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Thêm Action Bit mới</Text>
              <TouchableOpacity
                onPress={() => setIsActionModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Giá trị Bit (lũy thừa của 2) *</Text>
            <TextInput
              style={[
                styles.input,
                actionIdText.trim().length > 0 && !isBitValid && styles.inputError,
              ]}
              value={actionIdText}
              onChangeText={setActionIdText}
              keyboardType="numeric"
              placeholder="VD: 512, 1024..."
              placeholderTextColor={colors.textMuted}
            />
            {actionIdText.trim().length > 0 ? (
              isBitValid ? (
                <Text style={styles.hintSuccess}>
                  ✓ Hợp lệ: 2^{getBitExponent(parsedActionBit)} = {parsedActionBit}
                </Text>
              ) : (
                <Text style={styles.hintError}>
                  ✕ Không hợp lệ: phải là lũy thừa của 2 (chỉ bật duy nhất 1 bit).
                </Text>
              )
            ) : null}

            <Text style={styles.fieldLabel}>Tên hành động *</Text>
            <TextInput
              style={styles.input}
              value={actionName}
              onChangeText={setActionName}
              placeholder="VD: ManageFund, Pin, Archive..."
              placeholderTextColor={colors.textMuted}
            />

            <Text style={styles.fieldLabel}>Thứ tự hiển thị</Text>
            <TextInput
              style={styles.input}
              value={actionSortText}
              onChangeText={setActionSortText}
              keyboardType="numeric"
              placeholder="10"
              placeholderTextColor={colors.textMuted}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setIsActionModalOpen(false)}
                disabled={isSubmittingAction}
              >
                <Text style={styles.secondaryBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.primaryBtn,
                  (!isBitValid || isSubmittingAction) && styles.disabledOpacity,
                ]}
                onPress={handleCreateAction}
                disabled={!isBitValid || isSubmittingAction}
              >
                {isSubmittingAction ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Plus size={15} color={colors.onPrimary} />
                )}
                <Text style={styles.primaryBtnText}>Thêm Bit</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 2: CREATE FUNCTION */}
      <Modal
        visible={isFnModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsFnModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.modalCardTall]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Thêm Function mới</Text>
              <TouchableOpacity
                onPress={() => setIsFnModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalScroll}>
              <Text style={styles.fieldLabel}>Mã Function (Id) *</Text>
              <TextInput
                style={styles.input}
                value={fnId}
                onChangeText={setFnId}
                placeholder="VD: REPORTS, AUDIT_LOGS..."
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
              />

              <Text style={styles.fieldLabel}>Tên hiển thị *</Text>
              <TextInput
                style={styles.input}
                value={fnName}
                onChangeText={setFnName}
                placeholder="VD: Báo cáo vi phạm"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={styles.fieldLabel}>Nhóm cha (ParentId)</Text>
              <View style={styles.parentSelectRow}>
                <TouchableOpacity
                  style={[styles.parentOption, fnParentId === null && styles.parentOptionActive]}
                  onPress={() => setFnParentId(null)}
                >
                  <Text
                    style={[
                      styles.parentOptionText,
                      fnParentId === null && styles.parentOptionTextActive,
                    ]}
                  >
                    Gốc (None)
                  </Text>
                </TouchableOpacity>
                {rootFunctions.map((root) => (
                  <TouchableOpacity
                    key={root.Id}
                    style={[
                      styles.parentOption,
                      fnParentId === root.Id && styles.parentOptionActive,
                    ]}
                    onPress={() => setFnParentId(root.Id)}
                  >
                    <Text
                      style={[
                        styles.parentOptionText,
                        fnParentId === root.Id && styles.parentOptionTextActive,
                      ]}
                    >
                      {root.Id}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>URL / Route (tùy chọn)</Text>
              <TextInput
                style={styles.input}
                value={fnUrl}
                onChangeText={setFnUrl}
                placeholder="/admin/reports"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
              />

              <Text style={styles.fieldLabel}>
                Action Bits hỗ trợ (SupportedMask = {combineOr(fnSelectedActionIds)})
              </Text>
              <View style={styles.modalChipGrid}>
                {sortedActions.map((act) => {
                  const selected = fnSelectedActionIds.includes(act.Id);
                  return (
                    <TouchableOpacity
                      key={act.Id}
                      style={[styles.modalActionChip, selected && styles.modalActionChipActive]}
                      onPress={() => toggleCreateFnAction(act.Id)}
                    >
                      {selected ? (
                        <Check size={13} color={colors.onPrimary} strokeWidth={3} />
                      ) : null}
                      <Text
                        style={[
                          styles.modalActionChipText,
                          selected && styles.modalActionChipTextActive,
                        ]}
                      >
                        {act.Name} ({act.Id})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setIsFnModalOpen(false)}
                disabled={isSubmittingFn}
              >
                <Text style={styles.secondaryBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, isSubmittingFn && styles.disabledOpacity]}
                onPress={handleCreateFunction}
                disabled={isSubmittingFn}
              >
                {isSubmittingFn ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Plus size={15} color={colors.onPrimary} />
                )}
                <Text style={styles.primaryBtnText}>Tạo Function</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL 3: ASSIGN ACTIONS TO FUNCTION */}
      <Modal
        visible={Boolean(assignTargetFn)}
        transparent
        animationType="fade"
        onRequestClose={() => setAssignTargetFn(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.flex1}>
                <Text style={styles.modalTitle}>Gán Action cho chức năng</Text>
                {assignTargetFn ? (
                  <Text style={styles.modalSubtitle}>
                    {assignTargetFn.Name} ({assignTargetFn.Id})
                  </Text>
                ) : null}
              </View>
              <TouchableOpacity
                onPress={() => setAssignTargetFn(null)}
                style={styles.modalCloseBtn}
              >
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.previewMaskBanner}>
              <Text style={styles.previewMaskLabel}>SupportedMask mới:</Text>
              <Text style={[styles.previewMaskVal, tabularNums]}>
                {combineOr(assignActionIds)} ({toBinaryString(combineOr(assignActionIds), bitWidth)})
              </Text>
            </View>

            <View style={styles.modalChipGrid}>
              {sortedActions.map((act) => {
                const selected = assignActionIds.includes(act.Id);
                return (
                  <TouchableOpacity
                    key={act.Id}
                    style={[styles.modalActionChip, selected && styles.modalActionChipActive]}
                    onPress={() => toggleAssignAction(act.Id)}
                  >
                    {selected ? (
                      <Check size={13} color={colors.onPrimary} strokeWidth={3} />
                    ) : null}
                    <Text
                      style={[
                        styles.modalActionChipText,
                        selected && styles.modalActionChipTextActive,
                      ]}
                    >
                      {act.Name} ({act.Id})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setAssignTargetFn(null)}
                disabled={isSubmittingAssign}
              >
                <Text style={styles.secondaryBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, isSubmittingAssign && styles.disabledOpacity]}
                onPress={handleSaveAssignActions}
                disabled={isSubmittingAssign}
              >
                {isSubmittingAssign ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Check size={15} color={colors.onPrimary} />
                )}
                <Text style={styles.primaryBtnText}>Lưu cấu hình</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  container: {
    gap: spacing.base,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.base,
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 220,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  sectionSub: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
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
    fontSize: 13,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 38,
    paddingHorizontal: 14,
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
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  actionBitCard: {
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 6,
  },
  actionBitCardWide: {
    width: '18.8%',
    minWidth: 145,
  },
  actionBitCardMobile: {
    width: '48%',
  },
  actionBitTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bitBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
    backgroundColor: colors.primaryTint,
  },
  bitBadgeValue: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '800',
    fontFamily: 'monospace',
  },
  bitBadgeExp: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: 'monospace',
  },
  iconDeleteBtn: {
    padding: 4,
  },
  actionBitName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  actionBitMeta: {
    color: colors.textMuted,
    fontSize: 11,
  },

  // Functions List
  fnList: {
    gap: spacing.sm,
  },
  fnCard: {
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  fnCardTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  fnTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  fnCardName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  fnCodePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.surfaceLight,
  },
  fnCodePillText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  parentPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.infoBg,
  },
  parentPillText: {
    color: colors.info,
    fontSize: 10,
    fontWeight: '700',
  },
  fnMaskLine: {
    color: colors.textMuted,
    fontSize: 11,
    fontFamily: 'monospace',
    marginTop: 4,
  },
  fnMaskVal: {
    color: colors.text,
    fontWeight: '700',
  },
  fnCardBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  assignBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radii.sm,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  assignBtnText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  dangerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    backgroundColor: colors.oweBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportedChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  noActionsText: {
    color: colors.textMuted,
    fontSize: 12,
    fontStyle: 'italic',
  },
  supportedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  supportedChipName: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  supportedChipBit: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'monospace',
  },

  // Modals
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.base,
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  modalCardTall: {
    maxHeight: '86%',
  },
  modalScroll: {
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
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
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
  },
  inputError: {
    borderColor: colors.error,
  },
  hintSuccess: {
    color: colors.success,
    fontSize: 12,
    fontWeight: '600',
  },
  hintError: {
    color: colors.error,
    fontSize: 12,
    fontWeight: '600',
  },
  parentSelectRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  parentOption: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  parentOptionActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  parentOptionText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  parentOptionTextActive: {
    color: colors.onPrimary,
  },
  modalChipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  modalActionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalActionChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  modalActionChipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  modalActionChipTextActive: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
  previewMaskBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  previewMaskLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  previewMaskVal: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
    fontFamily: 'monospace',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  disabledOpacity: {
    opacity: 0.45,
  },
});
