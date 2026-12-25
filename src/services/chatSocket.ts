import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  ILogger,
  LogLevel,
} from '@microsoft/signalr';
import { API_CONFIG } from '../constants/config';
import { refreshAccessToken } from '../api/client';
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
  CurrentReactionEmoji?: string | null;
  TotalReactions: number;
  TopReactions: ReactionType[];
  TopReactionEmojis?: string[];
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

// Match backend KeepAliveInterval (15s) & ClientTimeoutInterval (60s)
const SIGNALR_SERVER_TIMEOUT_MS = 60_000;
const SIGNALR_KEEP_ALIVE_MS = 15_000;

/**
 * Custom SignalR logger: prevents transient tunnel timeouts, background-tab disconnects,
 * or pre-refresh 401 negotiates from flooding Expo Metro with red console.error stack traces.
 */
const quietSignalRLogger: ILogger = {
  log(logLevel: LogLevel, message: string) {
    if (!__DEV__) return;
    if (logLevel >= LogLevel.Error) {
      // Expected transient states are handled by auto-refresh / automatic reconnect
      const isExpectedTransient =
        message.includes("negotiate '401'") ||
        message.includes('Server timeout elapsed') ||
        message.includes('Failed to complete negotiation');
      if (isExpectedTransient) {
        console.warn(`[ChatSocket] ${message}`);
      } else {
        console.warn(`[ChatSocket Error] ${message}`);
      }
    }
  },
};

function isJwtExpiredOrExpiringSoon(token: string, skewSeconds: number = 30): boolean {
  try {
    const parts = token.split('.');
    if (parts.length < 2 || typeof globalThis.atob !== 'function') return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(globalThis.atob(padded)) as { exp?: number };
    if (typeof payload.exp !== 'number') return false;
    return payload.exp * 1000 <= Date.now() + skewSeconds * 1000;
  } catch {
    return false;
  }
}

function isUnauthorizedSocketError(err: unknown): boolean {
  const msg = String((err as { message?: string })?.message ?? err ?? '');
  return (
    msg.includes("'401'") ||
    msg.includes('status code 401') ||
    msg.includes('401 Unauthorized') ||
    (err as { statusCode?: number })?.statusCode === 401
  );
}

function buildHubUrl(): string {
  return `${API_CONFIG.BASE_URL.replace(/\/$/, '')}/hubs/chat`;
}

function createConnection(): HubConnection {
  const hub = new HubConnectionBuilder()
    .withUrl(buildHubUrl(), {
      timeout: API_CONFIG.TIMEOUT_MS,
      accessTokenFactory: async () => {
        const currentToken = useAuthStore.getState().token;
        if (!currentToken) return '';
        if (isJwtExpiredOrExpiringSoon(currentToken)) {
          const refreshed = await refreshAccessToken();
          if (refreshed) return refreshed;
        }
        return useAuthStore.getState().token ?? '';
      },
    })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(quietSignalRLogger)
    .build();

  hub.serverTimeoutInMilliseconds = SIGNALR_SERVER_TIMEOUT_MS;
  hub.keepAliveIntervalInMilliseconds = SIGNALR_KEEP_ALIVE_MS;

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

  let token = useAuthStore.getState().token;
  if (!token) return;

  // Proactively refresh expired JWT before hitting /hubs/chat/negotiate to avoid 401s on cold reopen
  if (isJwtExpiredOrExpiringSoon(token)) {
    const refreshed = await refreshAccessToken();
    if (!refreshed) {
      // Auth interceptor / store handles session logout if refresh token is also expired
      return;
    }
    token = refreshed;
  }

  if (!useAuthStore.getState().isAuthenticated || !token) return;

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
    startPromise = (async () => {
      try {
        await activeConn.start();
      } catch (err) {
        // Defense-in-depth: if negotiate still returned 401 (e.g., permission version bumped), refresh once & retry
        if (isUnauthorizedSocketError(err) && useAuthStore.getState().isAuthenticated) {
          const refreshed = await refreshAccessToken();
          if (refreshed && connection === activeConn && activeConn.state === HubConnectionState.Disconnected) {
            try {
              await activeConn.start();
              return;
            } catch (retryErr) {
              console.warn(
                '[ChatSocket] Reconnect after token refresh failed:',
                (retryErr as { message?: string })?.message ?? retryErr
              );
              return;
            }
          }
        }
        console.warn(
          '[ChatSocket] Connection failed (REST fallback still active):',
          (err as { message?: string })?.message ?? err
        );
      }
    })().finally(() => {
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
