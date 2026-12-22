import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { API_CONFIG } from '../constants/config';
import { PERMISSION_ERROR_CODES } from '../constants/permissions';
import { LoginResponse, MeVModel } from '../types/auth.types';

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

type UnauthorizedHandler = () => void | Promise<void>;
type SessionRefreshedHandler = (
  token: string,
  refreshToken?: string | null,
  user?: MeVModel | null
) => void | Promise<void>;

type RefreshOutcome =
  | { status: 'refreshed'; data: LoginResponse }
  | { status: 'revoked' }
  | { status: 'network_error' };

let onUnauthorizedHandler: UnauthorizedHandler | null = null;
let onSessionRefreshedHandler: SessionRefreshedHandler | null = null;
let isHandlingUnauthorized = false;
let activeRefreshPromise: Promise<RefreshOutcome> | null = null;

export const setUnauthorizedHandler = (handler: UnauthorizedHandler | null) => {
  onUnauthorizedHandler = handler;
};

export const setSessionRefreshedHandler = (handler: SessionRefreshedHandler | null) => {
  onSessionRefreshedHandler = handler;
};

const readStorage = async (key: string): Promise<string | null> => {
  if (Platform.OS === 'web') {
    return localStorage.getItem(key);
  }
  return await SecureStore.getItemAsync(key);
};

const writeStorage = async (key: string, value: string): Promise<void> => {
  if (Platform.OS === 'web') {
    localStorage.setItem(key, value);
  } else {
    await SecureStore.setItemAsync(key, value);
  }
};

const removeStorage = async (key: string): Promise<void> => {
  if (Platform.OS === 'web') {
    localStorage.removeItem(key);
  } else {
    await SecureStore.deleteItemAsync(key);
  }
};

const clearStoredSession = async () => {
  await Promise.all([
    removeStorage(API_CONFIG.TOKEN_KEY),
    removeStorage(API_CONFIG.REFRESH_TOKEN_KEY),
    removeStorage(API_CONFIG.USER_INFO_KEY),
  ]);
};

const isAuthBypassUrl = (url?: string): boolean => {
  if (!url) return false;
  const lower = url.toLowerCase();
  return (
    lower.includes('/api/auth/login') ||
    lower.includes('/api/auth/register') ||
    lower.includes('/api/auth/refreshtoken') ||
    lower.includes('/api/auth/logout')
  );
};

const performSingleFlightRefresh = async (): Promise<RefreshOutcome> => {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async (): Promise<RefreshOutcome> => {
    try {
      const storedRefreshToken = await readStorage(API_CONFIG.REFRESH_TOKEN_KEY);
      if (!storedRefreshToken) {
        return { status: 'revoked' };
      }

      // Use raw axios instance to avoid re-entering apiClient interceptors
      const res = await axios.post<LoginResponse>(
        `${API_CONFIG.BASE_URL}/api/Auth/RefreshToken`,
        { RefreshToken: storedRefreshToken },
        {
          timeout: API_CONFIG.TIMEOUT_MS,
          headers: { 'Content-Type': 'application/json' },
        }
      );

      const data = res.data;
      if (!data?.IsSuccess || !data.Token) {
        return { status: 'revoked' };
      }

      await writeStorage(API_CONFIG.TOKEN_KEY, data.Token);
      if (data.RefreshToken) {
        await writeStorage(API_CONFIG.REFRESH_TOKEN_KEY, data.RefreshToken);
      }
      if (data.User) {
        await writeStorage(API_CONFIG.USER_INFO_KEY, JSON.stringify(data.User));
      }

      if (onSessionRefreshedHandler) {
        await onSessionRefreshedHandler(data.Token, data.RefreshToken, data.User);
      }

      return { status: 'refreshed', data };
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const refreshStatus = err.response?.status;
        if (refreshStatus === 400 || refreshStatus === 401 || refreshStatus === 403) {
          return { status: 'revoked' };
        }
      }
      // Transient network error, timeout, or 5xx (e.g., Render cold-start) -> preserve local session
      return { status: 'network_error' };
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
};

/**
 * Shared single-flight JWT refresh helper for non-Axios transports (e.g., SignalR).
 * Reuses any in-flight refresh call so REST & SignalR never collide on refresh-token rotation.
 */
export const refreshAccessToken = async (): Promise<string | null> => {
  const outcome = await performSingleFlightRefresh();
  return outcome.status === 'refreshed' ? outcome.data.Token ?? null : null;
};

export const apiClient = axios.create({
  baseURL: API_CONFIG.BASE_URL,
  timeout: API_CONFIG.TIMEOUT_MS,
});

// Request interceptor: Attach JWT token & handle FormData vs JSON Content-Type properly in Axios 1.x
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    try {
      const token = await readStorage(API_CONFIG.TOKEN_KEY);
      if (token) {
        config.headers.set('Authorization', `Bearer ${token}`);
      }
    } catch (error) {
      console.warn('Error reading token from storage:', error);
    }

    if (config.data instanceof FormData) {
      if (Platform.OS === 'web') {
        config.headers.delete('Content-Type');
      } else {
        config.headers.set('Content-Type', 'multipart/form-data');
      }
    } else if (!config.headers.has('Content-Type')) {
      config.headers.set('Content-Type', 'application/json');
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: Auto-refresh JWT on 401 (including PERMISSION_VERSION_MISMATCH), preserve session on 403
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const status = error.response?.status;
    const originalConfig = error.config as RetryableRequestConfig | undefined;
    const url = originalConfig?.url;
    const method = originalConfig?.method?.toUpperCase();
    const responseBody = error.response?.data as { ErrorCode?: string; Message?: string } | undefined;
    const errorCode = responseBody?.ErrorCode;

    if (__DEV__) {
      console.warn(
        `[API Error] ${method || 'REQ'} ${API_CONFIG.BASE_URL}${url || ''} -> ${status ?? 'NETWORK_ERROR'}${errorCode ? ` (${errorCode})` : ''}`,
        responseBody ?? error.message
      );
    }

    // 403 Forbidden: user is authenticated, just lacks specific binary permission -> NEVER log out
    if (status === 403) {
      return Promise.reject(error);
    }

    if (status === 401 && originalConfig) {
      const cannotRefresh =
        originalConfig._retry ||
        isAuthBypassUrl(url) ||
        errorCode === PERMISSION_ERROR_CODES.USER_INACTIVE ||
        errorCode === PERMISSION_ERROR_CODES.TOKEN_REVOKED;

      if (!cannotRefresh) {
        originalConfig._retry = true;
        const outcome = await performSingleFlightRefresh();
        if (outcome.status === 'refreshed' && outcome.data.Token) {
          originalConfig.headers.set('Authorization', `Bearer ${outcome.data.Token}`);
          return apiClient(originalConfig);
        }
        if (outcome.status === 'network_error') {
          // Do not log the user out on temporary connectivity loss or server wake-up
          return Promise.reject(error);
        }
      }

      // Refresh failed or terminal auth revocation -> clear local session and log out
      try {
        await clearStoredSession();

        if (onUnauthorizedHandler && !isHandlingUnauthorized) {
          isHandlingUnauthorized = true;
          try {
            await onUnauthorizedHandler();
          } finally {
            isHandlingUnauthorized = false;
          }
        }
      } catch (e) {
        console.warn('Error handling 401 unauthorized state:', e);
      }
    }

    return Promise.reject(error);
  }
);
