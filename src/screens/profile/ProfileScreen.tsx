import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Platform,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import {
  LogOut,
  Sparkles,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  Wallet,
  Edit3,
  MapPin,
  Pin,
  Shield,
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
import { useAuthStore } from '../../stores/useAuthStore';
import { postApi } from '../../api/postApi';
import { userApi } from '../../api/userApi';
import { expenseApi } from '../../api/expenseApi';
import { PostDetailVModel } from '../../types/post.types';
import { UserProfileVModel } from '../../types/user.types';
import { formatCompactCurrency, formatCurrency, getFullMediaUrl } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';
import { EditProfileModal } from '../../components/profile/EditProfileModal';
import { MainStackParamList } from '../../navigation/MainNavigator';
import { usePermission } from '../../hooks/usePermission';

const PAGE_SIZE = 9;
const GAP_SIZE = 8;

type ProfileNavProp = NativeStackNavigationProp<MainStackParamList>;

export const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<ProfileNavProp>();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const refreshProfile = useAuthStore((state) => state.refreshProfile);
  const { canAccessAdmin } = usePermission();

  const [profileDetail, setProfileDetail] = useState<UserProfileVModel | null>(null);
  const [todaySpent, setTodaySpent] = useState<number>(0);
  const [myPosts, setMyPosts] = useState<PostDetailVModel[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const currentPageRef = useRef(1);
  const [isLoadingPosts, setIsLoadingPosts] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const totalPages = Math.ceil(totalRecords / PAGE_SIZE) || 1;

  const rows: PostDetailVModel[][] = [];
  for (let i = 0; i < myPosts.length; i += 3) {
    rows.push(myPosts.slice(i, i + 3));
  }

  const loadMyPosts = useCallback(async (userId: string, page: number = 1) => {
    setIsLoadingPosts(true);
    try {
      const targetPage = Math.max(1, page);
      const res = await postApi.getUserPosts(userId, {
        PageNumber: targetPage,
        PageSize: PAGE_SIZE,
      });
      const records = res.Records || [];
      const total = res.TotalRecords || 0;

      // If user deleted the last item on page > 1, step back cleanly to the previous page
      if (records.length === 0 && targetPage > 1 && total > 0) {
        const fallbackPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
        const prevRes = await postApi.getUserPosts(userId, {
          PageNumber: fallbackPage,
          PageSize: PAGE_SIZE,
        });
        setMyPosts(prevRes.Records || []);
        setTotalRecords(prevRes.TotalRecords || 0);
        currentPageRef.current = fallbackPage;
        setCurrentPage(fallbackPage);
        return;
      }

      setMyPosts(records);
      setTotalRecords(total);
      currentPageRef.current = targetPage;
      setCurrentPage(targetPage);
    } catch (e) {
      console.warn('Failed to load user posts:', e);
    } finally {
      setIsLoadingPosts(false);
    }
  }, []);

  const loadProfileStats = useCallback(async (userId: string) => {
    try {
      const now = new Date();
      const todayFrom = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
      const todayTo = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

      const [profileRes, todaySummaryRes] = await Promise.all([
        userApi.getProfile(userId),
        expenseApi.getSummary(todayFrom.toISOString(), todayTo.toISOString()),
      ]);

      setProfileDetail(profileRes);
      if (todaySummaryRes.IsSuccess && todaySummaryRes.Data) {
        setTodaySpent(todaySummaryRes.Data.TotalAmount || 0);
      }
    } catch (e) {
      console.warn('Failed to load profile stats:', e);
    }
  }, []);

  const loadAll = useCallback(
    async (refresh = false) => {
      if (refresh) setIsRefreshing(true);
      try {
        await refreshProfile();
        if (user?.Id) {
          const targetPage = refresh ? 1 : currentPageRef.current;
          await Promise.all([loadProfileStats(user.Id), loadMyPosts(user.Id, targetPage)]);
        }
      } finally {
        setIsRefreshing(false);
      }
    },
    [user?.Id, refreshProfile, loadProfileStats, loadMyPosts]
  );

  useFocusEffect(
    useCallback(() => {
      loadAll(false);
    }, [loadAll])
  );

  const handleLogout = () => {
    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm('Bạn có chắc chắn muốn đăng xuất khỏi SnapLife?')
      ) {
        logout();
      }
      return;
    }
    Alert.alert('Đăng xuất', 'Bạn có chắc chắn muốn đăng xuất khỏi SnapLife?', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: () => logout() },
    ]);
  };

  const resolvedAvatar = profileDetail?.AvatarUrl || user?.AvatarUrl;
  const avatarUrl = resolvedAvatar ? getFullMediaUrl(resolvedAvatar, 'avatar') : null;
  const displayName =
    profileDetail?.FullName || user?.FullName || user?.UserName || 'Người dùng Snap';
  const displayBio = profileDetail?.Bio ?? user?.Bio;
  const displayAddress = profileDetail?.Address;
  const friendsCount = profileDetail?.FriendsCount ?? 0;

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      {/* Top Bar */}
      <View style={commonStyles.screenHeader}>
        <View style={commonStyles.row}>
          {navigation.canGoBack() ? (
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backBtn}
              accessibilityRole="button"
              accessibilityLabel="Quay lại"
              hitSlop={touchTarget.hitSlopSm}
            >
              <ChevronLeft color={colors.text} size={24} />
            </TouchableOpacity>
          ) : null}
          <Text style={typography.h3}>@{user?.UserName || 'snapuser'}</Text>
        </View>
        <TouchableOpacity
          onPress={handleLogout}
          style={styles.logoutBtn}
          accessibilityRole="button"
          accessibilityLabel="Đăng xuất"
          hitSlop={touchTarget.hitSlopSm}
        >
          <LogOut color={colors.error} size={22} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={commonStyles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => loadAll(true)}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Profile Card */}
        <View style={styles.profileSection}>
          <View style={styles.avatarWrapper}>
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatar} cachePolicy="memory-disk" />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Text style={styles.avatarText}>
                  {(displayName[0] || 'S').toUpperCase()}
                </Text>
              </View>
            )}
          </View>

          <Text style={styles.fullName}>{displayName}</Text>
          <Text style={styles.emailText}>{user?.Email}</Text>

          {displayBio ? <Text style={styles.bioText}>{displayBio}</Text> : null}

          {displayAddress ? (
            <View style={styles.addressRow}>
              <MapPin color={colors.textSecondary} size={13} />
              <Text style={styles.addressText}>{displayAddress}</Text>
            </View>
          ) : null}

          {/* Edit Profile Button */}
          <TouchableOpacity
            style={styles.editProfileBtn}
            onPress={() => {
              haptics.light();
              setIsEditModalOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Chỉnh sửa hồ sơ cá nhân"
          >
            <Edit3 color={colors.text} size={15} />
            <Text style={styles.editProfileText}>Chỉnh sửa hồ sơ</Text>
          </TouchableOpacity>

          {/* Admin Binary Permission Entry Point (only visible to Admins/Moderators with System permissions) */}
          {canAccessAdmin ? (
            <TouchableOpacity
              style={styles.adminPermBtn}
              onPress={() => {
                haptics.light();
                navigation.navigate('AdminPermissions');
              }}
              accessibilityRole="button"
              accessibilityLabel="Mở trang quản trị phân quyền"
            >
              <Shield color={colors.primary} size={15} />
              <Text style={styles.adminPermText}>Quản trị phân quyền</Text>
            </TouchableOpacity>
          ) : null}

          {/* Real Stats Card (Snaps | Friends -> FriendsScreen | Today -> ExpenseTab) */}
          <View style={styles.statsCard}>
            <View style={styles.statBox}>
              <Text style={[styles.statNumber, tabularNums]}>{totalRecords}</Text>
              <Text style={styles.statLabel}>Snaps</Text>
            </View>

            <View style={styles.statDivider} />

            <TouchableOpacity
              style={styles.statBox}
              onPress={() => {
                haptics.light();
                navigation.navigate('Friends');
              }}
              accessibilityRole="button"
              accessibilityLabel={`${friendsCount} bạn bè, chạm để mở danh sách bạn bè`}
            >
              <Text style={[styles.statNumber, tabularNums]}>{friendsCount}</Text>
              <Text style={styles.statLabel}>Bạn bè</Text>
            </TouchableOpacity>

            <View style={styles.statDivider} />

            <TouchableOpacity
              style={styles.statBox}
              onPress={() => {
                haptics.light();
                navigation.navigate('Tabs', { screen: 'ExpenseTab' });
              }}
              accessibilityRole="button"
              accessibilityLabel={`Hôm nay chi ${formatCurrency(todaySpent)}, chạm để xem chi tiêu`}
            >
              <Text style={[styles.statNumber, styles.statTodayAmount, tabularNums]} numberOfLines={1}>
                {todaySpent > 0 ? `${formatCompactCurrency(todaySpent)} ₫` : '0 ₫'}
              </Text>
              <Text style={styles.statLabel}>Hôm nay</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* My Snaps Gallery Grid 3x3 */}
        <View style={[commonStyles.card, styles.gridSection]}>
          <View style={[commonStyles.rowBetween, { marginBottom: 16 }]}>
            <View style={commonStyles.row}>
              <ImageIcon color={colors.primary} size={18} />
              <Text style={styles.gridTitle}>Bộ sưu tập ảnh ({totalRecords})</Text>
            </View>
            {totalPages > 1 && (
              <View style={commonStyles.pillBadge}>
                <Text style={[commonStyles.pillBadgeText, tabularNums]}>
                  Trang {currentPage}/{totalPages}
                </Text>
              </View>
            )}
          </View>

          {isLoadingPosts ? (
            <View style={styles.loadingWrapper}>
              <ActivityIndicator color={colors.primary} size="small" />
            </View>
          ) : myPosts.length > 0 ? (
            <>
              <View style={styles.grid}>
                {rows.map((row, rowIndex) => (
                  <View
                    key={`row-${rowIndex}`}
                    style={[
                      styles.gridRow,
                      rowIndex === rows.length - 1 && styles.gridRowLast,
                    ]}
                  >
                    {row.map((item) => {
                      const img = item.Medias?.[0]?.FileUrl
                        ? getFullMediaUrl(item.Medias[0].FileUrl, 'thumb')
                        : null;
                      return (
                        <TouchableOpacity
                          key={item.Id}
                          activeOpacity={0.85}
                          onPress={() => {
                            haptics.light();
                            navigation.navigate('PostDetail', { postId: item.Id });
                          }}
                          style={styles.gridItem}
                          accessibilityRole="button"
                          accessibilityLabel={`Xem chi tiết bài Snap ${item.FoodName || item.Content || ''}`}
                        >
                          {img ? (
                            <Image
                              source={{ uri: img }}
                              style={styles.gridImage}
                              cachePolicy="memory-disk"
                            />
                          ) : (
                            <View style={[styles.gridImage, styles.gridPlaceholder]}>
                              <Sparkles color={colors.textSecondary} size={20} />
                            </View>
                          )}
                          {item.IsPinned ? (
                            <View style={styles.gridPinBadge}>
                              <Pin color={colors.text} size={11} strokeWidth={2.4} />
                            </View>
                          ) : null}
                          {item.IsExpense ? (
                            <View style={styles.gridExpenseBadge}>
                              <Wallet color={colors.primary} size={13} strokeWidth={2.2} />
                            </View>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                    {row.length < 3 &&
                      Array.from({ length: 3 - row.length }).map((_, idx) => (
                        <View key={`spacer-${idx}`} style={styles.gridSpacer} />
                      ))}
                  </View>
                ))}
              </View>

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <View style={styles.paginationRow}>
                  <TouchableOpacity
                    style={[styles.pageBtn, currentPage <= 1 && styles.pageBtnDisabled]}
                    disabled={currentPage <= 1 || isLoadingPosts}
                    onPress={() => user?.Id && loadMyPosts(user.Id, currentPage - 1)}
                  >
                    <ChevronLeft
                      color={currentPage <= 1 ? colors.textMuted : colors.text}
                      size={18}
                    />
                    <Text
                      style={[
                        styles.pageBtnText,
                        currentPage <= 1 && styles.pageBtnTextDisabled,
                      ]}
                    >
                      Trước
                    </Text>
                  </TouchableOpacity>

                  <Text style={[styles.paginationIndicator, tabularNums]}>
                    {currentPage} / {totalPages}
                  </Text>

                  <TouchableOpacity
                    style={[
                      styles.pageBtn,
                      currentPage >= totalPages && styles.pageBtnDisabled,
                    ]}
                    disabled={currentPage >= totalPages || isLoadingPosts}
                    onPress={() => user?.Id && loadMyPosts(user.Id, currentPage + 1)}
                  >
                    <Text
                      style={[
                        styles.pageBtnText,
                        currentPage >= totalPages && styles.pageBtnTextDisabled,
                      ]}
                    >
                      Sau
                    </Text>
                    <ChevronRight
                      color={currentPage >= totalPages ? colors.textMuted : colors.text}
                      size={18}
                    />
                  </TouchableOpacity>
                </View>
              )}
            </>
          ) : (
            <View style={styles.emptyGrid}>
              <Text style={styles.emptyGridText}>Bạn chưa đăng khoảnh khắc nào.</Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Edit Own Profile Modal */}
      <EditProfileModal
        visible={isEditModalOpen}
        profile={profileDetail}
        fallbackUser={user}
        onClose={() => setIsEditModalOpen(false)}
        onSaved={(updated) => {
          if (updated) setProfileDetail(updated);
          refreshProfile();
          if (user?.Id) loadProfileStats(user.Id);
        }}
      />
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
  logoutBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  avatarWrapper: {
    marginBottom: 14,
  },
  avatar: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  avatarPlaceholder: {
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.primary,
  },
  fullName: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 4,
  },
  emailText: {
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  bioText: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 2,
    paddingHorizontal: 24,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  addressText: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  editProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 18,
    minHeight: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  editProfileText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  adminPermBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
    minHeight: 40,
    paddingHorizontal: 18,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
  },
  adminPermText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  statsCard: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    paddingVertical: 14,
    paddingHorizontal: 12,
    width: '100%',
    marginTop: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  statDivider: {
    width: 1,
    backgroundColor: colors.border,
    height: '100%',
  },
  statNumber: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 4,
  },
  statTodayAmount: {
    color: colors.primary,
  },
  statLabel: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  gridSection: {
    padding: 16,
  },
  gridTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginLeft: 8,
  },
  loadingWrapper: {
    paddingVertical: 36,
    alignItems: 'center',
  },
  grid: {
    width: '100%',
  },
  gridRow: {
    flexDirection: 'row',
    gap: GAP_SIZE,
    marginBottom: GAP_SIZE,
  },
  gridRowLast: {
    marginBottom: 0,
  },
  gridItem: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: colors.surfaceLight,
  },
  gridSpacer: {
    flex: 1,
  },
  gridImage: {
    width: '100%',
    height: '100%',
  },
  gridPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridPinBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: colors.photoPill,
    borderRadius: 8,
    padding: 4,
  },
  gridExpenseBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: colors.photoPill,
    borderRadius: 8,
    padding: 4,
  },
  emptyGrid: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyGridText: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  pageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceLight,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pageBtnDisabled: {
    opacity: 0.4,
  },
  pageBtnText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    marginHorizontal: 4,
  },
  pageBtnTextDisabled: {
    color: colors.textMuted,
  },
  paginationIndicator: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
});
