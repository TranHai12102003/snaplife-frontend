import { UserSummaryVModel } from './user.types';

export enum ConversationType {
  Direct = 1,
  Group = 2,
}

export enum MessageType {
  Text = 1,
  Image = 2,
  SnapReply = 3,
  System = 4,
}

export interface ReplyPostRequest {
  PostId: number;
  Content: string;
}

export interface SendMessageRequest {
  Content?: string;
  FileId?: number;
  RepliedPostId?: number;
}

export interface RepliedPostSnapshotVModel {
  PostId: number;
  IsUnavailable: boolean;
  ThumbnailUrl?: string | null;
  Caption?: string | null;
  AuthorId?: string | null;
  AuthorName?: string | null;
  AuthorUserName?: string | null;
  AuthorAvatarUrl?: string | null;
  PostCreatedDate?: string | null;
  IsExpense: boolean;
  FoodName?: string | null;
  Amount?: number | null;
  Currency?: string | null;
}

export interface ChatMessageVModel {
  Id: number;
  ConversationId: number;
  SenderId: string;
  SenderName?: string | null;
  SenderAvatarUrl?: string | null;
  IsMine: boolean;
  MessageType: MessageType;
  Content?: string | null;
  FileId?: number | null;
  MediaUrl?: string | null;
  IsRecalled: boolean;
  CreatedDate: string;
  RepliedPost?: RepliedPostSnapshotVModel | null;
}

export interface ConversationSummaryVModel {
  Id: number;
  Type: ConversationType;
  GroupId?: number | null;
  OtherUser?: UserSummaryVModel | null;
  LastMessageId?: number | null;
  LastMessagePreview?: string | null;
  LastMessageAt?: string | null;
  LastSenderId?: string | null;
  IsLastMessageMine: boolean;
  UnreadCount: number;
  OtherLastReadMessageId?: number | null;
}

export interface ConversationListResponseVModel {
  TotalRecords: number;
  TotalUnreadCount: number;
  Records: ConversationSummaryVModel[];
}

export interface MessageListResponseVModel {
  ConversationId: number;
  OtherUser?: UserSummaryVModel | null;
  OtherLastReadMessageId?: number | null;
  CanSendMessage: boolean;
  HasMore: boolean;
  Records: ChatMessageVModel[];
}

export interface ReplyPostResponseVModel {
  ConversationId: number;
  Message: ChatMessageVModel;
}
