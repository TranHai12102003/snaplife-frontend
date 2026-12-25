import dataByGroup from 'unicode-emoji-json/data-by-group.json';
import { ReactionType } from '../types/post.types';

export interface ReactionEmojiItem {
  type: ReactionType;
  emoji: string;
  label: string;
}

export interface UnicodeEmojiEntry {
  emoji: string;
  name: string;
  searchText: string;
}

export interface EmojiCategoryGroup {
  id: string;
  icon: string;
  title: string;
  emojis: UnicodeEmojiEntry[];
}

interface RawUnicodeGroup {
  name: string;
  slug: string;
  emojis: Array<{
    emoji: string;
    name: string;
    slug: string;
  }>;
}

// Pure ASCII Unicode escape sequences prevent file-encoding corruption across editors/Git
export const CANONICAL_EMOJIS = {
  heart: '\u2764\uFE0F',
  joy: '\u{1F602}',
  drooling: '\u{1F924}',
  fire: '\u{1F525}',
  surprised: '\u{1F62E}',
  cry: '\u{1F622}',
} as const;

const VARIATION_SELECTOR_16 = /\uFE0F/g;
const BARE_HEART = '\u2764';

export const REACTION_EMOJIS: ReactionEmojiItem[] = [
  { type: ReactionType.Like, emoji: CANONICAL_EMOJIS.heart, label: 'Yêu thích' },
  { type: ReactionType.Haha, emoji: CANONICAL_EMOJIS.joy, label: 'Haha' },
  { type: ReactionType.Love, emoji: CANONICAL_EMOJIS.drooling, label: 'Thèm quá' },
  { type: ReactionType.Wow, emoji: CANONICAL_EMOJIS.fire, label: 'Tuyệt đỉnh' },
  { type: ReactionType.Sad, emoji: CANONICAL_EMOJIS.surprised, label: 'Bất ngờ' },
  { type: ReactionType.Angry, emoji: CANONICAL_EMOJIS.cry, label: 'Buồn' },
];

export const DEFAULT_QUICK_EMOJIS: string[] = [
  CANONICAL_EMOJIS.heart,
  CANONICAL_EMOJIS.joy,
  CANONICAL_EMOJIS.drooling,
];

export function canonicalizeEmoji(emoji: string): string {
  const trimmed = emoji.trim();
  return trimmed === BARE_HEART ? CANONICAL_EMOJIS.heart : trimmed;
}

export function emojiCanonicalKey(emoji: string): string {
  return canonicalizeEmoji(emoji).replace(VARIATION_SELECTOR_16, '');
}

export function areSameEmoji(left?: string | null, right?: string | null): boolean {
  if (!left || !right) return false;
  return emojiCanonicalKey(left) === emojiCanonicalKey(right);
}

export function reactionTypeToEmoji(type?: ReactionType | null): string | null {
  if (type == null) return null;
  const found = REACTION_EMOJIS.find((r) => r.type === type);
  return found?.emoji ?? CANONICAL_EMOJIS.heart;
}

export function inferReactionTypeFromEmoji(emoji: string): ReactionType {
  const key = emojiCanonicalKey(emoji);
  const found = REACTION_EMOJIS.find((r) => emojiCanonicalKey(r.emoji) === key);
  return found?.type ?? ReactionType.Like;
}

export function resolvePostUserEmoji(
  userReactionEmoji?: string | null,
  userReaction?: ReactionType | null
): string | null {
  if (userReactionEmoji && userReactionEmoji.trim()) {
    return canonicalizeEmoji(userReactionEmoji);
  }
  return reactionTypeToEmoji(userReaction);
}

export function resolvePostTopEmojis(
  topReactionEmojis?: string[] | null,
  topReactions?: ReactionType[] | null
): string[] {
  const source: string[] = [];

  if (Array.isArray(topReactionEmojis) && topReactionEmojis.length > 0) {
    topReactionEmojis.forEach((e) => {
      if (e && e.trim()) source.push(canonicalizeEmoji(e));
    });
  } else if (Array.isArray(topReactions) && topReactions.length > 0) {
    topReactions.forEach((t) => {
      const mapped = reactionTypeToEmoji(t);
      if (mapped) source.push(mapped);
    });
  }

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const emoji of source) {
    const key = emojiCanonicalKey(emoji);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(emoji);
      if (unique.length >= 3) break;
    }
  }
  return unique;
}

const GROUP_DISPLAY_CONFIG: Array<{ slug: string; icon: string; title: string }> = [
  { slug: 'smileys_emotion', icon: '\u{1F60A}', title: 'Cảm xúc' },
  { slug: 'food_drink', icon: '\u{1F35C}', title: 'Đồ ăn & Uống' },
  { slug: 'people_body', icon: '\u{1FAF6}', title: 'Cử chỉ & Người' },
  { slug: 'animals_nature', icon: '\u{1F436}', title: 'Thiên nhiên' },
  { slug: 'activities', icon: '\u{1F389}', title: 'Hoạt động' },
  { slug: 'travel_places', icon: '\u2708\uFE0F', title: 'Du lịch' },
  { slug: 'objects', icon: '\u{1F4F8}', title: 'Đồ vật' },
  { slug: 'symbols', icon: '\u2764\uFE0F', title: 'Biểu tượng' },
  { slug: 'flags', icon: '\u{1F1FB}\u{1F1F3}', title: 'Cờ' },
];

const rawGroups = dataByGroup as RawUnicodeGroup[];
const rawBySlug = new Map(rawGroups.map((g) => [g.slug, g]));

/**
 * Full ~1,900+ Unicode Emoji catalog sourced automatically from `unicode-emoji-json`
 * (zero manual emoji arrays to maintain).
 */
export const EMOJI_CATEGORIES: EmojiCategoryGroup[] = GROUP_DISPLAY_CONFIG.map((cfg) => {
  const raw = rawBySlug.get(cfg.slug);
  const emojis: UnicodeEmojiEntry[] = (raw?.emojis ?? []).map((item) => {
    const display = canonicalizeEmoji(item.emoji);
    return {
      emoji: display,
      name: item.name,
      searchText: `${item.name} ${item.slug.replace(/_/g, ' ')}`.toLowerCase(),
    };
  });
  return {
    id: cfg.slug,
    icon: cfg.icon,
    title: cfg.title,
    emojis,
  };
}).filter((g) => g.emojis.length > 0);

export const ALL_UNICODE_EMOJIS: UnicodeEmojiEntry[] = EMOJI_CATEGORIES.flatMap(
  (group) => group.emojis
);

const VI_SYNONYM_MAP: Array<[string, string[]]> = [
  ['tim', ['heart']],
  ['trai tim', ['heart']],
  ['yeu', ['heart', 'love', 'kiss']],
  ['thuong', ['heart', 'hug', 'pleading']],
  ['cuoi', ['grin', 'laugh', 'joy', 'smile', 'rofl']],
  ['haha', ['joy', 'laugh', 'rofl']],
  ['khoc', ['cry', 'sob', 'tear']],
  ['buon', ['sad', 'cry', 'pensive', 'disappointed']],
  ['gian', ['angry', 'rage', 'pouting']],
  ['so', ['fear', 'scream', 'anxious']],
  ['ngac nhien', ['astonished', 'open mouth', 'exploding', 'flushed']],
  ['them', ['drooling', 'savoring', 'yum']],
  ['ngon', ['drooling', 'savoring', 'delicious', 'food']],
  ['lua', ['fire', 'flame']],
  ['chay', ['fire', 'flame']],
  ['an', ['food', 'noodle', 'rice', 'meat', 'burger', 'pizza', 'cake', 'bowl']],
  ['do an', ['food', 'noodle', 'rice', 'meat', 'burger', 'pizza']],
  ['uong', ['drink', 'coffee', 'tea', 'cup', 'beer', 'beverage']],
  ['ca phe', ['coffee', 'hot beverage']],
  ['tra sua', ['bubble tea', 'tea']],
  ['bia', ['beer']],
  ['banh', ['cake', 'bread', 'cookie', 'donut', 'pie']],
  ['vo tay', ['clapping', 'applause']],
  ['chuc mung', ['party', 'confetti', 'tada', 'balloon']],
  ['like', ['thumbs up']],
  ['ok', ['ok hand']],
  ['ngu', ['sleep', 'zzz', 'yawn']],
  ['hoa', ['flower', 'rose', 'blossom', 'bouquet']],
  ['tien', ['money', 'dollar', 'coin']],
  ['cho', ['dog', 'puppy']],
  ['meo', ['cat', 'kitty']],
  ['sao', ['star', 'sparkle']],
  ['xinh', ['sparkle', 'heart', 'smiling', 'blossom']],
  ['nhac', ['music', 'note', 'headphone']],
  ['anh', ['camera', 'photo']],
  ['du lich', ['airplane', 'beach', 'car', 'luggage']],
  ['viet nam', ['vietnam']],
];

function stripVietnameseAccents(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

export function searchUnicodeEmojis(query: string, limit = 140): UnicodeEmojiEntry[] {
  const normalized = stripVietnameseAccents(query);
  if (!normalized) return [];

  const searchTerms = new Set<string>([normalized]);
  for (const [viKey, enTerms] of VI_SYNONYM_MAP) {
    if (normalized === viKey || viKey.includes(normalized) || normalized.includes(viKey)) {
      enTerms.forEach((t) => searchTerms.add(t));
    }
  }

  const terms = Array.from(searchTerms);
  const matches: UnicodeEmojiEntry[] = [];

  for (const entry of ALL_UNICODE_EMOJIS) {
    if (terms.some((term) => entry.searchText.includes(term))) {
      matches.push(entry);
      if (matches.length >= limit) break;
    }
  }

  return matches;
}
