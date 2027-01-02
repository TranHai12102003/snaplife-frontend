import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet, AppState } from 'react-native';
import {
  NavigationContainer,
  DarkTheme,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { useAuthStore } from '../stores/useAuthStore';
import { useChatStore } from '../stores/useChatStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { AuthNavigator } from './AuthNavigator';
import { MainNavigator, MainStackParamList } from './MainNavigator';
import { InAppMessageBanner } from '../components/chat/InAppMessageBanner';
import { startChatSocket, stopChatSocket } from '../services/chatSocket';
import { colors } from '../theme';

const navigationRef = createNavigationContainerRef<MainStackParamList>();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    primary: colors.primary,
  },
};

export const RootNavigator = () => {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const token = useAuthStore((state) => state.token);
  const isLoading = useAuthStore((state) => state.isLoading);
  const initAuth = useAuthStore((state) => state.initAuth);
  const inAppMessageBannerEnabled = useSettingsStore((state) => state.inAppMessageBannerEnabled);
  const initLocalSettings = useSettingsStore((state) => state.initLocalSettings);
  const fetchRemoteSettings = useSettingsStore((state) => state.fetchRemoteSettings);

  useEffect(() => {
    initLocalSettings();
    initAuth();
  }, [initAuth, initLocalSettings]);

  // Tear down real-time SignalR connection only on logout or unmount
  useEffect(() => {
    if (!isAuthenticated) {
      stopChatSocket();
    }

    return () => {
      stopChatSocket();
    };
  }, [isAuthenticated]);

  // Connect (or reconnect if disconnected) whenever authenticated or after a silent JWT refresh
  useEffect(() => {
    if (isAuthenticated && token) {
      startChatSocket();
      fetchRemoteSettings();
    }
  }, [isAuthenticated, token, fetchRemoteSettings]);

  // Re-sync conversations & reconnect when app returns to foreground
  useEffect(() => {
    if (!isAuthenticated) return;

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        startChatSocket();
        useChatStore.getState().fetchConversations();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [isAuthenticated]);

  if (isLoading) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <NavigationContainer ref={navigationRef} theme={navTheme}>
        {isAuthenticated ? <MainNavigator /> : <AuthNavigator />}
      </NavigationContainer>

      {isAuthenticated && inAppMessageBannerEnabled ? (
        <InAppMessageBanner
          onOpenConversation={(banner) => {
            if (navigationRef.isReady()) {
              navigationRef.navigate('ChatDetail', {
                conversationId: banner.conversationId,
                initialOtherUser: banner.otherUser ?? null,
              });
            }
          }}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  splash: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
