import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronLeft, Ban } from 'lucide-react-native';
import { colors, commonStyles, radii, spacing, touchTarget, typography } from '../../theme';
import { relationshipApi } from '../../api/relationshipApi';
import { UserSummaryVModel } from '../../types/user.types';
import { Avatar } from '../../components/common/Avatar';
import { MainStackParamList } from '../../navigation/MainNavigator';
import { haptics } from '../../utils/haptics';
import { snapAlert } from '../../utils/snapAlert';
import { snapToast } from '../../utils/snapToast';
import { extractApiErrorMessage } from '../../utils/apiError';

const PAGE_SIZE = 20;

export const BlockedUsersScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();

  const [items, setItems] = useState<UserSummaryVModel[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  const loadBlocked = useCallback(async (targetPage: number, refresh = false) => {
    if (refresh) {
      setIsRefreshing(true);
    } else if (targetPage === 1) {
      setIsLoading(true);
    } else {
      setIsLoadingMore(true);
    }

    try {
      const res = await relationshipApi.getBlockedUsers({
        PageNumber: targetPage,
        PageSize: PAGE_SIZE,
      });
      const records = res.Records || [];
      setTotalRecords(res.TotalRecords || 0);
      setPage(targetPage);
      setItems((prev) => (targetPage === 1 ? records : [...prev, ...records]));
    } catch {
      snapToast.error('Không thể tải danh sách đã chặn');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
      setIsLoadingMore(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadBlocked(1, false);
    }, [loadBlocked])
  );

  const handleConfirmUnblock = (user: UserSummaryVModel) => {
    const label = user.FullName || (user.UserName ? `@${user.UserName}` : 'người dùng này');
    snapAlert.confirm({
      title: 'Bỏ chặn người dùng?',
      message: `Sau khi bỏ chặn, ${label} có thể tìm thấy hồ sơ của bạn và gửi lời mời kết bạn trở lại.`,
      confirmText: 'Bỏ chặn',
      cancelText: 'Hủy',
      destructive: false,
      onConfirm: async () => {
        setUnblockingId(user.Id);
        try {
          const res = await relationshipApi.toggleBlock(user.Id);
          if (res.IsSuccess) {
            haptics.success();
            setItems((prev) => prev.filter((x) => x.Id !== user.Id));
            setTotalRecords((prev) => Math.max(0, prev - 1));
            snapToast.success(`Đã bỏ chặn ${label}`);
          } else {
            snapToast.error(res.Message || 'Không thể bỏ chặn.');
          }
        } catch (err: unknown) {
          snapToast.error(extractApiErrorMessage(err, 'Không thể bỏ chặn người dùng.'));
        } finally {
          setUnblockingId(null);
        }
      },
    });
  };

  const handleLoadMore = () => {
    if (isLoading || isLoadingMore || items.length >= totalRecords) return;
    loadBlocked(page + 1, false);
  };

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      <View style={commonStyles.screenHeader}>
        <View style={commonStyles.row}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Quay lại cài đặt"
            hitSlop={touchTarget.hitSlopSm}
          >
            <ChevronLeft color={colors.text} size={24} />
          </TouchableOpacity>
          <Text style={typography.h3}>Danh sách đã chặn</Text>
        </View>
        <View style={{ width: 32 }} />
      </View>

      {isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.Id}
          contentContainerStyle={[
            commonStyles.scrollContent,
            items.length === 0 && styles.emptyContainer,
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => loadBlocked(1, true)}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.3}
          renderItem={({ item }) => {
            const name = item.FullName || item.UserName || 'Người dùng';
            const busy = unblockingId === item.Id;
            return (
              <View style={styles.userCard}>
                <Avatar uri={item.AvatarUrl} name={name} size={46} />
                <View style={styles.userMeta}>
                  <Text style={styles.userName} numberOfLines={1}>
                    {name}
                  </Text>
                  {item.UserName ? (
                    <Text style={styles.userHandle} numberOfLines={1}>
                      @{item.UserName}
                    </Text>
                  ) : null}
                </View>

                <TouchableOpacity
                  style={[styles.unblockBtn, busy && styles.unblockBtnDisabled]}
                  disabled={busy}
                  onPress={() => {
                    haptics.light();
                    handleConfirmUnblock(item);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Bỏ chặn ${name}`}
                >
                  {busy ? (
                    <ActivityIndicator color={colors.primary} size="small" />
                  ) : (
                    <Text style={styles.unblockBtnText}>Bỏ chặn</Text>
                  )}
                </TouchableOpacity>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={[commonStyles.card, styles.emptyCard]}>
              <View style={styles.emptyIconCircle}>
                <Ban color={colors.primary} size={28} />
              </View>
              <Text style={styles.emptyTitle}>Chưa chặn người dùng nào</Text>
              <Text style={styles.emptySubtitle}>
                Những tài khoản bạn chặn sẽ xuất hiện tại đây để bạn có thể xem lại hoặc bỏ chặn bất cứ lúc nào.
              </Text>
            </View>
          }
          ListFooterComponent={
            isLoadingMore ? (
              <View style={{ paddingVertical: 16 }}>
                <ActivityIndicator color={colors.primary} size="small" />
              </View>
            ) : undefined
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -10,
    marginRight: 4,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: 12,
  },
  userMeta: {
    flex: 1,
  },
  userName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  userHandle: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  unblockBtn: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 84,
  },
  unblockBtnDisabled: {
    opacity: 0.5,
  },
  unblockBtnText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.base,
  },
  emptyTitle: {
    ...typography.h3,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  emptySubtitle: {
    ...typography.bodyMuted,
    textAlign: 'center',
    fontSize: 13.5,
    paddingHorizontal: spacing.sm,
  },
});
