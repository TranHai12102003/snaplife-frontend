import { Platform } from 'react-native';
import Constants from 'expo-constants';

const API_PORT = Number(process.env.EXPO_PUBLIC_API_PORT) || 5000;

const normalizeUrl = (url: string): string => url.trim().replace(/\/+$/, '');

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

const resolveBaseUrl = (): string => {
  // 1. Explicit URL from environment (.env.production / eas.json / .env.development.local / dev tunnel)
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) {
    return normalizeUrl(envUrl);
  }

  // 2. Release / APK / Production build MUST configure EXPO_PUBLIC_API_URL
  if (!__DEV__) {
    console.error(
      '[SnapLife API] Missing EXPO_PUBLIC_API_URL in production build! Set it in .env.production or eas.json before building.'
    );
    return '';
  }

  // 3. Development: Web browser
  if (Platform.OS === 'web') {
    return `http://localhost:${API_PORT}`;
  }

  // 4. Development: Phone or Emulator via Expo Go (hostUri / debuggerHost / auto-detected LAN IP)
  const debuggerHost =
    Constants.expoConfig?.hostUri ??
    (Constants.manifest2 as any)?.extra?.expoGo?.debuggerHost ??
    Constants.linkingUri;

  const host = extractHostFromUri(debuggerHost) || process.env.EXPO_PUBLIC_LAN_IP?.trim() || null;
  if (host) {
    return `http://${host}:${API_PORT}`;
  }

  // 5. Development fallbacks (Android emulator uses 10.0.2.2, iOS simulator uses localhost)
  return Platform.OS === 'android'
    ? `http://10.0.2.2:${API_PORT}`
    : `http://localhost:${API_PORT}`;
};

const resolvedBaseUrl = resolveBaseUrl();

if (__DEV__) {
  console.log(`[SnapLife API] BASE_URL = ${resolvedBaseUrl} (Platform: ${Platform.OS})`);
}

export const API_CONFIG = {
  BASE_URL: resolvedBaseUrl,
  API_PREFIX: '/api',
  // 45s to tolerate Render Free Tier cold-start wake-up (~30-40s after 15m idle)
  TIMEOUT_MS: 45000,
  TOKEN_KEY: 'snaplife_jwt_token',
  REFRESH_TOKEN_KEY: 'snaplife_refresh_token',
  USER_INFO_KEY: 'snaplife_user_info',
  LOCAL_SETTINGS_KEY: 'snaplife_local_settings',
};
