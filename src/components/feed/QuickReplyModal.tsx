import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  TextInput,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Keyboard,
  Dimensions,
  LayoutChangeEvent,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowUp } from 'lucide-react-native';
import { PostDetailVModel } from '../../types/post.types';
import { colors, radii, touchTarget } from '../../theme';
import { getFullMediaUrl } from '../../utils/formatters';
import { haptics } from '../../utils/haptics';

export interface QuickReplyModalProps {
  visible: boolean;
  post: PostDetailVModel | null;
  onClose: () => void;
  onSubmit: (post: PostDetailVModel, text: string) => Promise<boolean | void> | boolean | void;
}

export const QuickReplyModal: React.FC<QuickReplyModalProps> = ({
  visible,
  post,
  onClose,
  onSubmit,
}) => {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [rootHeight, setRootHeight] = useState(0);

  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const lastPostIdRef = useRef<number | null>(null);
  const hasKeyboardShownRef = useRef(false);
  const isSendingRef = useRef(false);
  isSendingRef.current = isSending;

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Focus input cleanly on open and reset keyboard tracking on close
  useEffect(() => {
    if (!visible) {
      hasKeyboardShownRef.current = false;
      setKeyboardHeight(0);
      return;
    }

    if (post && post.Id !== lastPostIdRef.current) {
      lastPostIdRef.current = post.Id;
      setText('');
    }

    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 90);
    return () => clearTimeout(timer);
  }, [visible, post?.Id]);

  // Track exact keyboard height across Android/iOS and auto-close modal when keyboard is dismissed (Locket behavior)
  useEffect(() => {
    if (!visible) return;

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      hasKeyboardShownRef.current = true;
      setKeyboardHeight(e.endCoordinates?.height || 0);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
      if (hasKeyboardShownRef.current && !isSendingRef.current) {
        hasKeyboardShownRef.current = false;
        onCloseRef.current();
      }
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible]);

  if (!post) return null;

  const authorDisplayName = post.Author?.FullName || post.Author?.UserName || 'bạn bè';
  const authorAvatar = post.Author?.AvatarUrl ? getFullMediaUrl(post.Author.AvatarUrl) : null;
  const trimmed = text.trim();
  const canSend = trimmed.length > 0 && !isSending;

  const handleRootLayout = (e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    if (h > 0) setRootHeight(h);
  };

  // Detect whether the Android Modal dialog itself resized for the keyboard or stayed full-screen
  // so the reply pill ALWAYS hugs the exact top edge of the keyboard without hiding behind it or floating too high
  const computeBottomOffset = (): number => {
    const baseBottom = Math.max(insets.bottom, 16);
    if (keyboardHeight <= 0) return baseBottom;

    if (Platform.OS === 'ios') {
      return keyboardHeight + 10;
    }

    const screenHeight = Dimensions.get('screen').height;
    const modalAlreadyResized = rootHeight > 0 && rootHeight < screenHeight - keyboardHeight + 48;
    return modalAlreadyResized ? 12 : keyboardHeight + 10;
  };

  const handleClose = () => {
    if (isSending) return;
    hasKeyboardShownRef.current = false;
    Keyboard.dismiss();
    onClose();
  };

  const handleSend = async () => {
    if (!canSend || !post) return;
    haptics.light();
    setIsSending(true);
    try {
      const result = await onSubmit(post, trimmed);
      if (result !== false) {
        setText('');
        hasKeyboardShownRef.current = false;
        Keyboard.dismiss();
        onClose();
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View style={styles.root} onLayout={handleRootLayout}>
        {/* Deep 80% dimmed backdrop like Locket — tap anywhere outside to dismiss */}
        <Pressable
          style={styles.backdrop}
          onPress={handleClose}
          accessibilityLabel="Đóng hộp gửi tin nhắn"
        />

        {/* Locket Centered Reply Header + Full-Width Input Pill hugging the keyboard */}
        <View
          style={[styles.dockContainer, { marginBottom: computeBottomOffset() }]}
          pointerEvents="box-none"
        >
          {/* Minimal Borderless Centered Header: [Avatar] Đang trả lời / Tên */}
          <View style={styles.replyHeader} pointerEvents="none">
            {authorAvatar ? (
              <Image
                source={{ uri: authorAvatar }}
                style={styles.headerAvatar}
                cachePolicy="memory-disk"
              />
            ) : (
              <View style={[styles.headerAvatar, styles.avatarFallback]}>
                <Text style={styles.avatarInitial}>
                  {authorDisplayName[0]?.toUpperCase() || 'S'}
                </Text>
              </View>
            )}

            <View style={styles.headerTextCol}>
              <Text style={styles.replyingLabel}>Đang trả lời</Text>
              <Text style={styles.replyingAuthor} numberOfLines={1}>
                {authorDisplayName}
              </Text>
            </View>
          </View>

          {/* Full-Width Rounded Locket Pill */}
          <View style={styles.inputPill}>
            <TextInput
              ref={inputRef}
              value={text}
              onChangeText={setText}
              placeholder={`Trả lời ${authorDisplayName}...`}
              placeholderTextColor="rgba(248, 250, 252, 0.52)"
              style={styles.input}
              returnKeyType="send"
              onSubmitEditing={handleSend}
              editable={!isSending}
              maxLength={500}
              blurOnSubmit={false}
            />

            <TouchableOpacity
              onPress={handleSend}
              disabled={!canSend}
              style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
              accessibilityRole="button"
              accessibilityLabel={`Gửi tin nhắn cho ${authorDisplayName}`}
              hitSlop={touchTarget.hitSlopSm}
            >
              {isSending ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <ArrowUp
                  color={canSend ? colors.onPrimary : 'rgba(248, 250, 252, 0.55)'}
                  size={20}
                  strokeWidth={2.6}
                />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.80)',
  },
  dockContainer: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 14,
  },
  replyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 14,
    paddingHorizontal: 12,
  },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  avatarFallback: {
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  avatarInitial: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '800',
  },
  headerTextCol: {
    flexShrink: 1,
  },
  replyingLabel: {
    color: 'rgba(248, 250, 252, 0.68)',
    fontSize: 12.5,
    lineHeight: 16,
    fontWeight: '500',
  },
  replyingAuthor: {
    color: colors.text,
    fontSize: 17.5,
    lineHeight: 22,
    fontWeight: '800',
  },
  inputPill: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    backgroundColor: 'rgba(38, 36, 44, 0.96)',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingLeft: 20,
    paddingRight: 9,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 18,
    elevation: 16,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    fontWeight: '500',
    paddingVertical: 12,
    paddingRight: 10,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
});
