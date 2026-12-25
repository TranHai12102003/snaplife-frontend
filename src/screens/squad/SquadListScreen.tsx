import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Users,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  ReceiptText,
  Sparkles,
} from 'lucide-react-native';
import { colors, commonStyles, radii, spacing, touchTarget, typography } from '../../theme';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { formatCurrency } from '../../utils/formatters';
import { snapAlert } from '../../utils/snapAlert';

export const SquadListScreen: React.FC = () => {
  const handleComingSoon = (actionName: string) => {
    snapAlert.info(
      actionName,
      'Tính năng Hội nhóm & Chia tiền (Module 6) sẽ được nối dữ liệu ở Giai đoạn 3.'
    );
  };

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      {/* Header */}
      <View style={commonStyles.screenHeader}>
        <Text style={typography.h2}>Hội nhóm</Text>
        <TouchableOpacity
          style={styles.headerAddBtn}
          onPress={() => handleComingSoon('Tạo nhóm mới')}
          accessibilityRole="button"
          accessibilityLabel="Tạo hội nhóm mới"
          hitSlop={touchTarget.hitSlopSm}
        >
          <Plus color={colors.onPrimary} size={18} strokeWidth={2.5} />
          <Text style={styles.headerAddText}>Tạo nhóm</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={commonStyles.scrollContent}>
        {/* Net Debt Summary Card */}
        <View style={styles.balanceGrid}>
          <View style={[styles.balanceCard, styles.receiveCard]}>
            <View style={styles.balanceHeader}>
              <ArrowDownLeft color={colors.receive} size={16} />
              <Text style={[styles.balanceLabel, { color: colors.receive }]}>Bạn được nhận</Text>
            </View>
            <Text style={[styles.balanceValue, { color: colors.receive }]}>
              +{formatCurrency(0)}
            </Text>
          </View>

          <View style={[styles.balanceCard, styles.oweCard]}>
            <View style={styles.balanceHeader}>
              <ArrowUpRight color={colors.owe} size={16} />
              <Text style={[styles.balanceLabel, { color: colors.owe }]}>Bạn cần trả</Text>
            </View>
            <Text style={[styles.balanceValue, { color: colors.owe }]}>
              -{formatCurrency(0)}
            </Text>
          </View>
        </View>

        {/* Empty / Onboarding Squad Card */}
        <View style={[commonStyles.card, styles.emptyCard]}>
          <View style={styles.iconCircle}>
            <Users color={colors.primary} size={32} />
          </View>
          <Badge label="Module 6 · Squad & Split Bill" variant="primary" style={{ marginBottom: 12 }} />
          <Text style={styles.emptyTitle}>Chưa có hội nhóm nào</Text>
          <Text style={styles.emptySubtitle}>
            Tạo nhóm ăn trưa công ty, phòng trọ hay chuyến du lịch để chụp hóa đơn, tự động chia tiền và cân đối công nợ minh bạch.
          </Text>

          <View style={styles.featureList}>
            <View style={styles.featureRow}>
              <ReceiptText color={colors.primary} size={16} />
              <Text style={styles.featureText}>Chia đều hoặc chia theo từng món từ ảnh bill</Text>
            </View>
            <View style={styles.featureRow}>
              <Sparkles color={colors.receive} size={16} />
              <Text style={styles.featureText}>Tự động cấn trừ nợ hai chiều về mức tối giản</Text>
            </View>
          </View>

          <Button
            title="Tạo hội nhóm đầu tiên"
            onPress={() => handleComingSoon('Tạo hội nhóm')}
            icon={<Plus color={colors.onPrimary} size={18} strokeWidth={2.5} />}
            style={{ width: '100%' }}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  headerAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: radii.pill,
    gap: 4,
  },
  headerAddText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  balanceGrid: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  balanceCard: {
    flex: 1,
    borderRadius: radii.lg,
    padding: spacing.base,
    borderWidth: 1,
  },
  receiveCard: {
    backgroundColor: colors.receiveBg,
    borderColor: 'rgba(52, 211, 153, 0.28)',
  },
  oweCard: {
    backgroundColor: colors.oweBg,
    borderColor: 'rgba(251, 113, 133, 0.28)',
  },
  balanceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  balanceLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  balanceValue: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.base,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  emptyTitle: {
    ...typography.h3,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  emptySubtitle: {
    ...typography.bodyMuted,
    textAlign: 'center',
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.sm,
  },
  featureList: {
    width: '100%',
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    padding: spacing.base,
    gap: spacing.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  featureText: {
    ...typography.body,
    flex: 1,
    fontSize: 13,
  },
});
