import { BaseFilterParams } from './common.types';

export enum PrivacyLevel {
  Public = 0,
  Friends = 1,
  Private = 2,
  SpecificFriends = 3,
}

export enum ReactionType {
  Like = 1,
  Love = 2,
  Haha = 3,
  Wow = 4,
  Sad = 5,
  Angry = 6,
}

export interface UserSummary {
  Id: string;
  UserName?: string;
  FullName?: string;
  AvatarUrl?: string;
  Bio?: string;
  IsVerified: boolean;
  IsFollowing: boolean;
  IsFriend: boolean;
}

export interface PostMedia {
  Id: number;
  FileId: number;
  FileUrl: string;
  ThumbnailUrl?: string;
  MediaType?: string;
  DisplayOrder: number;
}

export interface PostDetailVModel {
  Id: number;
  Content?: string;
  LocationName?: string;
  Latitude?: number;
  Longitude?: number;
  Privacy: PrivacyLevel;
  RecipientUserIds?: string[];
  IsPinned: boolean;
  CreatedDate?: string;
  Author: UserSummary;
  Medias: PostMedia[];
  Hashtags: string[];
  IsExpense: boolean;
  Amount?: number;
  Currency?: string;
  FoodName?: string;
  ExpenseCategoryId?: number;
  ExpenseCategoryName?: string;
  ShowAmountToFriends: boolean;
  GroupId?: number;
  LikeCount: number;
  CommentCount: number;
  ShareCount: number;
  IsOwner: boolean;
  UserReaction?: ReactionType | null;
  UserReactionEmoji?: string | null;
  TopReactions?: ReactionType[];
  TopReactionEmojis?: string[];
}

export interface ReactionUserItem {
  Id: number;
  Type: ReactionType;
  Emoji?: string | null;
  CreatedDate?: string;
  User: UserSummary;
}

export interface ReactionActionResponse {
  IsSuccess: boolean;
  Message?: string | null;
  IsReacted: boolean;
  CurrentReaction?: ReactionType | null;
  CurrentReactionEmoji?: string | null;
  TotalReactions: number;
  TopReactions?: ReactionType[];
  TopReactionEmojis?: string[];
}

export interface PostCreateRequest {
  Content?: string;
  LocationName?: string;
  Latitude?: number;
  Longitude?: number;
  MediaFileIds: number[];
  Privacy?: PrivacyLevel;
  RecipientUserIds?: string[];
  IsExpense?: boolean;
  Amount?: number;
  Currency?: string;
  FoodName?: string;
  ExpenseCategoryId?: number;
  ShowAmountToFriends?: boolean;
  GroupId?: number;
}

export interface PostUpdateRequest {
  Content?: string;
  LocationName?: string;
  Latitude?: number;
  Longitude?: number;
  Privacy: PrivacyLevel;
  RecipientUserIds?: string[];
  IsPinned: boolean;
  IsExpense: boolean;
  Amount?: number;
  Currency: string;
  FoodName?: string;
  ExpenseCategoryId?: number;
  ShowAmountToFriends: boolean;
}

export interface PostFilterParams extends BaseFilterParams {
  AuthorId?: string;
  IsExpenseOnly?: boolean;
  GroupId?: number;
  ExpenseCategoryId?: number;
  MinAmount?: number;
  MaxAmount?: number;
  FromDate?: string;
  ToDate?: string;
}

