import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { MeVModel } from '../types/auth.types';
import { API_CONFIG } from '../constants/config';
import { authApi } from '../api/authApi';
import { setSessionRefreshedHandler, setUnauthorizedHandler } from '../api/client';
import {
  EffectivePermissionsMap,
  hasAnyAdminPermission,
  hasFunctionPermission,
  MaskInput,
  normalizePermissionsMap,
} from '../utils/permissionEngine';
import { useChatStore } from './useChatStore';
import { useExpenseStore } from './useExpenseStore';

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  user: MeVModel | null;
  permissions: EffectivePermissionsMap;
  isLoading: boolean;
  isAuthenticated: boolean;

  initAuth: () => Promise<void>;
  setAuth: (token: string, user?: MeVModel, refreshToken?: string | null) => Promise<void>;
  applyRefreshedSession: (
    token: string,
    refreshToken?: string | null,
    user?: MeVModel | null
  ) => void;
  logout: (options?: { skipServerRevoke?: boolean; allDevices?: boolean }) => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasPermission: (functionCode: string, requiredBit: MaskInput) => boolean;
  canAccessAdmin: () => boolean;
}

const saveStorageItem = async (key: string, value: string) => {
  if (Platform.OS === 'web') {
    localStorage.setItem(key, value);
  } else {
    await SecureStore.setItemAsync(key, value);
  }
};

const getStorageItem = async (key: string): Promise<string | null> => {
  if (Platform.OS === 'web') {
    return localStorage.getItem(key);
  }
  return await SecureStore.getItemAsync(key);
};

const removeStorageItem = async (key: string) => {
  if (Platform.OS === 'web') {
    localStorage.removeItem(key);
  } else {
    await SecureStore.deleteItemAsync(key);
  }
};

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  refreshToken: null,
  user: null,
  permissions: {},
  isLoading: true,
  isAuthenticated: false,

  initAuth: async () => {
    try {
      const [storedToken, storedRefreshToken, storedUserJson] = await Promise.all([
        getStorageItem(API_CONFIG.TOKEN_KEY),
        getStorageItem(API_CONFIG.REFRESH_TOKEN_KEY),
        getStorageItem(API_CONFIG.USER_INFO_KEY),
      ]);

      if (storedToken) {
        let parsedUser: MeVModel | null = null;
        if (storedUserJson) {
          try {
            parsedUser = JSON.parse(storedUserJson);
          } catch {
            console.warn('Failed to parse cached user json');
          }
        }

        set({
          token: storedToken,
          refreshToken: storedRefreshToken,
          user: parsedUser,
          permissions: normalizePermissionsMap(parsedUser?.EffectivePermissions),
          isAuthenticated: true,
          isLoading: false,
        });

        // Silently fetch fresh profile & up-to-date binary permissions in background
        get().refreshProfile();
      } else {
        set({
          token: null,
          refreshToken: null,
          user: null,
          permissions: {},
          isAuthenticated: false,
          isLoading: false,
        });
      }
    } catch (error) {
      console.error('Failed to initialize auth state:', error);
      set({
        token: null,
        refreshToken: null,
        user: null,
        permissions: {},
        isAuthenticated: false,
        isLoading: false,
      });
    }
  },

  setAuth: async (token: string, user?: MeVModel, refreshToken?: string | null) => {
    await saveStorageItem(API_CONFIG.TOKEN_KEY, token);
    if (refreshToken) {
      await saveStorageItem(API_CONFIG.REFRESH_TOKEN_KEY, refreshToken);
    }
    if (user) {
      await saveStorageItem(API_CONFIG.USER_INFO_KEY, JSON.stringify(user));
    }
    set({
      token,
      refreshToken: refreshToken ?? get().refreshToken,
      user: user || null,
      permissions: normalizePermissionsMap(user?.EffectivePermissions),
      isAuthenticated: true,
      isLoading: false,
    });
  },

  applyRefreshedSession: (token: string, refreshToken?: string | null, user?: MeVModel | null) => {
    const nextUser = user ?? get().user;
    set({
      token,
      refreshToken: refreshToken ?? get().refreshToken,
      user: nextUser,
      permissions: normalizePermissionsMap(nextUser?.EffectivePermissions),
      isAuthenticated: true,
    });
  },

  logout: async (options) => {
    const currentToken = get().token;
    const currentRefreshToken = get().refreshToken;

    if (!options?.skipServerRevoke && currentToken) {
      try {
        await authApi.logout({
          RefreshToken: currentRefreshToken ?? undefined,
          AllDevices: options?.allDevices ?? false,
        });
      } catch {
        // Never block local logout when backend is unreachable or token already expired
      }
    }

    await Promise.all([
      removeStorageItem(API_CONFIG.TOKEN_KEY),
      removeStorageItem(API_CONFIG.REFRESH_TOKEN_KEY),
      removeStorageItem(API_CONFIG.USER_INFO_KEY),
    ]);
    useChatStore.getState().reset();
    useExpenseStore.getState().reset();

    set({
      token: null,
      refreshToken: null,
      user: null,
      permissions: {},
      isAuthenticated: false,
      isLoading: false,
    });
  },

  refreshProfile: async () => {
    try {
      const res = await authApi.getMe();
      if (res.IsSuccess && res.Data) {
        await saveStorageItem(API_CONFIG.USER_INFO_KEY, JSON.stringify(res.Data));
        set({
          user: res.Data,
          permissions: normalizePermissionsMap(res.Data.EffectivePermissions),
        });
      }
    } catch (error) {
      console.warn('Failed to refresh profile:', error);
    }
  },

  hasPermission: (functionCode: string, requiredBit: MaskInput) =>
    hasFunctionPermission(get().permissions, functionCode, requiredBit),

  canAccessAdmin: () => hasAnyAdminPermission(get().permissions),
}));

// Keep Zustand auth state synchronized when Axios refreshes or revokes a session
setSessionRefreshedHandler((token, refreshToken, user) => {
  useAuthStore.getState().applyRefreshedSession(token, refreshToken, user);
});

setUnauthorizedHandler(() => {
  if (useAuthStore.getState().isAuthenticated) {
    return useAuthStore.getState().logout({ skipServerRevoke: true });
  }
});
