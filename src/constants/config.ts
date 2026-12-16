import { Platform } from 'react-native';
import Constants from 'expo-constants';

const API_PORT = 5000;

const extractHostFromUri = (uri?: string | null): string | null => {
  if (!uri) return null;
  const cleaned = uri.replace(/^[a-zA-Z]+:\/\//, '');
  const host = cleaned.split(':')[0]?.split('/')[0];
  // Ignore Expo tunnel domains because they only tunnel Metro (8081), not local backend (5000)
  if (!host || host.includes('exp.direct') || host.includes('expo.dev')) {
    return null;
  }
  return host;
};

const getDevHost = (): string => {
  // 0. Explicit override via .env (EXPO_PUBLIC_API_URL=http://192.168.1.x:5000)
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/$/, '');
  }

  // 1. Web browser (Chrome/Edge)
  if (Platform.OS === 'web') {
    return `http://localhost:${API_PORT}`;
  }

  // 2. Phone or Emulator via Expo Go (SDK 58 supports expoConfig.hostUri & manifest2.extra.expoGo.debuggerHost)
  const debuggerHost =
    Constants.expoConfig?.hostUri ??
    (Constants.manifest2 as any)?.extra?.expoGo?.debuggerHost ??
    Constants.linkingUri;

  const host = extractHostFromUri(debuggerHost);
  if (host) {
    return `http://${host}:${API_PORT}`;
  }

  // 3. Fallbacks
  return Platform.OS === 'android'
    ? `http://10.0.2.2:${API_PORT}`
    : `http://192.168.1.68:${API_PORT}`;
};

const resolvedBaseUrl = getDevHost();

if (__DEV__) {
  console.log(`[SnapLife API] BASE_URL = ${resolvedBaseUrl} (Platform: ${Platform.OS})`);
}

export const API_CONFIG = {
  BASE_URL: resolvedBaseUrl,
  API_PREFIX: '/api',
  TIMEOUT_MS: 20000,
  TOKEN_KEY: 'snaplife_jwt_token',
  USER_INFO_KEY: 'snaplife_user_info',
};
