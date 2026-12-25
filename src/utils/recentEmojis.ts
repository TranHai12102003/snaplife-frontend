import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const STORAGE_KEY = 'snaplife_recent_reaction_emojis_v1';
const MAX_RECENT = 16;

let memoryCache: string[] | null = null;

export async function loadRecentEmojis(): Promise<string[]> {
  if (memoryCache) return memoryCache;

  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        raw = window.localStorage.getItem(STORAGE_KEY);
      }
    } else {
      raw = await SecureStore.getItemAsync(STORAGE_KEY);
    }

    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryCache = parsed
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .slice(0, MAX_RECENT);
        return memoryCache;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  memoryCache = [];
  return memoryCache;
}

export async function recordRecentEmoji(emoji: string): Promise<string[]> {
  const trimmed = emoji.trim();
  if (!trimmed) return memoryCache ?? [];

  const current = await loadRecentEmojis();
  const next = [trimmed, ...current.filter((e) => e !== trimmed)].slice(0, MAX_RECENT);
  memoryCache = next;

  try {
    const serialized = JSON.stringify(next);
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, serialized);
      }
    } else {
      await SecureStore.setItemAsync(STORAGE_KEY, serialized);
    }
  } catch {
    // Ignore storage write errors
  }

  return next;
}
