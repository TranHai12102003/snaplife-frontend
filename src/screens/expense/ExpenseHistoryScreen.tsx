import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Modal,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useNavigation,
  useRoute,
  useFocusEffect,
  RouteProp,
} from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import {
  ArrowLeft,
  Search,
  X,
  SlidersHorizontal,
  ChevronRight,
  ChevronDown,
  Check,
  Tag,
  ReceiptText,
  MapPin,
  Calendar,
  RotateCcw,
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
import { useExpenseStore } from '../../stores/useExpenseStore';
import { ExpenseFilterParams, ExpenseItemVModel } from '../../types/expense.types';
import { formatCurrency, formatDate, getFullMediaUrl } from '../../utils/formatters';
import { CategoryIcon, getCategoryVisual } from '../../components/common/CategoryIcon';
import { haptics } from '../../utils/haptics';
import { MainStackParamList } from '../../navigation/MainNavigator';

type HistoryNavProp = NativeStackNavigationProp<MainStackParamList, 'ExpenseHistory'>;
type HistoryRouteProp = RouteProp<MainStackParamList, 'ExpenseHistory'>;

type DatePreset = 'all' | 'today' | '7days' | 'thisMonth' | 'lastMonth' | 'custom';

interface AmountPreset {
  key: string;
  label: string;
  min?: number;
  max?: number;
}

const PAGE_SIZE = 15;

const DATE_PRESETS: { key: Exclude<DatePreset, 'custom'>; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'today', label: 'Hôm nay' },
  { key: '7days', label: '7 ngày' },
  { key: 'thisMonth', label: 'Tháng này' },
  { key: 'lastMonth', label: 'Tháng trước' },
];

const AMOUNT_PRESETS: AmountPreset[] = [
  { key: 'under50k', label: '< 50k', max: 50000 },
  { key: '50k_200k', label: '50k – 200k', min: 50000, max: 200000 },
  { key: '200k_500k', label: '200k – 500k', min: 200000, max: 500000 },
  { key: 'over500k', label: '> 500k', min: 500000 },
];

function computePresetDateRange(preset: Exclude<DatePreset, 'custom'>): {
  fromDate?: string;
  toDate?: string;
} {
  if (preset === 'all') return {};

  const now = new Date();
  if (preset === 'today') {
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return { fromDate: from.toISOString(), toDate: to.toISOString() };
  }
  if (preset === '7days') {
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0);
    const to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return { fromDate: from.toISOString(), toDate: to.toISOString() };
  }
  if (preset === 'thisMonth') {
    const from = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
    const to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return { fromDate: from.toISOString(), toDate: to.toISOString() };
  }
  // lastMonth
  const from = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0);
  const to = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
  return { fromDate: from.toISOString(), toDate: to.toISOString() };
}

function parseDigits(raw: string): number | undefined {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return undefined;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function formatInputDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('vi-VN');
}

export const ExpenseHistoryScreen: React.FC = () => {
  const navigation = useNavigation<HistoryNavProp>();
  const route = useRoute<HistoryRouteProp>();
  const initialParams = route.params;

  const categories = useExpenseStore((state) => state.categories);
  const fetchCategories = useExpenseStore((state) => state.fetchCategories);

  // Filter states
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    initialParams?.initialCategoryId ?? null
  );
  const [datePreset, setDatePreset] = useState<DatePreset>(
    initialParams?.initialFromDate || initialParams?.initialToDate ? 'custom' : 'all'
  );
  const [customRange, setCustomRange] = useState<{
    fromDate?: string;
    toDate?: string;
    label?: string;
  }>({
    fromDate: initialParams?.initialFromDate,
    toDate: initialParams?.initialToDate,
    label: initialParams?.initialDateLabel,
  });

  // Amount filter & filter picker sheet
  const [showAmountPanel, setShowAmountPanel] = useState(false);
  const [activeFilterSheet, setActiveFilterSheet] = useState<'date' | 'category' | null>(null);
  const [minAmountDraft, setMinAmountDraft] = useState('');
  const [maxAmountDraft, setMaxAmountDraft] = useState('');
  const [appliedMinAmount, setAppliedMinAmount] = useState<number | undefined>(undefined);
  const [appliedMaxAmount, setAppliedMaxAmount] = useState<number | undefined>(undefined);

  // List & pagination state
  const [items, setItems] = useState<ExpenseItemVModel[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isLoadingMoreRef = useRef(false);
  const needsRefreshOnFocusRef = useRef(false);

  // Ensure categories are loaded for filter chips
  useEffect(() => {
    if (categories.length === 0) {
      fetchCategories();
    }
  }, [categories.length, fetchCategories]);

  // Debounce search text
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const activeDateRange = useMemo(() => {
    if (datePreset === 'custom') {
      return { fromDate: customRange.fromDate, toDate: customRange.toDate };
    }
    return computePresetDateRange(datePreset);
  }, [datePreset, customRange]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (debouncedSearch) count += 1;
    if (selectedCategoryId !== null) count += 1;
    if (datePreset !== 'all') count += 1;
    if (appliedMinAmount !== undefined || appliedMaxAmount !== undefined) count += 1;
    return count;
  }, [debouncedSearch, selectedCategoryId, datePreset, appliedMinAmount, appliedMaxAmount]);

  const buildFilterParams = useCallback(
    (page: number): ExpenseFilterParams => {
      const params: ExpenseFilterParams = {
        PageNumber: page,
        PageSize: PAGE_SIZE,
        IsActive: true,
      };
      if (debouncedSearch) params.SearchString = debouncedSearch;
      if (selectedCategoryId !== null) params.CategoryId = selectedCategoryId;
      if (activeDateRange.fromDate) params.FromDate = activeDateRange.fromDate;
      if (activeDateRange.toDate) params.ToDate = activeDateRange.toDate;
      if (appliedMinAmount !== undefined) params.MinAmount = appliedMinAmount;
      if (appliedMaxAmount !== undefined) params.MaxAmount = appliedMaxAmount;
      return params;
    },
    [debouncedSearch, selectedCategoryId, activeDateRange, appliedMinAmount, appliedMaxAmount]
  );

  const loadHistory = useCallback(
    async (page: number, mode: 'initial' | 'refresh' | 'more' = 'initial') => {
      if (mode === 'more') {
        if (isLoadingMoreRef.current) return;
        isLoadingMoreRef.current = true;
        setIsLoadingMore(true);
      } else if (mode === 'refresh') {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      setErrorMsg('');
      try {
        const res = await expenseApi.getHistory(buildFilterParams(page));
        const records = Array.isArray(res?.Records) ? res.Records : [];
        const total = typeof res?.TotalRecords === 'number' ? res.TotalRecords : records.length;

        setTotalRecords(total);
        setPageNumber(page);

        if (page === 1) {
          setItems(records);
        } else {
          setItems((prev) => {
            const seen = new Set(prev.map((item) => item.PostId));
            const merged = [...prev];
            for (const rec of records) {
              if (!seen.has(rec.PostId)) {
                merged.push(rec);
                seen.add(rec.PostId);
              }
            }
            return merged;
          });
        }
      } catch (error) {
        console.warn('Failed to load expense history:', error);
        setErrorMsg('Không thể tải lịch sử chi tiêu. Vui lòng thử lại.');
      } finally {
        if (mode === 'more') {
          isLoadingMoreRef.current = false;
          setIsLoadingMore(false);
        } else if (mode === 'refresh') {
          setIsRefreshing(false);
        } else {
          setIsLoading(false);
        }
      }
    },
    [buildFilterParams]
  );

  // Reload page 1 whenever filters change
  useEffect(() => {
    loadHistory(1, 'initial');
  }, [loadHistory]);

  // Refresh only when returning from another screen (e.g. PostDetailScreen after edit/delete)
  useFocusEffect(
    useCallback(() => {
      if (needsRefreshOnFocusRef.current) {
        needsRefreshOnFocusRef.current = false;
        loadHistory(1, 'refresh');
      }
      return () => {
        needsRefreshOnFocusRef.current = true;
      };
    }, [loadHistory])
  );

  const hasMore = items.length < totalRecords;

  const handleLoadMore = useCallback(() => {
    if (!isLoading && !isRefreshing && hasMore && !isLoadingMoreRef.current) {
      loadHistory(pageNumber + 1, 'more');
    }
  }, [isLoading, isRefreshing, hasMore, pageNumber, loadHistory]);

  const handleApplyAmount = () => {
    let minVal = parseDigits(minAmountDraft);
    let maxVal = parseDigits(maxAmountDraft);
    if (minVal !== undefined && maxVal !== undefined && minVal > maxVal) {
      const tmp = minVal;
      minVal = maxVal;
      maxVal = tmp;
      setMinAmountDraft(formatInputDigits(String(minVal)));
      setMaxAmountDraft(formatInputDigits(String(maxVal)));
    }
    haptics.selection();
    setAppliedMinAmount(minVal);
    setAppliedMaxAmount(maxVal);
    setShowAmountPanel(false);
  };

  const handleSelectAmountPreset = (preset: AmountPreset) => {
    haptics.selection();
    const isSame = appliedMinAmount === preset.min && appliedMaxAmount === preset.max;
    if (isSame) {
      setMinAmountDraft('');
      setMaxAmountDraft('');
      setAppliedMinAmount(undefined);
      setAppliedMaxAmount(undefined);
    } else {
      setMinAmountDraft(preset.min ? formatInputDigits(String(preset.min)) : '');
      setMaxAmountDraft(preset.max ? formatInputDigits(String(preset.max)) : '');
      setAppliedMinAmount(preset.min);
      setAppliedMaxAmount(preset.max);
    }
  };

  const handleResetAllFilters = () => {
    haptics.light();
    setSearchInput('');
    setDebouncedSearch('');
    setSelectedCategoryId(null);
    setDatePreset('all');
    setCustomRange({});
    setMinAmountDraft('');
    setMaxAmountDraft('');
    setAppliedMinAmount(undefined);
    setAppliedMaxAmount(undefined);
    setShowAmountPanel(false);
  };

  const loadedSum = useMemo(
    () => items.reduce((sum, item) => sum + (item.Amount || 0), 0),
    [items]
  );

  const amountFilterActive = appliedMinAmount !== undefined || appliedMaxAmount !== undefined;

  const isDateFiltered = datePreset !== 'all';
  const dateButtonLabel =
    datePreset === 'custom' && customRange.label
      ? customRange.label
      : DATE_PRESETS.find((p) => p.key === datePreset)?.label || 'Tất cả';

  const selectedCategory = useMemo(
    () =>
      selectedCategoryId !== null
        ? categories.find((c) => c.Id === selectedCategoryId)
        : undefined,
    [categories, selectedCategoryId]
  );
  const selectedCategoryVisual = selectedCategory
    ? getCategoryVisual(selectedCategory.Name, selectedCategory.Color)
    : null;
  const categoryButtonLabel = selectedCategory?.Name || 'Mọi danh mục';

  const renderItem = useCallback(
    ({ item }: { item: ExpenseItemVModel }) => {
      const thumb = item.ThumbnailUrl ? getFullMediaUrl(item.ThumbnailUrl) : null;
      const visual = getCategoryVisual(item.CategoryName || item.FoodName, item.CategoryColor);

      return (
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => {
            haptics.light();
            navigation.navigate('PostDetail', { postId: item.PostId });
          }}
          style={styles.expenseCard}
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
            <View
              style={[
                styles.itemThumb,
                styles.itemThumbPlaceholder,
                { backgroundColor: `${visual.color}20`, borderColor: `${visual.color}55` },
              ]}
            >
              <CategoryIcon
                name={item.CategoryName || item.FoodName}
                color={visual.color}
                size={22}
              />
            </View>
          )}

          <View style={styles.itemBody}>
            <Text style={styles.itemTitle} numberOfLines={1}>
              {item.FoodName || item.Content || item.CategoryName || 'Chi tiêu'}
            </Text>

            <View style={styles.metaRow}>
              <View style={[styles.categoryTag, { backgroundColor: `${visual.color}22` }]}>
                <Text style={[styles.categoryTagText, { color: visual.color }]} numberOfLines={1}>
                  {item.CategoryName || 'Khác'}
                </Text>
              </View>
              <Text style={styles.itemDate} numberOfLines={1}>
                {formatDate(item.CreatedDate)}
              </Text>
            </View>

            {item.LocationName ? (
              <View style={styles.locationRow}>
                <MapPin color={colors.textMuted} size={11} />
                <Text style={styles.locationText} numberOfLines={1}>
                  {item.LocationName}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.itemRight}>
            <Text style={[styles.itemAmount, tabularNums]}>
              -{formatCurrency(item.Amount, item.Currency)}
            </Text>
            <ChevronRight color={colors.textMuted} size={15} />
          </View>
        </TouchableOpacity>
      );
    },
    [navigation]
  );

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          hitSlop={touchTarget.hitSlopSm}
        >
          <ArrowLeft color={colors.text} size={22} />
        </TouchableOpacity>

        <Text style={[typography.h3, styles.headerTitle]} numberOfLines={1}>
          Lịch sử chi tiêu
        </Text>

        <TouchableOpacity
          onPress={() => {
            haptics.selection();
            setShowAmountPanel((prev) => !prev);
          }}
          style={[
            styles.filterToggleBtn,
            (showAmountPanel || amountFilterActive) && styles.filterToggleBtnActive,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Lọc theo khoảng tiền"
          hitSlop={touchTarget.hitSlopSm}
        >
          <SlidersHorizontal
            color={showAmountPanel || amountFilterActive ? colors.onPrimary : colors.text}
            size={18}
          />
          {amountFilterActive ? <View style={styles.activeDot} /> : null}
        </TouchableOpacity>
      </View>

      <View style={styles.contentWrapper}>
        {/* Search Input */}
        <View style={styles.searchBar}>
          <Search color={colors.textMuted} size={18} />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Tìm tên món ăn, ghi chú..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {searchInput.length > 0 ? (
            <TouchableOpacity
              onPress={() => setSearchInput('')}
              hitSlop={touchTarget.hitSlopSm}
              accessibilityRole="button"
              accessibilityLabel="Xóa từ khóa"
            >
              <X color={colors.textSecondary} size={16} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Compact 2-Button Filter Row: Time & Category (opens vertical Bottom Sheet) */}
        <View style={styles.filterTriggersRow}>
          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              setActiveFilterSheet('date');
            }}
            style={[
              styles.filterTriggerPill,
              isDateFiltered && styles.filterTriggerPillActive,
            ]}
            activeOpacity={0.78}
            accessibilityRole="button"
            accessibilityLabel={`Lọc theo thời gian: ${dateButtonLabel}`}
          >
            <Calendar
              color={isDateFiltered ? colors.primary : colors.textSecondary}
              size={15}
            />
            <Text
              style={[
                styles.filterTriggerText,
                isDateFiltered && styles.filterTriggerTextActive,
              ]}
              numberOfLines={1}
            >
              {dateButtonLabel}
            </Text>
            <ChevronDown
              color={isDateFiltered ? colors.primary : colors.textSecondary}
              size={15}
            />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              haptics.selection();
              setActiveFilterSheet('category');
            }}
            style={[
              styles.filterTriggerPill,
              selectedCategoryVisual && {
                backgroundColor: `${selectedCategoryVisual.color}22`,
                borderColor: selectedCategoryVisual.color,
              },
            ]}
            activeOpacity={0.78}
            accessibilityRole="button"
            accessibilityLabel={`Lọc theo danh mục: ${categoryButtonLabel}`}
          >
            {selectedCategoryVisual ? (
              <View
                style={[styles.catDot, { backgroundColor: selectedCategoryVisual.color }]}
              />
            ) : (
              <Tag color={colors.textSecondary} size={15} />
            )}
            <Text
              style={[
                styles.filterTriggerText,
                selectedCategoryId !== null && styles.filterTriggerTextCategoryActive,
              ]}
              numberOfLines={1}
            >
              {categoryButtonLabel}
            </Text>
            <ChevronDown
              color={
                selectedCategoryVisual ? selectedCategoryVisual.color : colors.textSecondary
              }
              size={15}
            />
          </TouchableOpacity>
        </View>

        {/* Collapsible Amount Range Panel */}
        {showAmountPanel ? (
          <View style={styles.amountPanel}>
            <Text style={styles.amountPanelTitle}>Lọc theo khoảng tiền (VND)</Text>

            <View style={styles.amountPresetRow}>
              {AMOUNT_PRESETS.map((preset) => {
                const active =
                  appliedMinAmount === preset.min && appliedMaxAmount === preset.max;
                return (
                  <TouchableOpacity
                    key={preset.key}
                    onPress={() => handleSelectAmountPreset(preset)}
                    style={[styles.amountPresetChip, active && styles.amountPresetChipActive]}
                  >
                    <Text
                      style={[
                        styles.amountPresetText,
                        active && styles.amountPresetTextActive,
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.amountInputsRow}>
              <View style={styles.amountInputBox}>
                <Text style={styles.amountInputLabel}>Từ</Text>
                <TextInput
                  value={minAmountDraft}
                  onChangeText={(t) => setMinAmountDraft(formatInputDigits(t))}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  style={[styles.amountInput, tabularNums]}
                />
              </View>
              <Text style={styles.amountDash}>–</Text>
              <View style={styles.amountInputBox}>
                <Text style={styles.amountInputLabel}>Đến</Text>
                <TextInput
                  value={maxAmountDraft}
                  onChangeText={(t) => setMaxAmountDraft(formatInputDigits(t))}
                  placeholder="Không giới hạn"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  style={[styles.amountInput, tabularNums]}
                />
              </View>
            </View>

            <View style={styles.amountActions}>
              <TouchableOpacity
                onPress={() => {
                  setMinAmountDraft('');
                  setMaxAmountDraft('');
                  setAppliedMinAmount(undefined);
                  setAppliedMaxAmount(undefined);
                }}
                style={styles.amountResetBtn}
              >
                <Text style={styles.amountResetText}>Xóa mức tiền</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleApplyAmount} style={styles.amountApplyBtn}>
                <Text style={styles.amountApplyText}>Áp dụng</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* Summary Strip */}
        <View style={styles.summaryStrip}>
          <View style={styles.summaryLeft}>
            <Text style={[styles.summaryCount, tabularNums]}>
              {totalRecords} khoản chi
            </Text>
            {items.length > 0 ? (
              <Text style={[styles.summarySum, tabularNums]}>
                • {formatCurrency(loadedSum)}
                {hasMore ? '+' : ''}
              </Text>
            ) : null}
          </View>

          {activeFilterCount > 0 ? (
            <TouchableOpacity
              onPress={handleResetAllFilters}
              style={styles.clearAllBtn}
              hitSlop={touchTarget.hitSlopSm}
            >
              <RotateCcw color={colors.primary} size={13} />
              <Text style={styles.clearAllText}>Xóa lọc ({activeFilterCount})</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {errorMsg ? (
          <View style={[commonStyles.errorBanner, { marginHorizontal: spacing.base }]}>
            <Text style={commonStyles.errorBannerText}>{errorMsg}</Text>
          </View>
        ) : null}

        {/* Expense History FlatList */}
        {isLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={colors.primary} size="large" />
            <Text style={styles.loadingText}>Đang tải lịch sử chi tiêu...</Text>
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => String(item.PostId)}
            renderItem={renderItem}
            contentContainerStyle={[
              styles.listContent,
              items.length === 0 && styles.listContentEmpty,
            ]}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => loadHistory(1, 'refresh')}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
            onEndReached={handleLoadMore}
            onEndReachedThreshold={0.35}
            ListFooterComponent={
              isLoadingMore ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator color={colors.primary} size="small" />
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <View style={styles.emptyIconCircle}>
                  <ReceiptText color={colors.primary} size={28} />
                </View>
                <Text style={styles.emptyTitle}>
                  {activeFilterCount > 0
                    ? 'Không có khoản chi khớp bộ lọc'
                    : 'Chưa có lịch sử chi tiêu'}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {activeFilterCount > 0
                    ? 'Thử nới lỏng khoảng ngày, danh mục hoặc khoảng tiền để xem thêm kết quả.'
                    : 'Chụp ảnh món ăn ở tab Snap và bật "Ghi nhận chi tiêu" để lưu lại tại đây.'}
                </Text>
                {activeFilterCount > 0 ? (
                  <TouchableOpacity onPress={handleResetAllFilters} style={styles.emptyResetBtn}>
                    <Text style={styles.emptyResetBtnText}>Đặt lại bộ lọc</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            }
          />
        )}
      </View>

      {/* Bottom Sheet for Time & Category Filters */}
      <Modal
        visible={activeFilterSheet !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveFilterSheet(null)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setActiveFilterSheet(null)}
        >
          <Pressable style={styles.sheetCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandleWrap}>
              <View style={styles.sheetHandle} />
            </View>

            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {activeFilterSheet === 'date' ? 'Chọn khoảng thời gian' : 'Chọn danh mục'}
              </Text>
              <TouchableOpacity
                onPress={() => setActiveFilterSheet(null)}
                style={styles.sheetCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Đóng bộ lọc"
                hitSlop={touchTarget.hitSlopSm}
              >
                <X color={colors.textSecondary} size={20} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.sheetScroll}
              contentContainerStyle={styles.sheetListContent}
              showsVerticalScrollIndicator={false}
            >
              {activeFilterSheet === 'date' ? (
                <>
                  {datePreset === 'custom' && customRange.label ? (
                    <TouchableOpacity
                      style={[styles.sheetOptionRow, styles.sheetOptionRowActive]}
                      onPress={() => setActiveFilterSheet(null)}
                    >
                      <Calendar color={colors.primary} size={17} />
                      <Text style={[styles.sheetOptionText, styles.sheetOptionTextActive]}>
                        {customRange.label}
                      </Text>
                      <Check color={colors.primary} size={17} />
                    </TouchableOpacity>
                  ) : null}

                  {DATE_PRESETS.map((preset) => {
                    const active = datePreset === preset.key;
                    return (
                      <TouchableOpacity
                        key={preset.key}
                        style={[styles.sheetOptionRow, active && styles.sheetOptionRowActive]}
                        onPress={() => {
                          haptics.selection();
                          setDatePreset(preset.key);
                          setCustomRange({});
                          setActiveFilterSheet(null);
                        }}
                      >
                        <Calendar
                          color={active ? colors.primary : colors.textSecondary}
                          size={17}
                        />
                        <Text
                          style={[
                            styles.sheetOptionText,
                            active && styles.sheetOptionTextActive,
                          ]}
                        >
                          {preset.label}
                        </Text>
                        {active ? <Check color={colors.primary} size={17} /> : null}
                      </TouchableOpacity>
                    );
                  })}
                </>
              ) : (
                <>
                  <TouchableOpacity
                    style={[
                      styles.sheetOptionRow,
                      selectedCategoryId === null && styles.sheetOptionRowActive,
                    ]}
                    onPress={() => {
                      haptics.selection();
                      setSelectedCategoryId(null);
                      setActiveFilterSheet(null);
                    }}
                  >
                    <View style={styles.sheetCatIconWrap}>
                      <Tag
                        color={
                          selectedCategoryId === null ? colors.primary : colors.textSecondary
                        }
                        size={16}
                      />
                    </View>
                    <Text
                      style={[
                        styles.sheetOptionText,
                        selectedCategoryId === null && styles.sheetOptionTextActive,
                      ]}
                    >
                      Mọi danh mục
                    </Text>
                    {selectedCategoryId === null ? (
                      <Check color={colors.primary} size={17} />
                    ) : null}
                  </TouchableOpacity>

                  {categories.map((cat) => {
                    const active = selectedCategoryId === cat.Id;
                    const visual = getCategoryVisual(cat.Name, cat.Color);
                    return (
                      <TouchableOpacity
                        key={cat.Id}
                        style={[
                          styles.sheetOptionRow,
                          active && {
                            backgroundColor: `${visual.color}1F`,
                            borderColor: `${visual.color}66`,
                          },
                        ]}
                        onPress={() => {
                          haptics.selection();
                          setSelectedCategoryId(cat.Id);
                          setActiveFilterSheet(null);
                        }}
                      >
                        <View
                          style={[
                            styles.sheetCatIconWrap,
                            { backgroundColor: `${visual.color}22` },
                          ]}
                        >
                          <CategoryIcon name={cat.Name} color={visual.color} size={16} />
                        </View>
                        <Text
                          style={[
                            styles.sheetOptionText,
                            active && { color: colors.text, fontWeight: '700' },
                          ]}
                          numberOfLines={1}
                        >
                          {cat.Name}
                        </Text>
                        {active ? <Check color={visual.color} size={17} /> : null}
                      </TouchableOpacity>
                    );
                  })}
                </>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    marginHorizontal: 8,
  },
  filterToggleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterToggleBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  activeDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.error,
  },
  contentWrapper: {
    flex: 1,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    height: 44,
    marginHorizontal: spacing.base,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    paddingVertical: 0,
  },
  filterTriggersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.base,
    marginBottom: 8,
  },
  filterTriggerPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterTriggerPillActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  filterTriggerText: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  filterTriggerTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  filterTriggerTextCategoryActive: {
    color: colors.text,
    fontWeight: '700',
  },
  catDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheetCard: {
    width: '100%',
    maxWidth: 540,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    maxHeight: '72%',
    paddingBottom: 24,
  },
  sheetHandleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sheetTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  sheetCloseBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: {
    maxHeight: 400,
  },
  sheetListContent: {
    padding: spacing.base,
    gap: 8,
  },
  sheetOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sheetOptionRowActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.photoPillBorder,
  },
  sheetCatIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetOptionText: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  sheetOptionTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  amountPanel: {
    marginHorizontal: spacing.base,
    marginBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  amountPanelTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 10,
  },
  amountPresetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  amountPresetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  amountPresetChipActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  amountPresetText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  amountPresetTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  amountInputsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  amountInputBox: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  amountInputLabel: {
    color: colors.textMuted,
    fontSize: 11,
    marginBottom: 2,
  },
  amountInput: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    paddingVertical: 0,
  },
  amountDash: {
    color: colors.textMuted,
    fontSize: 16,
    fontWeight: '700',
  },
  amountActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  amountResetBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  amountResetText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  amountApplyBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radii.sm,
    backgroundColor: colors.primary,
  },
  amountApplyText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.base,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  summaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  summaryCount: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  summarySum: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  clearAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  clearAllText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  listContent: {
    padding: spacing.base,
    paddingBottom: spacing.xxxl,
    gap: 10,
  },
  listContentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  expenseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  itemThumb: {
    width: 54,
    height: 54,
    borderRadius: radii.md,
    marginRight: spacing.md,
  },
  itemThumbPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  itemBody: {
    flex: 1,
    marginRight: 8,
  },
  itemTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  categoryTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    maxWidth: 110,
  },
  categoryTagText: {
    fontSize: 11,
    fontWeight: '700',
  },
  itemDate: {
    color: colors.textSecondary,
    fontSize: 11,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 4,
  },
  locationText: {
    color: colors.textMuted,
    fontSize: 11,
    flex: 1,
  },
  itemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  itemAmount: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
    textAlign: 'center',
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  emptyResetBtn: {
    marginTop: spacing.base,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
  },
  emptyResetBtnText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
});
