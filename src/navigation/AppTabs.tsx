import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Users, Camera, Wallet, MessageCircle } from 'lucide-react-native';
import { colors, fonts, radii } from '../theme';
import { FeedScreen } from '../screens/feed/FeedScreen';
import { FriendsScreen } from '../screens/friends/FriendsScreen';
import { SnapCameraScreen } from '../screens/camera/SnapCameraScreen';
import { ExpenseDashboardScreen } from '../screens/expense/ExpenseDashboardScreen';
import { ChatListScreen } from '../screens/chat/ChatListScreen';
import { useChatStore } from '../stores/useChatStore';

export type AppTabsParamList = {
  FeedTab: { refreshTimestamp?: number } | undefined;
  FriendsTab: undefined;
  CameraTab: undefined;
  ExpenseTab: undefined;
  ChatTab: undefined;
};

const Tab = createBottomTabNavigator<AppTabsParamList>();

interface TabIconProps {
  focused: boolean;
  icon: React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>;
  badgeCount?: number;
}

const TabIcon: React.FC<TabIconProps> = ({ focused, icon: Icon, badgeCount }) => (
  <View style={[styles.tabIconWrapper, focused && styles.tabIconWrapperActive]}>
    <Icon
      color={focused ? colors.primary : colors.textMuted}
      size={21}
      strokeWidth={focused ? 2.4 : 1.9}
    />
    {badgeCount && badgeCount > 0 ? (
      <View style={styles.tabBadge}>
        <Text style={styles.tabBadgeText}>{badgeCount > 9 ? '9+' : badgeCount}</Text>
      </View>
    ) : null}
  </View>
);

const CenterSnapIcon: React.FC<{ focused: boolean }> = ({ focused }) => (
  <View style={[styles.centerFab, focused && styles.centerFabActive]}>
    <Camera color={colors.onPrimary} size={22} strokeWidth={2.4} />
  </View>
);

export const AppTabs = () => {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 8);
  const totalUnreadCount = useChatStore((s) => s.totalUnreadCount);
  const fetchConversations = useChatStore((s) => s.fetchConversations);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarStyle: [
          styles.tabBar,
          {
            height: 62 + bottomInset,
            paddingBottom: bottomInset,
          },
        ],
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarShowLabel: true,
        tabBarLabelStyle: styles.tabLabel,
      }}
    >
      <Tab.Screen
        name="FeedTab"
        component={FeedScreen}
        options={{
          tabBarLabel: 'Bảng tin',
          tabBarAccessibilityLabel: 'Bảng tin khoảnh khắc',
          tabBarIcon: ({ focused }) => <TabIcon focused={focused} icon={Home} />,
        }}
      />

      <Tab.Screen
        name="FriendsTab"
        component={FriendsScreen}
        options={{
          tabBarLabel: 'Bạn bè',
          tabBarAccessibilityLabel: 'Danh sách bạn bè và lời mời kết bạn',
          tabBarIcon: ({ focused }) => <TabIcon focused={focused} icon={Users} />,
        }}
      />

      <Tab.Screen
        name="CameraTab"
        component={SnapCameraScreen}
        options={{
          tabBarLabel: 'Snap',
          tabBarAccessibilityLabel: 'Chụp ảnh Snap và ghi chi tiêu',
          tabBarIcon: ({ focused }) => <CenterSnapIcon focused={focused} />,
        }}
      />

      <Tab.Screen
        name="ExpenseTab"
        component={ExpenseDashboardScreen}
        options={{
          tabBarLabel: 'Chi tiêu',
          tabBarAccessibilityLabel: 'Dashboard chi tiêu thị giác',
          tabBarIcon: ({ focused }) => <TabIcon focused={focused} icon={Wallet} />,
        }}
      />

      <Tab.Screen
        name="ChatTab"
        component={ChatListScreen}
        options={{
          tabBarLabel: 'Tin nhắn',
          tabBarAccessibilityLabel: 'Tin nhắn trực tiếp với bạn bè',
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} icon={MessageCircle} badgeCount={totalUnreadCount} />
          ),
        }}
      />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.background,
    borderTopWidth: 0,
    elevation: 0,
    shadowOpacity: 0,
    paddingTop: 6,
  },
  tabLabel: {
    fontFamily: fonts.bold,
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
  },
  tabIconWrapper: {
    width: 44,
    height: 30,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  tabBadge: {
    position: 'absolute',
    top: -2,
    right: 2,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  tabBadgeText: {
    fontFamily: fonts.extraBold,
    color: colors.text,
    fontSize: 9.5,
  },
  tabIconWrapperActive: {
    backgroundColor: colors.primaryTint,
  },
  centerFab: {
    width: 48,
    height: 34,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.photoPillBorder,
  },
  centerFabActive: {
    backgroundColor: colors.primaryPressed,
    transform: [{ scale: 1.04 }],
  },
});
