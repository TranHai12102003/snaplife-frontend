import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigatorScreenParams } from '@react-navigation/native';
import { AppTabs, AppTabsParamList } from './AppTabs';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { FriendsScreen } from '../screens/friends/FriendsScreen';
import { PostDetailScreen } from '../screens/post/PostDetailScreen';
import { ExpenseHistoryScreen } from '../screens/expense/ExpenseHistoryScreen';
import { AdminPermissionScreen } from '../screens/admin/AdminPermissionScreen';
import { ChatDetailScreen } from '../screens/chat/ChatDetailScreen';
import { SettingsScreen } from '../screens/settings/SettingsScreen';
import { BlockedUsersScreen } from '../screens/settings/BlockedUsersScreen';
import { UserSummaryVModel } from '../types/user.types';
import { colors } from '../theme';

export type MainStackParamList = {
  Tabs: NavigatorScreenParams<AppTabsParamList>;
  Profile: undefined;
  Friends: undefined;
  PostDetail: { postId: number };
  ExpenseHistory:
    | {
        initialCategoryId?: number;
        initialFromDate?: string;
        initialToDate?: string;
        initialDateLabel?: string;
      }
    | undefined;
  AdminPermissions: undefined;
  Settings: undefined;
  BlockedUsers: undefined;
  ChatDetail: {
    conversationId: number;
    initialOtherUser?: UserSummaryVModel | null;
  };
};

const Stack = createNativeStackNavigator<MainStackParamList>();

export const MainNavigator = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="Tabs" component={AppTabs} />
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="Friends" component={FriendsScreen} />
      <Stack.Screen name="PostDetail" component={PostDetailScreen} />
      <Stack.Screen name="ExpenseHistory" component={ExpenseHistoryScreen} />
      <Stack.Screen name="AdminPermissions" component={AdminPermissionScreen} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="BlockedUsers" component={BlockedUsersScreen} />
      <Stack.Screen name="ChatDetail" component={ChatDetailScreen} />
    </Stack.Navigator>
  );
};
