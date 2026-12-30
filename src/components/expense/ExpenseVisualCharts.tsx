import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { BarChart3, PieChart } from 'lucide-react-native';
import {
  ExpenseCategoryBreakdownVModel,
  FoodCalendarDayVModel,
} from '../../types/expense.types';
import { colors, radii, spacing, tabularNums } from '../../theme';
import { CategoryIcon, getCategoryVisual } from '../common/CategoryIcon';
import { formatCompactCurrency, formatCurrency, parseDateOnlyParts } from '../../utils/formatters';

interface ExpenseVisualChartsProps {
  categories: ExpenseCategoryBreakdownVModel[];
  calendarDays: FoodCalendarDayVModel[];
  showWeeklyTab: boolean;
  onSelectCategory?: (categoryId: number) => void;
}

type ChartMode = 'category' | 'weekly';

export const ExpenseVisualCharts: React.FC<ExpenseVisualChartsProps> = ({
  categories,
  calendarDays,
  showWeeklyTab,
  onSelectCategory,
}) => {
  const [mode, setMode] = useState<ChartMode>('category');

  const sortedCategories = useMemo(
    () => [...(categories || [])].sort((a, b) => b.TotalAmount - a.TotalAmount),
    [categories]
  );

  // Aggregate calendar days into Weeks 1..5 for monthly bar chart
  const weeklyTotals = useMemo(() => {
    const buckets = [
      { label: 'Tuần 1', total: 0 },
      { label: 'Tuần 2', total: 0 },
      { label: 'Tuần 3', total: 0 },
      { label: 'Tuần 4', total: 0 },
      { label: 'Tuần 5', total: 0 },
    ];
    (calendarDays || []).forEach((day) => {
      const parts = parseDateOnlyParts(day.Date);
      if (parts) {
        const idx = Math.min(Math.floor((parts.day - 1) / 7), 4);
        buckets[idx].total += day.TotalAmount || 0;
      }
    });
    // Hide week 5 if empty to keep chart clean
    const activeBuckets = buckets[4].total > 0 ? buckets : buckets.slice(0, 4);
    const maxTotal = Math.max(...activeBuckets.map((b) => b.total), 1);
    return { activeBuckets, maxTotal };
  }, [calendarDays]);

  const effectiveMode: ChartMode = showWeeklyTab ? mode : 'category';

  return (
    <View style={styles.section}>
      {/* Header + Mode Switch */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>
          {effectiveMode === 'category' ? 'Phân bổ theo danh mục' : 'So sánh theo tuần'}
        </Text>

        {showWeeklyTab ? (
          <View style={styles.modeSwitch}>
            <TouchableOpacity
              style={[styles.modeBtn, effectiveMode === 'category' && styles.modeBtnActive]}
              onPress={() => setMode('category')}
              accessibilityRole="tab"
              accessibilityState={{ selected: effectiveMode === 'category' }}
              accessibilityLabel="Xem biểu đồ theo danh mục"
            >
              <PieChart
                color={effectiveMode === 'category' ? colors.onPrimary : colors.textSecondary}
                size={15}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeBtn, effectiveMode === 'weekly' && styles.modeBtnActive]}
              onPress={() => setMode('weekly')}
              accessibilityRole="tab"
              accessibilityState={{ selected: effectiveMode === 'weekly' }}
              accessibilityLabel="Xem biểu đồ so sánh theo tuần"
            >
              <BarChart3
                color={effectiveMode === 'weekly' ? colors.onPrimary : colors.textSecondary}
                size={15}
              />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {effectiveMode === 'category' ? (
        sortedCategories.length > 0 ? (
          <>
            {/* Proportional Stacked Distribution Bar */}
            <View style={styles.stackedBar} accessibilityElementsHidden>
              {sortedCategories.map((cat, idx) => {
                const visual = getCategoryVisual(cat.CategoryName, cat.Color);
                const flexWeight = Math.max(cat.Percentage, 2);
                return (
                  <View
                    key={`${cat.CategoryName}-${idx}`}
                    style={[
                      styles.stackedSegment,
                      {
                        flex: flexWeight,
                        backgroundColor: visual.color,
                        marginRight: idx < sortedCategories.length - 1 ? 3 : 0,
                      },
                    ]}
                  />
                );
              })}
            </View>

            {/* Accessible Ranked Category Breakdown (Icon + Label + Value + %) */}
            {sortedCategories.map((cat, idx) => {
              const visual = getCategoryVisual(cat.CategoryName, cat.Color);
              const canFilter = Boolean(onSelectCategory && cat.CategoryId);
              return (
                <TouchableOpacity
                  key={`${cat.CategoryName}-${idx}`}
                  style={styles.categoryItem}
                  activeOpacity={canFilter ? 0.72 : 1}
                  disabled={!canFilter}
                  onPress={() => {
                    if (onSelectCategory && cat.CategoryId) {
                      onSelectCategory(cat.CategoryId);
                    }
                  }}
                  accessibilityRole={canFilter ? 'button' : undefined}
                  accessibilityLabel={
                    canFilter ? `Lọc lịch sử theo danh mục ${cat.CategoryName}` : undefined
                  }
                >
                  <View style={styles.categoryHeader}>
                    <View style={styles.categoryTitleRow}>
                      <View
                        style={[
                          styles.categoryIconBox,
                          { backgroundColor: `${visual.color}26` },
                        ]}
                      >
                        <CategoryIcon name={cat.CategoryName} color={visual.color} size={15} />
                      </View>
                      <Text style={styles.categoryName} numberOfLines={1}>
                        {cat.CategoryName}
                      </Text>
                    </View>

                    <View style={styles.categoryAmountRow}>
                      <Text style={[styles.categoryAmount, tabularNums]}>
                        {formatCurrency(cat.TotalAmount)}
                      </Text>
                      <Text style={[styles.categoryPercent, tabularNums]}>
                        {cat.Percentage.toFixed(0)}%
                      </Text>
                    </View>
                  </View>

                  <View style={styles.progressBarBg}>
                    <View
                      style={[
                        styles.progressBarFill,
                        {
                          width: `${Math.min(cat.Percentage, 100)}%`,
                          backgroundColor: visual.color,
                        },
                      ]}
                    />
                  </View>
                </TouchableOpacity>
              );
            })}
          </>
        ) : (
          <Text style={styles.emptyText}>Chưa có phát sinh chi tiêu trong kỳ này.</Text>
        )
      ) : (
        /* Weekly Vertical Bar Chart */
        <View style={styles.barChartWrap}>
          {weeklyTotals.activeBuckets.map((bucket) => {
            const ratio = bucket.total / weeklyTotals.maxTotal;
            const isPeak = bucket.total > 0 && bucket.total === weeklyTotals.maxTotal;
            const barHeight = Math.max(Math.round(ratio * 116), bucket.total > 0 ? 12 : 4);

            return (
              <View key={bucket.label} style={styles.barCol}>
                <Text
                  style={[
                    styles.barValueLabel,
                    tabularNums,
                    isPeak && styles.barValuePeak,
                  ]}
                  numberOfLines={1}
                >
                  {bucket.total > 0 ? formatCompactCurrency(bucket.total) : '0'}
                </Text>

                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: barHeight,
                        backgroundColor: isPeak ? colors.primary : colors.borderStrong,
                      },
                    ]}
                  />
                </View>

                <Text style={styles.barAxisLabel}>{bucket.label}</Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  section: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.base,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.pill,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 2,
  },
  modeBtn: {
    width: 34,
    height: 30,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBtnActive: {
    backgroundColor: colors.primary,
  },
  stackedBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: radii.pill,
    overflow: 'hidden',
    marginBottom: spacing.base,
    backgroundColor: colors.surfaceLight,
  },
  stackedSegment: {
    height: '100%',
    borderRadius: 4,
  },
  categoryItem: {
    marginBottom: 14,
  },
  categoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 7,
  },
  categoryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  categoryIconBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  categoryName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    flexShrink: 1,
  },
  categoryAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryAmount: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
    marginRight: 8,
  },
  categoryPercent: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    minWidth: 32,
    textAlign: 'right',
  },
  progressBarBg: {
    height: 6,
    backgroundColor: colors.surfaceLight,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 16,
  },
  barChartWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: 8,
    gap: 10,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
  },
  barValueLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 6,
  },
  barValuePeak: {
    color: colors.primary,
  },
  barTrack: {
    width: '100%',
    height: 120,
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.sm,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    padding: 3,
  },
  barFill: {
    width: '100%',
    borderRadius: 7,
  },
  barAxisLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 8,
  },
});
