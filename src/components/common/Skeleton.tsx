import React, { useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  AccessibilityInfo,
  ViewStyle,
  DimensionValue,
} from 'react-native';
import { colors, radii, spacing } from '../../theme';

interface SkeletonBoxProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export const SkeletonBox: React.FC<SkeletonBoxProps> = ({
  width = '100%',
  height = 16,
  borderRadius = radii.sm,
  style,
}) => {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    let animation: Animated.CompositeAnimation | null = null;
    let isMounted = true;

    AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (!isMounted || reduceMotion) return;
      animation = Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, {
            toValue: 0.9,
            duration: 750,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0.45,
            duration: 750,
            useNativeDriver: true,
          }),
        ])
      );
      animation.start();
    });

    return () => {
      isMounted = false;
      animation?.stop();
    };
  }, [opacity]);

  return (
    <Animated.View
      accessibilityElementsHidden
      style={[
        styles.box,
        { width, height, borderRadius, opacity },
        style,
      ]}
    />
  );
};

export const PostCardSkeleton: React.FC = () => (
  <View style={styles.postCard}>
    <View style={styles.postHeader}>
      <SkeletonBox width={40} height={40} borderRadius={20} />
      <View style={styles.headerMeta}>
        <SkeletonBox width="45%" height={14} />
        <SkeletonBox width="30%" height={11} style={{ marginTop: 6 }} />
      </View>
    </View>
    <View style={styles.photoBox}>
      <SkeletonBox width="100%" height={320} borderRadius={radii.lg} />
    </View>
    <View style={styles.postFooter}>
      <SkeletonBox width="70%" height={13} />
      <SkeletonBox width="100%" height={42} borderRadius={radii.pill} style={{ marginTop: 12 }} />
    </View>
  </View>
);

export const LocketPostSkeleton: React.FC = () => (
  <View style={styles.locketWrap}>
    <SkeletonBox width="100%" height={360} borderRadius={38} />
    <View style={styles.locketMetaRow}>
      <SkeletonBox width={26} height={26} borderRadius={13} />
      <SkeletonBox width={132} height={16} borderRadius={radii.pill} />
    </View>
    <SkeletonBox width="100%" height={54} borderRadius={radii.pill} style={{ marginTop: 24 }} />
  </View>
);

export const DashboardSkeleton: React.FC = () => (
  <View style={styles.dashboardWrap}>
    <View style={styles.card}>
      <SkeletonBox width="40%" height={14} />
      <SkeletonBox width="65%" height={36} style={{ marginTop: 12 }} />
      <View style={styles.statRow}>
        <SkeletonBox width="46%" height={40} />
        <SkeletonBox width="46%" height={40} />
      </View>
    </View>
    <View style={styles.card}>
      <SkeletonBox width="50%" height={16} style={{ marginBottom: 16 }} />
      <SkeletonBox width="100%" height={120} borderRadius={radii.md} />
    </View>
  </View>
);

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.surfaceLight,
  },
  postCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
    overflow: 'hidden',
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
  },
  headerMeta: {
    flex: 1,
    marginLeft: spacing.md,
  },
  photoBox: {
    paddingHorizontal: spacing.md,
  },
  postFooter: {
    padding: spacing.base,
  },
  locketWrap: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    paddingHorizontal: 10,
    justifyContent: 'center',
    alignItems: 'center',
    flex: 1,
  },
  locketMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
  },
  dashboardWrap: {
    padding: spacing.base,
    gap: spacing.lg,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
  },
});
