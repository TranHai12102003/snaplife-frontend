import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Alert,
  Modal,
  Pressable,
  ListRenderItem,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import {
  ChevronLeft,
  ArrowUp,
  Image as ImageIcon,
  CheckCheck,
  X,
  Lock,
} from 'lucide-react-native';
import { colors, commonStyles, radii, spacing, touchTarget } from '../../theme';
import { chatApi } from '../../api/chatApi';
import { mediaApi } from '../../api/mediaApi';
import { ChatMessageVModel } from '../../types/chat.types';
import { UserSummaryVModel } from '../../types/user.types';
import { useChatStore } from '../../stores/useChatStore';
import { SnapReplyBubble } from '../../components/chat/SnapReplyBubble';
import {
  SnapGalleryModal,
  PickedGalleryPhoto,
} from '../../components/common/SnapGalleryModal';
import { ZoomableImage } from '../../components/common/ZoomableImage';
import {
  sendTypingIndicator,
  subscribeChatRealtimeEvents,
} from '../../services/chatSocket';
import { getFullMediaUrl, parseServerDate } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';
import { MainStackParamList } from '../../navigation/MainNavigator';

type ChatDetailScreenProps = NativeStackScreenProps<MainStackParamList, 'ChatDetail'>;

const TIME_GAP_MS = 15 * 60 * 1000;

/**
 * Detects pure 1-3 emoji messages (like "💤", "😂😂") so they render big & borderless like Locket.
 */
function isPureShortEmoji(text?: string | null): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 14) return false;
  if (/[a-zA-Z0-9\u00C0-\u1EF9]/.test(trimmed)) return false;
  const stripped = trimmed.replace(/\s+/g, '');
  const segments = Array.from(stripped);
  return segments.length >= 1 && segments.length <= 6;
}

function formatChatTimeDivider(dateStr?: string | null): string {
  const date = parseServerDate(dateStr);
  if (!date) return '';
  const now = new Date();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');

  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) return `${hh}:${mm} Hôm nay`;

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) return `${hh}:${mm} Hôm qua`;

  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} ${dd}/${mo}`;
}

export const ChatDetailScreen: React.FC<ChatDetailScreenProps> = ({ navigation, route }) => {
  const { conversationId, initialOtherUser } = route.params;
  const insets = useSafeAreaInsets();
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  const setActiveConversationId = useChatStore((s) => s.setActiveConversationId);
  const markConversationReadLocally = useChatStore((s) => s.markConversationReadLocally);
  const fetchConversations = useChatStore((s) => s.fetchConversations);

  const [messages, setMessages] = useState<ChatMessageVModel[]>([]);
  const [otherUser, setOtherUser] = useState<UserSummaryVModel | null>(
    initialOtherUser ?? null
  );
  const [otherLastReadId, setOtherLastReadId] = useState<number | null>(null);
  const [canSendMessage, setCanSendMessage] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);

  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [showGalleryModal, setShowGalleryModal] = useState(false);
  const [fullscreenImageUrl, setFullscreenImageUrl] = useState<string | null>(null);
  const [isOtherTyping, setIsOtherTyping] = useState(false);

  const listRef = useRef<FlatList<ChatMessageVModel>>(null);
  const shouldSnapBottomOnWebRef = useRef(false);
  const webSnapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const otherTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSelfTypingRef = useRef(false);

  const isInverted = Platform.OS !== 'web' && messages.length > 0;
  const listData = useMemo(
    () => (isInverted ? [...messages].reverse() : messages),
    [isInverted, messages]
  );

  const markRead = useCallback(async () => {
    try {
      markConversationReadLocally(conversationId);
      await chatApi.markAsRead(conversationId);
    } catch {
      // Silent failure for read receipt
    }
  }, [conversationId, markConversationReadLocally]);

  const loadMessages = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await chatApi.getMessages(conversationId, undefined, 30);
      if (res.IsSuccess && res.Data) {
        setMessages(res.Data.Records || []);
        if (res.Data.OtherUser) setOtherUser(res.Data.OtherUser);
        setOtherLastReadId(res.Data.OtherLastReadMessageId ?? null);
        setCanSendMessage(res.Data.CanSendMessage);
        setHasMore(res.Data.HasMore);
        if (Platform.OS === 'web') {
          shouldSnapBottomOnWebRef.current = true;
          if (webSnapTimerRef.current) clearTimeout(webSnapTimerRef.current);
          webSnapTimerRef.current = setTimeout(() => {
            shouldSnapBottomOnWebRef.current = false;
          }, 900);
        }
        markRead();
      }
    } catch (error) {
      console.warn('Failed to load messages:', error);
    } finally {
      setIsLoading(false);
    }
  }, [conversationId, markRead]);

  useEffect(() => {
    shouldSnapBottomOnWebRef.current = Platform.OS === 'web';
    setActiveConversationId(conversationId);
    loadMessages();
    return () => {
      if (webSnapTimerRef.current) clearTimeout(webSnapTimerRef.current);
      setActiveConversationId(null);
      fetchConversations();
    };
  }, [conversationId, loadMessages, setActiveConversationId, fetchConversations]);

  const handleLoadOlder = async () => {
    if (!hasMore || isLoadingOlder || messages.length === 0) return;
    shouldSnapBottomOnWebRef.current = false;
    setIsLoadingOlder(true);
    try {
      const oldestId = messages[0].Id;
      const res = await chatApi.getMessages(conversationId, oldestId, 30);
      if (res.IsSuccess && res.Data) {
        const older = res.Data.Records || [];
        setMessages((prev) => {
          const existing = new Set(prev.map((m) => m.Id));
          const uniqueOlder = older.filter((m) => !existing.has(m.Id));
          return [...uniqueOlder, ...prev];
        });
        setHasMore(res.Data.HasMore);
      }
    } catch (error) {
      console.warn('Failed to load older messages:', error);
    } finally {
      setIsLoadingOlder(false);
    }
  };

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      if (Platform.OS !== 'web') {
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
      } else {
        listRef.current?.scrollToEnd({ animated: true });
      }
    }, 60);
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => {
      setIsKeyboardVisible(true);
      scrollToBottom();
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setIsKeyboardVisible(false);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollToBottom]);

  // Subscribe to real-time SignalR events for this conversation
  useEffect(() => {
    const unsubscribe = subscribeChatRealtimeEvents({
      onReceiveMessage: (payload) => {
        if (payload.ConversationId !== conversationId) return;
        const incoming = payload.Message;
        setMessages((prev) => {
          if (prev.some((m) => m.Id === incoming.Id)) return prev;
          return [...prev, incoming];
        });
        scrollToBottom();

        if (!incoming.IsMine) {
          setIsOtherTyping(false);
          markRead();
        }
      },
      onMessagesRead: (payload) => {
        if (payload.ConversationId !== conversationId) return;
        setOtherLastReadId((prev) => Math.max(prev ?? 0, payload.LastReadMessageId));
      },
      onMessageRecalled: (payload) => {
        if (payload.ConversationId !== conversationId) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.Id === payload.MessageId
              ? { ...m, IsRecalled: true, Content: null, MediaUrl: null, RepliedPost: null }
              : m
          )
        );
      },
      onUserTyping: (payload) => {
        if (payload.ConversationId !== conversationId) return;
        if (otherTypingTimeoutRef.current) clearTimeout(otherTypingTimeoutRef.current);
        setIsOtherTyping(payload.IsTyping);
        if (payload.IsTyping) {
          otherTypingTimeoutRef.current = setTimeout(() => setIsOtherTyping(false), 3500);
        }
      },
    });

    return () => {
      unsubscribe();
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (otherTypingTimeoutRef.current) clearTimeout(otherTypingTimeoutRef.current);
      if (isSelfTypingRef.current) {
        isSelfTypingRef.current = false;
        sendTypingIndicator(conversationId, false);
      }
    };
  }, [conversationId, markRead, scrollToBottom]);

  const handleInputChange = (text: string) => {
    setInputText(text);
    if (!canSendMessage) return;

    const hasText = text.trim().length > 0;
    if (hasText && !isSelfTypingRef.current) {
      isSelfTypingRef.current = true;
      sendTypingIndicator(conversationId, true);
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    if (!hasText && isSelfTypingRef.current) {
      isSelfTypingRef.current = false;
      sendTypingIndicator(conversationId, false);
      return;
    }

    if (hasText) {
      typingTimeoutRef.current = setTimeout(() => {
        if (isSelfTypingRef.current) {
          isSelfTypingRef.current = false;
          sendTypingIndicator(conversationId, false);
        }
      }, 2400);
    }
  };

  const handleSendText = async () => {
    const trimmed = inputText.trim();
    if (!trimmed || isSending || !canSendMessage) return;

    setIsSending(true);
    setInputText('');
    if (isSelfTypingRef.current) {
      isSelfTypingRef.current = false;
      sendTypingIndicator(conversationId, false);
    }
    haptics.light();

    try {
      const res = await chatApi.sendMessage(conversationId, { Content: trimmed });
      if (res.IsSuccess && res.Data) {
        const sentMsg = res.Data;
        setMessages((prev) =>
          prev.some((m) => m.Id === sentMsg.Id) ? prev : [...prev, sentMsg]
        );
        scrollToBottom();
      } else {
        setInputText(trimmed);
        Alert.alert('Không thể gửi', res.Message || 'Vui lòng thử lại.');
      }
    } catch (error) {
      console.warn('Send message failed:', error);
      setInputText(trimmed);
      Alert.alert('Lỗi kết nối', 'Không thể gửi tin nhắn lúc này.');
    } finally {
      setIsSending(false);
    }
  };

  const handlePickAndSendImage = () => {
    if (isUploadingImage || !canSendMessage) return;
    haptics.light();
    setShowGalleryModal(true);
  };

  const handleGalleryPhotoSelected = async (photo: PickedGalleryPhoto) => {
    if (isUploadingImage || !canSendMessage) return;

    setIsUploadingImage(true);
    try {
      const uploaded = await mediaApi.uploadFile(
        photo.uri,
        photo.fileName || 'chat.jpg',
        photo.mimeType || 'image/jpeg',
        'chat'
      );

      const res = await chatApi.sendMessage(conversationId, {
        FileId: uploaded.FileId,
        Content: inputText.trim() || undefined,
      });

      if (res.IsSuccess && res.Data) {
        const sentImg = res.Data;
        haptics.success();
        setInputText('');
        setMessages((prev) =>
          prev.some((m) => m.Id === sentImg.Id) ? prev : [...prev, sentImg]
        );
        scrollToBottom();
      }
    } catch (error) {
      console.warn('Send chat image failed:', error);
      Alert.alert('Lỗi gửi ảnh', 'Không thể tải ảnh lên lúc này.');
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleRecallMessage = (message: ChatMessageVModel) => {
    if (!message.IsMine || message.IsRecalled) return;

    const executeRecall = async () => {
      try {
        const res = await chatApi.recallMessage(message.Id);
        if (res.IsSuccess) {
          haptics.medium();
          setMessages((prev) =>
            prev.map((m) =>
              m.Id === message.Id
                ? { ...m, IsRecalled: true, Content: null, MediaUrl: null, RepliedPost: null }
                : m
            )
          );
        }
      } catch (error) {
        console.warn('Recall message failed:', error);
      }
    };

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Thu hồi tin nhắn này với mọi người?')) {
        executeRecall();
      }
      return;
    }

    Alert.alert('Thu hồi tin nhắn', 'Tin nhắn này sẽ bị ẩn đối với cả hai bên.', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Thu hồi', style: 'destructive', onPress: executeRecall },
    ]);
  };

  const lastMyMessageId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].IsMine) return messages[i].Id;
    }
    return null;
  }, [messages]);

  const otherDisplayName = otherUser?.FullName || otherUser?.UserName || 'Bạn bè';
  const otherAvatarUrl = otherUser?.AvatarUrl ? getFullMediaUrl(otherUser.AvatarUrl) : null;

  const renderMessageItem: ListRenderItem<ChatMessageVModel> = ({ item, index }) => {
    const older = isInverted ? listData[index + 1] : listData[index - 1];
    const olderDate = parseServerDate(older?.CreatedDate);
    const currDate = parseServerDate(item.CreatedDate);
    const showTimeDivider =
      !older ||
      (olderDate && currDate && currDate.getTime() - olderDate.getTime() > TIME_GAP_MS);

    const mediaUrl = item.MediaUrl ? getFullMediaUrl(item.MediaUrl) : null;
    const senderAvatar = item.SenderAvatarUrl
      ? getFullMediaUrl(item.SenderAvatarUrl)
      : otherAvatarUrl;
    const pureEmoji = !item.IsRecalled && !mediaUrl && isPureShortEmoji(item.Content);
    const showSeen =
      item.IsMine &&
      item.Id === lastMyMessageId &&
      otherLastReadId !== null &&
      otherLastReadId >= item.Id;

    return (
      <View style={styles.msgGroup}>
        {showTimeDivider ? (
          <Text style={styles.timeDivider}>{formatChatTimeDivider(item.CreatedDate)}</Text>
        ) : null}

        <View style={[styles.msgRow, item.IsMine ? styles.msgRowMine : styles.msgRowOther]}>
          {/* Left Avatar for received messages */}
          {!item.IsMine ? (
            senderAvatar ? (
              <Image
                source={{ uri: senderAvatar }}
                style={styles.msgAvatar}
                cachePolicy="memory-disk"
              />
            ) : (
              <View style={[styles.msgAvatar, styles.avatarFallback]}>
                <Text style={styles.avatarFallbackText}>
                  {(otherDisplayName[0] || 'U').toUpperCase()}
                </Text>
              </View>
            )
          ) : null}

          <Pressable
            onLongPress={() => handleRecallMessage(item)}
            delayLongPress={320}
            style={[
              styles.msgColumn,
              item.IsMine ? styles.msgColumnMine : styles.msgColumnOther,
            ]}
          >
            {item.IsRecalled ? (
              <View style={styles.recalledBubble}>
                <Text style={styles.recalledText}>Tin nhắn đã được thu hồi</Text>
              </View>
            ) : (
              <>
                {/* Locket-style Replied Snap Card */}
                {item.RepliedPost ? (
                  <View style={styles.snapWrapper}>
                    <SnapReplyBubble
                      repliedPost={item.RepliedPost}
                      onPressPost={(postId) => navigation.navigate('PostDetail', { postId })}
                    />
                  </View>
                ) : null}

                {/* Attached Chat Photo */}
                {mediaUrl ? (
                  <TouchableOpacity
                    activeOpacity={0.9}
                    onPress={() => setFullscreenImageUrl(mediaUrl)}
                    style={styles.chatImageBox}
                  >
                    <Image
                      source={{ uri: mediaUrl }}
                      style={styles.chatImage}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                    />
                  </TouchableOpacity>
                ) : null}

                {/* Text or Big Emoji */}
                {item.Content ? (
                  pureEmoji ? (
                    <Text style={styles.bigEmojiText}>{item.Content.trim()}</Text>
                  ) : (
                    <View
                      style={[
                        styles.textBubble,
                        item.IsMine ? styles.textBubbleMine : styles.textBubbleOther,
                      ]}
                    >
                      <Text
                        style={[
                          styles.textBubbleContent,
                          item.IsMine ? styles.textMine : styles.textOther,
                        ]}
                      >
                        {item.Content}
                      </Text>
                    </View>
                  )
                ) : null}
              </>
            )}

            {showSeen ? (
              <View style={styles.seenRow}>
                <CheckCheck color={colors.primary} size={13} />
                <Text style={styles.seenText}>Đã xem</Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={commonStyles.screenContainer} edges={['top']}>
      {/* Top Bar */}
      <View style={styles.headerOuter}>
        <View style={styles.headerInner}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Quay lại danh sách tin nhắn"
            hitSlop={touchTarget.hitSlopSm}
          >
            <ChevronLeft color={colors.text} size={24} />
          </TouchableOpacity>

          <View style={styles.headerUser}>
            {otherAvatarUrl ? (
              <Image
                source={{ uri: otherAvatarUrl }}
                style={styles.headerAvatar}
                cachePolicy="memory-disk"
              />
            ) : (
              <View style={[styles.headerAvatar, styles.avatarFallback]}>
                <Text style={styles.avatarFallbackText}>
                  {(otherDisplayName[0] || 'U').toUpperCase()}
                </Text>
              </View>
            )}
            <View style={styles.headerTextCol}>
              <Text style={styles.headerName} numberOfLines={1}>
                {otherDisplayName}
              </Text>
              {isOtherTyping ? (
                <Text style={styles.typingSub} numberOfLines={1}>
                  đang nhập...
                </Text>
              ) : otherUser?.UserName ? (
                <Text style={styles.headerSub} numberOfLines={1}>
                  @{otherUser.UserName}
                </Text>
              ) : null}
            </View>
          </View>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.chatContainer}
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 4 : 0}
      >
        {isLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={colors.primary} size="large" />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={listData}
            inverted={isInverted}
            keyExtractor={(item) => item.Id.toString()}
            renderItem={renderMessageItem}
            contentContainerStyle={styles.listContent}
            onLayout={() => {
              if (!isInverted && shouldSnapBottomOnWebRef.current && messages.length > 0) {
                listRef.current?.scrollToEnd({ animated: false });
              }
            }}
            onContentSizeChange={() => {
              if (!isInverted && shouldSnapBottomOnWebRef.current && messages.length > 0) {
                listRef.current?.scrollToEnd({ animated: false });
              }
            }}
            onScrollBeginDrag={() => {
              shouldSnapBottomOnWebRef.current = false;
            }}
            onEndReached={isInverted ? handleLoadOlder : undefined}
            onEndReachedThreshold={0.2}
            ListHeaderComponent={
              !isInverted && hasMore ? (
                <TouchableOpacity
                  style={styles.loadOlderBtn}
                  onPress={handleLoadOlder}
                  disabled={isLoadingOlder}
                >
                  {isLoadingOlder ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Text style={styles.loadOlderText}>Tải tin nhắn cũ hơn</Text>
                  )}
                </TouchableOpacity>
              ) : undefined
            }
            ListFooterComponent={
              isInverted && hasMore ? (
                <TouchableOpacity
                  style={styles.loadOlderBtn}
                  onPress={handleLoadOlder}
                  disabled={isLoadingOlder}
                >
                  {isLoadingOlder ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Text style={styles.loadOlderText}>Tải tin nhắn cũ hơn</Text>
                  )}
                </TouchableOpacity>
              ) : undefined
            }
            ListEmptyComponent={
              <View style={styles.emptyChatBox}>
                <Text style={styles.emptyChatTitle}>Bắt đầu cuộc trò chuyện</Text>
                <Text style={styles.emptyChatSub}>
                  Gửi tin nhắn cho {otherDisplayName} hoặc trả lời trực tiếp từ một bức ảnh Snap.
                </Text>
              </View>
            }
          />
        )}

        {/* Input Dock */}
        <View
          style={[
            styles.inputDockOuter,
            { paddingBottom: isKeyboardVisible ? 8 : Math.max(insets.bottom, 10) },
          ]}
        >
          {canSendMessage ? (
            <View style={styles.inputDock}>
              <TouchableOpacity
                style={styles.attachBtn}
                onPress={handlePickAndSendImage}
                disabled={isUploadingImage}
                accessibilityRole="button"
                accessibilityLabel="Gửi hình ảnh"
              >
                {isUploadingImage ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <ImageIcon color={colors.textSecondary} size={20} />
                )}
              </TouchableOpacity>

              <View style={styles.inputPill}>
                <TextInput
                  value={inputText}
                  onChangeText={handleInputChange}
                  placeholder="Gửi tin nhắn..."
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                  multiline
                  maxLength={2000}
                  onSubmitEditing={Platform.OS === 'web' ? handleSendText : undefined}
                />
                <TouchableOpacity
                  style={[
                    styles.sendBtn,
                    (!inputText.trim() || isSending) && styles.sendBtnDisabled,
                  ]}
                  onPress={handleSendText}
                  disabled={!inputText.trim() || isSending}
                  accessibilityRole="button"
                  accessibilityLabel="Gửi tin nhắn"
                >
                  {isSending ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <ArrowUp
                      color={inputText.trim() ? colors.onPrimary : colors.textMuted}
                      size={18}
                      strokeWidth={2.6}
                    />
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.readOnlyBanner}>
              <Lock color={colors.textMuted} size={15} />
              <Text style={styles.readOnlyText}>
                Chỉ bạn bè mới có thể gửi tin nhắn mới trong cuộc trò chuyện này.
              </Text>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>

      {/* Fullscreen Chat Image Viewer (Zoomable) */}
      <Modal
        visible={Boolean(fullscreenImageUrl)}
        transparent
        animationType="fade"
        onRequestClose={() => setFullscreenImageUrl(null)}
      >
        <View style={styles.viewerBackdrop}>
          <TouchableOpacity
            style={styles.viewerCloseBtn}
            onPress={() => setFullscreenImageUrl(null)}
            accessibilityRole="button"
            accessibilityLabel="Đóng xem ảnh toàn màn hình"
          >
            <X color={colors.text} size={24} />
          </TouchableOpacity>
          {fullscreenImageUrl ? (
            <ZoomableImage
              uri={fullscreenImageUrl}
              onSwipeDismiss={() => setFullscreenImageUrl(null)}
            />
          ) : null}
        </View>
      </Modal>

      <SnapGalleryModal
        visible={showGalleryModal}
        cropSquare={false}
        title="Gửi ảnh"
        onClose={() => setShowGalleryModal(false)}
        onSelectPhoto={handleGalleryPhotoSelected}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  headerOuter: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
  },
  headerInner: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    height: 58,
    paddingHorizontal: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerUser: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  headerTextCol: {
    flex: 1,
  },
  headerName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  headerSub: {
    color: colors.textMuted,
    fontSize: 12,
  },
  typingSub: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  chatContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.base,
    paddingBottom: spacing.lg,
    flexGrow: 1,
  },
  loadOlderBtn: {
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  loadOlderText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  emptyChatBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
    paddingHorizontal: spacing.xl,
    gap: 8,
  },
  emptyChatTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  emptyChatSub: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  msgGroup: {
    marginBottom: 12,
  },
  timeDivider: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginVertical: 10,
  },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  msgRowMine: {
    justifyContent: 'flex-end',
  },
  msgRowOther: {
    justifyContent: 'flex-start',
  },
  msgAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginBottom: 2,
  },
  avatarFallback: {
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.photoPillBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  msgColumn: {
    maxWidth: '82%',
    gap: 6,
  },
  msgColumnMine: {
    alignItems: 'flex-end',
  },
  msgColumnOther: {
    alignItems: 'flex-start',
  },
  snapWrapper: {
    marginBottom: 2,
  },
  chatImageBox: {
    width: 220,
    height: 220,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chatImage: {
    width: '100%',
    height: '100%',
  },
  textBubble: {
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 20,
  },
  textBubbleMine: {
    backgroundColor: colors.text,
    borderBottomRightRadius: 6,
  },
  textBubbleOther: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 6,
  },
  textBubbleContent: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
  },
  textMine: {
    color: colors.onPrimary,
    fontWeight: '600',
  },
  textOther: {
    color: colors.text,
  },
  bigEmojiText: {
    fontSize: 38,
    lineHeight: 46,
    paddingHorizontal: 4,
  },
  recalledBubble: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  recalledText: {
    color: colors.textMuted,
    fontSize: 13,
    fontStyle: 'italic',
  },
  seenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  seenText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  inputDockOuter: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  inputDock: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  attachBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 5,
    minHeight: 44,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    maxHeight: 110,
    paddingVertical: 6,
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  sendBtnDisabled: {
    backgroundColor: colors.surfaceLight,
  },
  readOnlyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  readOnlyText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  viewerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerCloseBtn: {
    position: 'absolute',
    top: 48,
    right: 20,
    zIndex: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
