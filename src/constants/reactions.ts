import { ReactionType } from '../types/post.types';

export interface ReactionEmojiItem {
  type: ReactionType;
  emoji: string;
  label: string;
}

export const REACTION_EMOJIS: ReactionEmojiItem[] = [
  { type: ReactionType.Like, emoji: '❤️', label: 'Yêu thích' },
  { type: ReactionType.Haha, emoji: '😂', label: 'Haha' },
  { type: ReactionType.Love, emoji: '🤤', label: 'Thèm quá' },
  { type: ReactionType.Wow, emoji: '🔥', label: 'Tuyệt đỉnh' },
  { type: ReactionType.Sad, emoji: '😮', label: 'Bất ngờ' },
  { type: ReactionType.Angry, emoji: '😢', label: 'Buồn' },
];
