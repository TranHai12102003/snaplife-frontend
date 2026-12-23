import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
  FlatList,
  LayoutChangeEvent,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { Image } from 'expo-image';
import {
  Calendar,
  X,
  ChevronLeft,
  ChevronRight,
  MapPin,
} from 'lucide-react-native';
import {
  FoodCalendarDayVModel,
  FoodCalendarSnapItemVModel,
} from '../../types/expense.types';
import { colors, radii, spacing, tabularNums, touchTarget } from '../../theme';
import {
  formatCompactCurrency,
  formatCurrency,
  getFullMediaUrl,
} from '../../utils/formatters';
import { CategoryIcon } from '../common/CategoryIcon';
import { haptics } from '../../utils/haptics';

interface FoodCalendarGridProps {
  year: number;
  month: number; // 1-12
  days: FoodCalendarDayVModel[];
  onViewDayExpenses?: (day: FoodCalendarDayVModel) => void;
  onSelectPost?: (postId: number) => void;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

interface CalendarCell {
  dayNumber: number | null;
  data?: FoodCalendarDayVModel;
}

function parseDateParts(raw: string): { year: number; month: number; day: number } | null {
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (isoMatch) {
    return {
      year: Number(isoMatch[1]),
      month: Number(isoMatch[2]),
      day: Number(isoMatch[3]),
    };
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    year: parsed.getFullYear(),
    month: parsed.getMonth() + 1,
    day: parsed.getDate(),
  };
}

function formatDayHeading(raw?: string): string {
  if (!raw) return '';
  const parts = parseDateParts(raw);
  if (!parts) return raw;
  const d = String(parts.day).padStart(2, '0');
  const m = String(parts.month).padStart(2, '0');
  return `${d}/${m}/${parts.year}`;
}

function formatSnapTime(raw?: string): string {
  if (!raw) return '';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const FoodCalendarGrid: React.FC<FoodCalendarGridProps> = ({
  year,
  month,
  days,
  onViewDayExpenses,
  onSelectPost,
}) => {
  const [selectedDay, setSelectedDay] = useState<FoodCalendarDayVModel | null>(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [carouselWidth, setCarouselWidth] = useState(0);
  const carouselRef = useRef<FlatList<FoodCalendarSnapItemVModel>>(null);

  useEffect(() => {
    setActiveSlideIndex(0);
    if (selectedDay) {
      carouselRef.current?.scrollToOffset({ offset: 0, animated: false });
    }
  }, [selectedDay]);

  const dayMap = useMemo(() => {
    const map = new Map<number, FoodCalendarDayVModel>();
    (days || []).forEach((item) => {
      const parts = parseDateParts(item.Date);
      if (parts) {
        map.set(parts.day, item);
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

  const dayItems = useMemo<FoodCalendarSnapItemVModel[]>(() => {
    if (!selectedDay) return [];
    if (Array.isArray(selectedDay.Items) && selectedDay.Items.length > 0) {
      return selectedDay.Items;
    }
    return [
      {
        PostId: 0,
        ThumbnailUrl: selectedDay.ThumbnailUrl,
        FoodName: selectedDay.FoodNames?.[0],
        CategoryName: undefined,
        Amount: selectedDay.TotalAmount,
        Currency: selectedDay.Currency || 'VND',
        LocationName: undefined,
        CreatedDate: selectedDay.Date,
      },
    ];
  }, [selectedDay]);

  const activeDayCount = dayMap.size;
  const hasMultipleSnaps = dayItems.length > 1;

  const handleCarouselLayout = (e: LayoutChangeEvent) => {
    const measured = Math.round(e.nativeEvent.layout.width);
    if (measured > 0 && Math.abs(measured - carouselWidth) > 1) {
      setCarouselWidth(measured);
    }
  };

  const goToSlide = (targetIndex: number) => {
    if (dayItems.length === 0) return;
    const clamped = Math.max(0, Math.min(targetIndex, dayItems.length - 1));
    setActiveSlideIndex(clamped);
    if (carouselWidth > 0) {
      carouselRef.current?.scrollToOffset({
        offset: clamped * carouselWidth,
        animated: true,
      });
    }
  };

  const handleCarouselScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (carouselWidth <= 0) return;
    const idx = Math.round(e.nativeEvent.contentOffset.x / carouselWidth);
    const clamped = Math.max(0, Math.min(idx, dayItems.length - 1));
    if (clamped !== activeSlideIndex) {
      setActiveSlideIndex(clamped);
    }
  };

  const handleOpenPost = (postId: number) => {
    if (!onSelectPost || postId <= 0) return;
    haptics.light();
    setSelectedDay(null);
    onSelectPost(postId);
  };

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
              const hasExpense = Boolean(entry && entry.Count > 0);

              return (
                <TouchableOpacity
                  key={`d-${cell.dayNumber}`}
                  activeOpacity={hasExpense ? 0.78 : 1}
                  disabled={!hasExpense}
                  onPress={() => {
                    if (!entry) return;
                    haptics.light();
                    setSelectedDay(entry);
                  }}
                  accessibilityRole={hasExpense ? 'button' : 'text'}
                  accessibilityLabel={
                    hasExpense && entry
                      ? `Ngày ${cell.dayNumber}, đã chi ${formatCurrency(entry.TotalAmount)}, ${entry.Count} món`
                      : `Ngày ${cell.dayNumber}, chưa có chi tiêu`
                  }
                  style={[styles.cell, hasExpense && styles.cellActive]}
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

      {/* Day Detail Modal with Horizontal Snap Carousel */}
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
                {selectedDay ? `Chi tiêu ngày ${formatDayHeading(selectedDay.Date)}` : ''}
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

            {/* Horizontal Swipeable Snap Carousel */}
            {dayItems.length > 0 ? (
              <View style={styles.carouselSection}>
                <View style={styles.carouselContainer} onLayout={handleCarouselLayout}>
                  {carouselWidth > 0 ? (
                    <FlatList
                      ref={carouselRef}
                      data={dayItems}
                      horizontal
                      pagingEnabled
                      snapToInterval={carouselWidth}
                      snapToAlignment="start"
                      decelerationRate="fast"
                      showsHorizontalScrollIndicator={false}
                      keyExtractor={(item, index) => `${item.PostId || 'snap'}-${index}`}
                      getItemLayout={(_data, index) => ({
                        length: carouselWidth,
                        offset: carouselWidth * index,
                        index,
                      })}
                      onMomentumScrollEnd={handleCarouselScrollEnd}
                      onScrollEndDrag={handleCarouselScrollEnd}
                      renderItem={({ item }) => {
                        const photoUri = item.ThumbnailUrl
                          ? getFullMediaUrl(item.ThumbnailUrl, 'feed')
                          : null;
                        const label = item.FoodName || item.CategoryName || 'Chi tiêu';
                        const timeLabel = formatSnapTime(item.CreatedDate);
                        const canOpenPost = Boolean(onSelectPost && item.PostId > 0);

                        return (
                          <TouchableOpacity
                            activeOpacity={canOpenPost ? 0.88 : 1}
                            disabled={!canOpenPost}
                            onPress={() => handleOpenPost(item.PostId)}
                            style={[styles.carouselSlide, { width: carouselWidth }]}
                            accessibilityRole={canOpenPost ? 'button' : 'image'}
                            accessibilityLabel={`Snap ${label}, ${formatCurrency(
                              item.Amount,
                              item.Currency
                            )}`}
                          >
                            {photoUri ? (
                              <Image
                                source={{ uri: photoUri }}
                                style={styles.carouselImage}
                                contentFit="cover"
                                cachePolicy="memory-disk"
                              />
                            ) : (
                              <View style={styles.carouselPlaceholder}>
                                <CategoryIcon
                                  name={item.CategoryName || item.FoodName}
                                  size={34}
                                />
                                <Text style={styles.placeholderTitle} numberOfLines={1}>
                                  {label}
                                </Text>
                                <Text style={styles.placeholderSub}>Khoản chi không có ảnh</Text>
                              </View>
                            )}

                            {/* Bottom Info Bar per Snap */}
                            <View style={styles.slideOverlayBar}>
                              <View style={styles.slideOverlayLeft}>
                                <Text style={styles.slideFoodTitle} numberOfLines={1}>
                                  {label}
                                </Text>
                                {timeLabel || item.LocationName ? (
                                  <View style={styles.slideSubMeta}>
                                    {timeLabel ? (
                                      <Text style={[styles.slideSubText, tabularNums]}>
                                        {timeLabel}
                                      </Text>
                                    ) : null}
                                    {item.LocationName ? (
                                      <>
                                        {timeLabel ? (
                                          <Text style={styles.slideSubText}>·</Text>
                                        ) : null}
                                        <MapPin color={colors.primary} size={11} />
                                        <Text style={styles.slideSubText} numberOfLines={1}>
                                          {item.LocationName}
                                        </Text>
                                      </>
                                    ) : null}
                                  </View>
                                ) : null}
                              </View>
                              <Text style={[styles.slideAmountText, tabularNums]}>
                                {formatCurrency(item.Amount, item.Currency)}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        );
                      }}
                    />
                  ) : (
                    <View style={styles.carouselPlaceholder} />
                  )}

                  {/* Counter Pill (e.g. 1 / 3) */}
                  {hasMultipleSnaps ? (
                    <View style={styles.counterBadge} pointerEvents="none">
                      <Text style={[styles.counterBadgeText, tabularNums]}>
                        {activeSlideIndex + 1} / {dayItems.length}
                      </Text>
                    </View>
                  ) : null}

                  {/* Quick Prev / Next Arrows (helpful on Web & touch) */}
                  {hasMultipleSnaps && activeSlideIndex > 0 ? (
                    <TouchableOpacity
                      style={[styles.navArrowBtn, styles.navArrowLeft]}
                      onPress={() => {
                        haptics.selection();
                        goToSlide(activeSlideIndex - 1);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Xem ảnh trước"
                      hitSlop={touchTarget.hitSlopSm}
                    >
                      <ChevronLeft color={colors.text} size={18} />
                    </TouchableOpacity>
                  ) : null}

                  {hasMultipleSnaps && activeSlideIndex < dayItems.length - 1 ? (
                    <TouchableOpacity
                      style={[styles.navArrowBtn, styles.navArrowRight]}
                      onPress={() => {
                        haptics.selection();
                        goToSlide(activeSlideIndex + 1);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Xem ảnh tiếp theo"
                      hitSlop={touchTarget.hitSlopSm}
                    >
                      <ChevronRight color={colors.text} size={18} />
                    </TouchableOpacity>
                  ) : null}
                </View>

                {/* Pagination Dots (hidden when > 8 items to keep modal compact) */}
                {hasMultipleSnaps && dayItems.length <= 8 ? (
                  <View style={styles.dotsRow}>
                    {dayItems.map((item, idx) => {
                      const active = idx === activeSlideIndex;
                      return (
                        <TouchableOpacity
                          key={`dot-${item.PostId || idx}-${idx}`}
                          onPress={() => {
                            haptics.selection();
                            goToSlide(idx);
                          }}
                          style={[styles.dot, active && styles.dotActive]}
                          hitSlop={touchTarget.hitSlopSm}
                          accessibilityRole="button"
                          accessibilityLabel={`Chuyển tới Snap số ${idx + 1}`}
                        />
                      );
                    })}
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={styles.modalAmountRow}>
              <Text style={[styles.modalAmountLabel, tabularNums]}>
                Tổng chi ({selectedDay?.Count || dayItems.length} khoản)
              </Text>
              <Text style={[styles.modalAmountValue, tabularNums]}>
                {formatCurrency(selectedDay?.TotalAmount || 0, selectedDay?.Currency)}
              </Text>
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
  carouselSection: {
    marginBottom: spacing.base,
  },
  carouselContainer: {
    width: '100%',
    height: 214,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    position: 'relative',
  },
  carouselSlide: {
    height: 214,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  carouselImage: {
    width: '100%',
    height: '100%',
  },
  carouselPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingBottom: 36,
    backgroundColor: colors.surfaceLight,
  },
  placeholderTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  placeholderSub: {
    color: colors.textMuted,
    fontSize: 12,
  },
  slideOverlayBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: 'rgba(12, 12, 15, 0.78)',
  },
  slideOverlayLeft: {
    flex: 1,
    gap: 2,
  },
  slideFoodTitle: {
    color: colors.text,
    fontSize: 13.5,
    fontWeight: '700',
  },
  slideSubMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  slideSubText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '500',
    flexShrink: 1,
  },
  slideAmountText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '800',
  },
  counterBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(12, 12, 15, 0.74)',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  counterBadgeText: {
    color: colors.text,
    fontSize: 11.5,
    fontWeight: '700',
  },
  navArrowBtn: {
    position: 'absolute',
    top: '42%',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(12, 12, 15, 0.68)',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navArrowLeft: {
    left: 8,
  },
  navArrowRight: {
    right: 8,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.borderStrong,
  },
  dotActive: {
    width: 18,
    backgroundColor: colors.primary,
  },
  modalAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    padding: spacing.md,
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
