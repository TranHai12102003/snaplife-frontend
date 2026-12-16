import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { API_CONFIG } from '../constants/config';

type UnauthorizedHandler = () => void | Promise<void>;
let onUnauthorizedHandler: UnauthorizedHandler | null = null;
let isHandlingUnauthorized = false;

export const setUnauthorizedHandler = (handler: UnauthorizedHandler | null) => {
  onUnauthorizedHandler = handler;
};

export const apiClient = axios.create({
  baseURL: API_CONFIG.BASE_URL,
  timeout: API_CONFIG.TIMEOUT_MS,
});

// Request interceptor: Attach JWT token & handle FormData vs JSON Content-Type properly in Axios 1.x
apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    try {
      let token: string | null = null;
      if (Platform.OS === 'web') {
        token = localStorage.getItem(API_CONFIG.TOKEN_KEY);
      } else {
        token = await SecureStore.getItemAsync(API_CONFIG.TOKEN_KEY);
      }

      if (token) {
        config.headers.set('Authorization', `Bearer ${token}`);
      }
    } catch (error) {
      console.warn('Error reading token from storage:', error);
    }

    if (config.data instanceof FormData) {
      if (Platform.OS === 'web') {
        // Delete Content-Type so the browser automatically sets multipart/form-data with boundary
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

// Response interceptor: Global error logger & 401 session sync
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const status = error.response?.status;
    const url = error.config?.url;
    const method = error.config?.method?.toUpperCase();

    if (__DEV__) {
      console.warn(
        `[API Error] ${method || 'REQ'} ${API_CONFIG.BASE_URL}${url || ''} -> ${status ?? 'NETWORK_ERROR'}`,
        error.response?.data ?? error.message
      );
    }

    if (status === 401) {
      try {
        if (Platform.OS === 'web') {
          localStorage.removeItem(API_CONFIG.TOKEN_KEY);
          localStorage.removeItem(API_CONFIG.USER_INFO_KEY);
        } else {
          await SecureStore.deleteItemAsync(API_CONFIG.TOKEN_KEY);
          await SecureStore.deleteItemAsync(API_CONFIG.USER_INFO_KEY);
        }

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
