import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';
import { API_CONFIG } from '../constants/config';
import { useAuthStore } from '../stores/useAuthStore';
import { useChatStore } from '../stores/useChatStore';
import { ChatMessageVModel } from '../types/chat.types';
import { ReactionType } from '../types/post.types';

export interface ReceiveMessageEvent {
  ConversationId: number;
  Message: ChatMessageVModel;
}

export interface MessagesReadEvent {
  ConversationId: number;
  ReaderUserId: string;
  LastReadMessageId: number;
  ReadAt: string;
}

export interface MessageRecalledEvent {
  ConversationId: number;
  MessageId: number;
}

export interface UserTypingEvent {
  ConversationId: number;
  UserId: string;
  IsTyping: boolean;
}

export interface PostReactionUpdatedEvent {
  PostId: number;
  PostAuthorId: string;
  ActorId: string;
  IsReacted: boolean;
  CurrentReaction?: ReactionType | null;
  TotalReactions: number;
  TopReactions: ReactionType[];
  UpdatedAtUtc: string;
}

export interface ChatRealtimeListeners {
  onReceiveMessage?: (payload: ReceiveMessageEvent) => void;
  onMessagesRead?: (payload: MessagesReadEvent) => void;
  onMessageRecalled?: (payload: MessageRecalledEvent) => void;
  onUserTyping?: (payload: UserTypingEvent) => void;
  onPostReactionUpdated?: (payload: PostReactionUpdatedEvent) => void;
}

const listeners = new Set<ChatRealtimeListeners>();
let connection: HubConnection | null = null;
let startPromise: Promise<void> | null = null;
let stopPromise: Promise<void> | null = null;

function buildHubUrl(): string {
  return `${API_CONFIG.BASE_URL.replace(/\/$/, '')}/hubs/chat`;
}

function createConnection(): HubConnection {
  const hub = new HubConnectionBuilder()
    .withUrl(buildHubUrl(), {
      accessTokenFactory: () => useAuthStore.getState().token ?? '',
    })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(LogLevel.Warning)
    .build();

  hub.on('ReceiveMessage', (payload: ReceiveMessageEvent) => {
    if (!payload?.Message) return;
    useChatStore.getState().handleIncomingMessage(payload.ConversationId, payload.Message);
    listeners.forEach((l) => l.onReceiveMessage?.(payload));
  });

  hub.on('MessagesRead', (payload: MessagesReadEvent) => {
    if (!payload) return;
    useChatStore
      .getState()
      .updateOtherReadState(payload.ConversationId, payload.LastReadMessageId);
    listeners.forEach((l) => l.onMessagesRead?.(payload));
  });

  hub.on('MessageRecalled', (payload: MessageRecalledEvent) => {
    if (!payload) return;
    useChatStore
      .getState()
      .handleMessageRecalled(payload.ConversationId, payload.MessageId);
    listeners.forEach((l) => l.onMessageRecalled?.(payload));
  });

  hub.on('UserTyping', (payload: UserTypingEvent) => {
    if (!payload) return;
    listeners.forEach((l) => l.onUserTyping?.(payload));
  });

  hub.on('PostReactionUpdated', (payload: PostReactionUpdatedEvent) => {
    if (!payload) return;
    listeners.forEach((l) => l.onPostReactionUpdated?.(payload));
  });

  hub.onreconnected(() => {
    useChatStore.getState().fetchConversations();
  });

  return hub;
}

export async function startChatSocket(): Promise<void> {
  if (stopPromise) {
    await stopPromise;
  }

  const token = useAuthStore.getState().token;
  if (!token) return;

  if (!connection) {
    connection = createConnection();
  }

  if (
    connection.state === HubConnectionState.Connected ||
    connection.state === HubConnectionState.Connecting ||
    connection.state === HubConnectionState.Reconnecting
  ) {
    return;
  }

  if (!startPromise) {
    const activeConn = connection;
    startPromise = activeConn
      .start()
      .catch((err) => {
        console.warn('[ChatSocket] Connection failed (REST fallback still active):', err?.message ?? err);
      })
      .finally(() => {
        startPromise = null;
      });
  }

  await startPromise;
}

export async function stopChatSocket(): Promise<void> {
  const current = connection;
  connection = null;
  startPromise = null;
  if (current && current.state !== HubConnectionState.Disconnected) {
    stopPromise = current
      .stop()
      .catch(() => {
        // Ignore cleanup errors on logout
      })
      .finally(() => {
        stopPromise = null;
      });
    await stopPromise;
  }
}

export async function sendTypingIndicator(
  conversationId: number,
  isTyping: boolean
): Promise<void> {
  if (!connection || connection.state !== HubConnectionState.Connected) return;
  try {
    await connection.invoke('SendTyping', conversationId, isTyping);
  } catch {
    // Non-critical UX signal
  }
}

export function subscribeChatRealtimeEvents(
  subscriber: ChatRealtimeListeners
): () => void {
  listeners.add(subscriber);
  return () => {
    listeners.delete(subscriber);
  };
}
