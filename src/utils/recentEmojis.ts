import { getStorageItem, setStorageItem } from './storage';

const STORAGE_KEY = 'snaplife_recent_reaction_emojis_v1';
const MAX_RECENT = 16;

let memoryCache: string[] | null = null;

export async function loadRecentEmojis(): Promise<string[]> {
  if (memoryCache) return memoryCache;

  try {
    const raw = await getStorageItem(STORAGE_KEY);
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
    // Ignore parse errors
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

  await setStorageItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}
