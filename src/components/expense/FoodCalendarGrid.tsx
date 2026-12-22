import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
} from 'react-native';
import { Image } from 'expo-image';
import { Calendar, X, UtensilsCrossed, ChevronRight } from 'lucide-react-native';
import { FoodCalendarDayVModel } from '../../types/expense.types';
import { colors, radii, spacing, tabularNums, touchTarget } from '../../theme';
import { formatCompactCurrency, formatCurrency, getFullMediaUrl } from '../../utils/formatters';

interface FoodCalendarGridProps {
  year: number;
  month: number; // 1-12
  days: FoodCalendarDayVModel[];
  onViewDayExpenses?: (day: FoodCalendarDayVModel) => void;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

interface CalendarCell {
  dayNumber: number | null;
  data?: FoodCalendarDayVModel;
}

export const FoodCalendarGrid: React.FC<FoodCalendarGridProps> = ({
  year,
  month,
  days,
  onViewDayExpenses,
}) => {
  const [selectedDay, setSelectedDay] = useState<FoodCalendarDayVModel | null>(null);

  const dayMap = useMemo(() => {
    const map = new Map<number, FoodCalendarDayVModel>();
    (days || []).forEach((item) => {
      const parsed = new Date(item.Date);
      if (!Number.isNaN(parsed.getTime())) {
        map.set(parsed.getDate(), item);
      }
    });
    return map;
  }, [days]);

  const weeks = useMemo(() => {
    const firstDay = new Date(year, month - 1, 1);
    const totalDays = new Date(year, month, 0).getDate();
    // Convert JS Sunday=0..Saturday=6 to Monday=0..Sunday=6
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: CalendarCell[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ dayNumber: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      cells.push({ dayNumber: d, data: dayMap.get(d) });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dayNumber: null });
    }

    const rows: CalendarCell[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }
    return rows;
  }, [year, month, dayMap]);

  const activeDayCount = dayMap.size;
  const selectedThumb = selectedDay?.ThumbnailUrl
    ? getFullMediaUrl(selectedDay.ThumbnailUrl, 'thumb')
    : null;

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={styles.titleRow}>
          <Calendar color={colors.primary} size={18} />
          <Text style={styles.sectionTitle}>Food Calendar</Text>
        </View>
        <Text style={[styles.countBadge, tabularNums]}>{activeDayCount} ngày có Snap</Text>
      </View>

      {/* Weekday Labels */}
      <View style={styles.weekHeaderRow}>
        {WEEKDAYS.map((wd) => (
          <Text key={wd} style={styles.weekdayLabel}>
            {wd}
          </Text>
        ))}
      </View>

      {/* 7-Column Calendar Grid */}
      <View style={styles.grid}>
        {weeks.map((week, wIdx) => (
          <View key={`w-${wIdx}`} style={styles.weekRow}>
            {week.map((cell, cIdx) => {
              if (!cell.dayNumber) {
                return <View key={`empty-${wIdx}-${cIdx}`} style={styles.cellSpacer} />;
              }

              const entry = cell.data;
              const thumb = entry?.ThumbnailUrl
                ? getFullMediaUrl(entry.ThumbnailUrl, 'thumb')
                : null;
              const hasExpense = Boolean(entry && entry.TotalAmount > 0);

              return (
                <TouchableOpacity
                  key={`d-${cell.dayNumber}`}
                  activeOpacity={hasExpense ? 0.78 : 1}
                  disabled={!hasExpense}
                  onPress={() => entry && setSelectedDay(entry)}
                  accessibilityRole={hasExpense ? 'button' : 'text'}
                  accessibilityLabel={
                    hasExpense && entry
                      ? `Ngày ${cell.dayNumber}, đã chi ${formatCurrency(entry.TotalAmount)}, ${entry.Count} món`
                      : `Ngày ${cell.dayNumber}, chưa có chi tiêu`
                  }
                  style={[
                    styles.cell,
                    hasExpense && styles.cellActive,
                  ]}
                >
                  {thumb ? (
                    <Image
                      source={{ uri: thumb }}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                    />
                  ) : null}

                  {hasExpense ? <View style={styles.cellScrim} /> : null}

                  <View style={styles.cellTopRow}>
                    <Text style={[styles.dayNum, hasExpense && styles.dayNumActive]}>
                      {cell.dayNumber}
                    </Text>
                    {entry && entry.Count > 1 ? (
                      <View style={styles.multiBadge}>
                        <Text style={styles.multiBadgeText}>+{entry.Count - 1}</Text>
                      </View>
                    ) : null}
                  </View>

                  {hasExpense && entry ? (
                    <Text style={[styles.amountTiny, tabularNums]} numberOfLines={1}>
                      {formatCompactCurrency(entry.TotalAmount)}
                    </Text>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      {/* Day Detail Modal */}
      <Modal
        visible={selectedDay !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedDay(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setSelectedDay(null)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {selectedDay
                  ? `Chi tiêu ngày ${new Date(selectedDay.Date).toLocaleDateString('vi-VN')}`
                  : ''}
              </Text>
              <TouchableOpacity
                onPress={() => setSelectedDay(null)}
                style={styles.modalCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Đóng chi tiết ngày"
                hitSlop={touchTarget.hitSlopSm}
              >
                <X color={colors.textSecondary} size={20} />
              </TouchableOpacity>
            </View>

            {selectedThumb ? (
              <Image source={{ uri: selectedThumb }} style={styles.modalPhoto} contentFit="cover" />
            ) : null}

            <View style={styles.modalAmountRow}>
              <Text style={styles.modalAmountLabel}>Tổng chi trong ngày</Text>
              <Text style={[styles.modalAmountValue, tabularNums]}>
                {formatCurrency(selectedDay?.TotalAmount || 0, selectedDay?.Currency)}
              </Text>
            </View>

            <Text style={styles.modalSubLabel}>
              Danh sách món ăn ({selectedDay?.Count || 0} khoản)
            </Text>
            <View style={styles.foodList}>
              {selectedDay?.FoodNames && selectedDay.FoodNames.length > 0 ? (
                selectedDay.FoodNames.map((food, idx) => (
                  <View key={`${food}-${idx}`} style={styles.foodChip}>
                    <UtensilsCrossed color={colors.primary} size={13} />
                    <Text style={styles.foodChipText}>{food}</Text>
                  </View>
                ))
              ) : (
                <Text style={styles.noFoodText}>Khoản chi tiêu không có tên món cụ thể.</Text>
              )}
            </View>

            {onViewDayExpenses && selectedDay ? (
              <TouchableOpacity
                onPress={() => {
                  const target = selectedDay;
                  setSelectedDay(null);
                  onViewDayExpenses(target);
                }}
                style={styles.modalViewAllBtn}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Xem chi tiết các Snap trong ngày này"
              >
                <Text style={styles.modalViewAllText}>Xem các Snap ngày này</Text>
                <ChevronRight color={colors.onPrimary} size={16} />
              </TouchableOpacity>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  section: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  countBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  weekHeaderRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
  },
  grid: {
    gap: 6,
  },
  weekRow: {
    flexDirection: 'row',
    gap: 6,
  },
  cellSpacer: {
    flex: 1,
    aspectRatio: 0.88,
  },
  cell: {
    flex: 1,
    aspectRatio: 0.88,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  cellActive: {
    borderColor: colors.photoPillBorder,
    backgroundColor: colors.primaryTint,
  },
  cellScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(12, 12, 15, 0.56)',
  },
  cellTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dayNum: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
  },
  dayNumActive: {
    color: colors.text,
    fontWeight: '700',
  },
  multiBadge: {
    backgroundColor: colors.primary,
    borderRadius: 6,
    paddingHorizontal: 3,
    paddingVertical: 1,
  },
  multiBadgeText: {
    color: colors.onPrimary,
    fontSize: 8,
    fontWeight: '800',
  },
  amountTiny: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  modalCloseBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  modalPhoto: {
    width: '100%',
    height: 180,
    borderRadius: radii.md,
    marginBottom: spacing.base,
  },
  modalAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.base,
  },
  modalAmountLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  modalAmountValue: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: '800',
  },
  modalSubLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  foodList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  foodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  foodChipText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  noFoodText: {
    color: colors.textMuted,
    fontSize: 13,
  },
  modalViewAllBtn: {
    marginTop: spacing.base,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modalViewAllText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
});
