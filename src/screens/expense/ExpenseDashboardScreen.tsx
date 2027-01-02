import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import {
  Wallet,
  ChevronLeft,
  ChevronRight,
  ReceiptText,
  Tag,
  History,
  CheckCircle2,
  AlertTriangle,
  Edit3,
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
import { expenseApi } from '../../api/expenseApi';
import { ExpenseSummaryVModel, FoodCalendarDayVModel } from '../../types/expense.types';
import { formatCurrency, formatDate, getFullMediaUrl, parseDateOnlyParts } from '../../utils/formatters';
import { CategoryIcon } from '../../components/common/CategoryIcon';
import { DashboardSkeleton } from '../../components/common/Skeleton';
import { FoodCalendarGrid } from '../../components/expense/FoodCalendarGrid';
import { ExpenseVisualCharts } from '../../components/expense/ExpenseVisualCharts';
import { CategoryManagementModal } from '../../components/expense/CategoryManagementModal';
import { QuickCategoryModal } from '../../components/expense/QuickCategoryModal';
import { MonthlyBudgetModal } from '../../components/settings/MonthlyBudgetModal';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { haptics } from '../../utils/haptics';
import { MainStackParamList } from '../../navigation/MainNavigator';

type PeriodMode = 'today' | 'week' | 'month';

const PERIOD_TABS: { key: PeriodMode; label: string }[] = [
  { key: 'today', label: 'Hôm nay' },
  { key: 'week', label: 'Tuần này' },
  { key: 'month', label: 'Tháng này' },
];

function computeDateRange(period: PeriodMode, anchorDate: Date): { from: Date; to: Date } {
  const now = new Date();
  if (period === 'today') {
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    return { from, to };
  }
  if (period === 'week') {
    const dayOfWeek = (now.getDay() + 6) % 7; // Monday = 0
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek, 0, 0, 0);
    const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6, 23, 59, 59);
    return { from, to };
  }
  const year = anchorDate.getFullYear();
  const month = anchorDate.getMonth();
  const from = new Date(year, month, 1, 0, 0, 0);
  const to = new Date(year, month + 1, 0, 23, 59, 59);
  return { from, to };
}

export const ExpenseDashboardScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const [period, setPeriod] = useState<PeriodMode>('month');
  const [summary, setSummary] = useState<ExpenseSummaryVModel | null>(null);
  const [calendarDays, setCalendarDays] = useState<FoodCalendarDayVModel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [currentDate, setCurrentDate] = useState(new Date());
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isCreateCategoryOpen, setIsCreateCategoryOpen] = useState(false);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);

  const monthlyExpenseBudget = useSettingsStore((s) => s.monthlyExpenseBudget);
  const fetchRemoteSettings = useSettingsStore((s) => s.fetchRemoteSettings);

  const currentMonth = currentDate.getMonth() + 1;
  const currentYear = currentDate.getFullYear();

  const loadData = useCallback(
    async (refresh = false) => {
      if (refresh) setIsRefreshing(true);
      try {
        const { from, to } = computeDateRange(period, currentDate);

        const [summaryRes, calendarRes] = await Promise.all([
          expenseApi.getSummary(from.toISOString(), to.toISOString()),
          expenseApi.getFoodCalendar(currentYear, currentMonth),
        ]);

        if (summaryRes.IsSuccess && summaryRes.Data) {
          setSummary(summaryRes.Data);
        }
        if (calendarRes.IsSuccess && calendarRes.Data) {
          setCalendarDays(calendarRes.Data);
        }
      } catch (error) {
        console.warn('Failed to load expense summary:', error);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [period, currentDate, currentYear, currentMonth]
  );

  useFocusEffect(
    useCallback(() => {
      loadData();
      fetchRemoteSettings();
    }, [loadData, fetchRemoteSettings])
  );

  const onRefresh = useCallback(() => {
    loadData(true);
  }, [loadData]);

  const changeMonth = (direction: -1 | 1) => {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      next.setMonth(prev.getMonth() + direction);
      return next;
    });
  };

  const openDayHistory = useCallback(
    (day: FoodCalendarDayVModel) => {
      const parts = parseDateOnlyParts(day.Date);
      if (!parts) {
        navigation.navigate('ExpenseHistory');
        return;
      }
      const from = new Date(parts.year, parts.month - 1, parts.day, 0, 0, 0);
      const to = new Date(parts.year, parts.month - 1, parts.day, 23, 59, 59, 999);
      const dd = String(parts.day).padStart(2, '0');
      const mm = String(parts.month).padStart(2, '0');
      haptics.light();
      navigation.navigate('ExpenseHistory', {
        initialFromDate: from.toISOString(),
        initialToDate: to.toISOString(),
        initialDateLabel: `Ngày ${dd}/${mm}/${parts.year}`,
      });
    },
    [navigation]
  );

  const heroSubtitle =
    period === 'today'
      ? 'Tổng chi tiêu hôm nay'
      : period === 'week'
      ? 'Tổng chi tiêu tuần này'
      : `Tổng chi tiêu Tháng ${currentMonth}/${currentYear}`;

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      {/* Header with Quick Actions, Period Switcher & Month Selector */}
      <View style={styles.header}>
        <View style={styles.headerActionsRow}>
          <TouchableOpacity
            onPress={() => {
              haptics.light();
              setIsCategoryModalOpen(true);
            }}
            style={styles.headerActionBtn}
            accessibilityRole="button"
            accessibilityLabel="Quản lý danh mục chi tiêu"
            hitSlop={touchTarget.hitSlopSm}
          >
            <Tag color={colors.primary} size={16} />
            <Text style={styles.headerActionText}>Danh mục</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              haptics.light();
              navigation.navigate('ExpenseHistory');
            }}
            style={styles.headerActionBtn}
            accessibilityRole="button"
            accessibilityLabel="Xem toàn bộ lịch sử chi tiêu"
            hitSlop={touchTarget.hitSlopSm}
          >
            <History color={colors.text} size={16} />
            <Text style={styles.headerActionText}>Lịch sử</Text>
          </TouchableOpacity>
        </View>

        {/* Period Segmented Tabs */}
        <View style={styles.periodBar}>
          {PERIOD_TABS.map((tab) => {
            const active = period === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.periodTab, active && styles.periodTabActive]}
                onPress={() => setPeriod(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.periodTabText, active && styles.periodTabTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Month Selector (shown in Month mode, >=44pt arrows) */}
        {period === 'month' ? (
          <View style={[commonStyles.rowBetween, styles.monthSelector]}>
            <TouchableOpacity
              onPress={() => changeMonth(-1)}
              style={styles.arrowBtn}
              accessibilityRole="button"
              accessibilityLabel="Tháng trước"
              hitSlop={touchTarget.hitSlopSm}
            >
              <ChevronLeft color={colors.text} size={20} />
            </TouchableOpacity>
            <Text style={[styles.monthText, tabularNums]}>
              Tháng {currentMonth}/{currentYear}
            </Text>
            <TouchableOpacity
              onPress={() => changeMonth(1)}
              style={styles.arrowBtn}
              accessibilityRole="button"
              accessibilityLabel="Tháng sau"
              hitSlop={touchTarget.hitSlopSm}
            >
              <ChevronRight color={colors.text} size={20} />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {isLoading ? (
        <DashboardSkeleton />
      ) : (
        <ScrollView
          contentContainerStyle={commonStyles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        >
          {/* Main Hero Stats Card */}
          <View style={[commonStyles.card, styles.heroCard]}>
            <View style={[commonStyles.row, { marginBottom: 8 }]}>
              <View style={styles.statIconBadge}>
                <Wallet color={colors.primary} size={20} />
              </View>
              <Text style={styles.statSubtitle}>{heroSubtitle}</Text>
            </View>

            <Text style={typography.displayAmount}>
              {formatCurrency(summary?.TotalAmount || 0, summary?.Currency)}
            </Text>

            <View style={styles.statsDivider} />

            <View style={styles.statsRow}>
              <View style={styles.statCol}>
                <Text style={styles.statColLabel}>Trung bình / ngày</Text>
                <Text style={[styles.statColValue, tabularNums]}>
                  {formatCurrency(summary?.DailyAverage || 0, summary?.Currency)}
                </Text>
              </View>
              <View style={styles.statCol}>
                <Text style={styles.statColLabel}>Số lần chi</Text>
                <Text style={[styles.statColValue, tabularNums]}>
                  {summary?.TotalExpenses || 0} lần
                </Text>
              </View>
            </View>

            {/* Monthly Expense Budget Progress (shown in Month tab when budget > 0) */}
            {period === 'month' && monthlyExpenseBudget && monthlyExpenseBudget > 0 ? (() => {
              const spent = summary?.TotalAmount || 0;
              const pct = (spent / monthlyExpenseBudget) * 100;
              const clampedPct = Math.min(Math.max(pct, 0), 100);
              const isOver = pct >= 100;
              const isWarning = !isOver && pct >= 80;
              const barColor = isOver
                ? colors.owe
                : isWarning
                ? colors.warning
                : colors.receive;
              const badgeBg = isOver
                ? colors.oweBg
                : isWarning
                ? colors.pendingBg
                : colors.receiveBg;
              const diff = Math.abs(monthlyExpenseBudget - spent);
              const statusText = isOver
                ? `Đã vượt ngân sách ${formatCurrency(diff, summary?.Currency)}`
                : isWarning
                ? `Sắp chạm hạn mức · còn ${formatCurrency(diff, summary?.Currency)}`
                : `Còn lại ${formatCurrency(diff, summary?.Currency)}`;

              return (
                <View style={styles.budgetWrap}>
                  <View style={styles.statsDivider} />
                  <View style={commonStyles.rowBetween}>
                    <Text style={styles.budgetHeaderLabel}>
                      Ngân sách tháng ({Math.round(pct)}%)
                    </Text>
                    <TouchableOpacity
                      style={styles.budgetEditBtn}
                      onPress={() => {
                        haptics.light();
                        setIsBudgetModalOpen(true);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Chỉnh sửa hạn mức ngân sách tháng"
                      hitSlop={touchTarget.hitSlopSm}
                    >
                      <Text style={[styles.budgetLimitText, tabularNums]}>
                        {formatCurrency(monthlyExpenseBudget, summary?.Currency)}
                      </Text>
                      <Edit3 color={colors.primary} size={13} />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.budgetTrack}>
                    <View
                      style={[
                        styles.budgetFill,
                        { width: `${clampedPct}%`, backgroundColor: barColor },
                      ]}
                    />
                  </View>

                  <View style={[styles.budgetStatusPill, { backgroundColor: badgeBg }]}>
                    {isOver || isWarning ? (
                      <AlertTriangle color={barColor} size={14} />
                    ) : (
                      <CheckCircle2 color={barColor} size={14} />
                    )}
                    <Text style={[styles.budgetStatusText, tabularNums, { color: barColor }]}>
                      {statusText}
                    </Text>
                  </View>
                </View>
              );
            })() : null}
          </View>

          {/* Accessible Category Distribution + Weekly Bar Chart */}
          <ExpenseVisualCharts
            categories={summary?.Categories || []}
            calendarDays={calendarDays}
            showWeeklyTab={period === 'month'}
            onSelectCategory={(categoryId) => {
              haptics.light();
              navigation.navigate('ExpenseHistory', { initialCategoryId: categoryId });
            }}
          />

          {/* Visual Food Calendar (Monthly view) */}
          {period === 'month' ? (
            <FoodCalendarGrid
              year={currentYear}
              month={currentMonth}
              days={calendarDays}
              onViewDayExpenses={openDayHistory}
              onSelectPost={(postId) => navigation.navigate('PostDetail', { postId })}
            />
          ) : null}

          {/* Recent Visual Expense Items */}
          <View style={styles.section}>
            <View style={[commonStyles.rowBetween, { marginBottom: spacing.base }]}>
              <View style={[commonStyles.row, { gap: 8, flex: 1 }]}>
                <ReceiptText color={colors.primary} size={18} />
                <Text style={styles.sectionTitle} numberOfLines={1}>
                  Snap chi tiêu gần đây
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => {
                  haptics.light();
                  navigation.navigate('ExpenseHistory');
                }}
                style={styles.viewAllBtn}
                accessibilityRole="button"
                accessibilityLabel="Xem tất cả lịch sử chi tiêu"
                hitSlop={touchTarget.hitSlopSm}
              >
                <Text style={styles.viewAllText}>Xem tất cả</Text>
                <ChevronRight color={colors.primary} size={15} />
              </TouchableOpacity>
            </View>

            {summary?.RecentExpenses &&
            Array.isArray(summary.RecentExpenses) &&
            summary.RecentExpenses.length > 0 ? (
              summary.RecentExpenses.map((item, idx) => {
                const thumb = item.ThumbnailUrl ? getFullMediaUrl(item.ThumbnailUrl, 'thumb') : null;
                const isLast = idx === summary.RecentExpenses.length - 1;
                return (
                  <TouchableOpacity
                    key={`${item.PostId}-${idx}`}
                    activeOpacity={0.75}
                    onPress={() => {
                      haptics.light();
                      navigation.navigate('PostDetail', { postId: item.PostId });
                    }}
                    style={[styles.expenseItemRow, isLast && styles.expenseItemRowLast]}
                    accessibilityRole="button"
                    accessibilityLabel={`Xem chi tiết khoản chi ${item.FoodName || item.CategoryName || ''}`}
                  >
                    {thumb ? (
                      <Image
                        source={{ uri: thumb }}
                        style={styles.itemThumb}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                      />
                    ) : (
                      <View style={[styles.itemThumb, styles.itemThumbPlaceholder]}>
                        <CategoryIcon name={item.CategoryName || item.FoodName} size={20} />
                      </View>
                    )}

                    <View style={styles.itemInfo}>
                      <Text style={styles.itemTitle} numberOfLines={1}>
                        {item.FoodName || item.Content || item.CategoryName || 'Chi tiêu'}
                      </Text>
                      <Text style={styles.itemDate} numberOfLines={1}>
                        {formatDate(item.CreatedDate)} • {item.CategoryName || 'Khác'}
                      </Text>
                    </View>

                    <View style={styles.itemRight}>
                      <Text style={[styles.itemAmount, tabularNums]}>
                        -{formatCurrency(item.Amount, item.Currency)}
                      </Text>
                      <ChevronRight color={colors.textMuted} size={15} />
                    </View>
                  </TouchableOpacity>
                );
              })
            ) : (
              <Text style={styles.emptyText}>Chưa có ảnh món ăn nào được ghi nhận.</Text>
            )}
          </View>
        </ScrollView>
      )}

      <CategoryManagementModal
        visible={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        onPressCreate={() => {
          setIsCategoryModalOpen(false);
          setIsCreateCategoryOpen(true);
        }}
        onCategoriesChanged={() => loadData(true)}
      />

      <QuickCategoryModal
        visible={isCreateCategoryOpen}
        onClose={() => setIsCreateCategoryOpen(false)}
        onCreated={() => {
          loadData(true);
        }}
      />

      <MonthlyBudgetModal
        visible={isBudgetModalOpen}
        onClose={() => setIsBudgetModalOpen(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  headerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  headerActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerActionText: {
    color: colors.text,
    fontSize: 13.5,
    fontWeight: '700',
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 4,
    paddingLeft: 8,
  },
  viewAllText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  periodBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
  periodTab: {
    flex: 1,
    minHeight: 38,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodTabActive: {
    backgroundColor: colors.primary,
  },
  periodTabText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  periodTabTextActive: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
  monthSelector: {
    height: 46,
    paddingHorizontal: 4,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  arrowBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '700',
  },
  heroCard: {
    marginBottom: spacing.lg,
  },
  statIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  statSubtitle: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  statsDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.base,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statCol: {
    flex: 1,
  },
  statColLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 4,
  },
  statColValue: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  section: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  expenseItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  expenseItemRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  itemThumb: {
    width: 50,
    height: 50,
    borderRadius: radii.md,
    marginRight: spacing.md,
  },
  itemThumbPlaceholder: {
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  itemInfo: {
    flex: 1,
    marginRight: 8,
  },
  itemTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 4,
  },
  itemDate: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  itemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  itemAmount: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: 14,
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 16,
  },
  budgetWrap: {
    marginTop: 4,
  },
  budgetHeaderLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  budgetEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingLeft: 8,
  },
  budgetLimitText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  budgetTrack: {
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceLight,
    overflow: 'hidden',
    marginTop: 10,
    marginBottom: 10,
  },
  budgetFill: {
    height: '100%',
    borderRadius: radii.pill,
  },
  budgetStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  budgetStatusText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
