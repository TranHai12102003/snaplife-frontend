import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Trash2,
} from 'lucide-react-native';
import { colors, radii, spacing } from '../../theme';
import { haptics } from '../../utils/haptics';
import {
  registerSnapAlertListener,
  SnapAlertButton,
  SnapAlertOptions,
  SnapAlertTone,
} from '../../utils/snapAlert';

const TONE_META: Record<
  SnapAlertTone,
  {
    color: string;
    bg: string;
    border: string;
    Icon: React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>;
  }
> = {
  info: {
    color: colors.primary,
    bg: colors.primaryTint,
    border: colors.photoPillBorder,
    Icon: Info,
  },
  success: {
    color: colors.receive,
    bg: colors.receiveBg,
    border: 'rgba(34, 197, 94, 0.34)',
    Icon: CheckCircle2,
  },
  warning: {
    color: colors.primary,
    bg: colors.primaryTint,
    border: colors.photoPillBorder,
    Icon: AlertTriangle,
  },
  error: {
    color: colors.error,
    bg: colors.oweBg,
    border: 'rgba(239, 68, 68, 0.34)',
    Icon: AlertCircle,
  },
  destructive: {
    color: colors.error,
    bg: colors.oweBg,
    border: 'rgba(239, 68, 68, 0.36)',
    Icon: Trash2,
  },
};

export const SnapAlertHost: React.FC = () => {
  const [alertOptions, setAlertOptions] = useState<SnapAlertOptions | null>(null);
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const cardScale = useRef(new Animated.Value(0.92)).current;

  useEffect(() => {
    return registerSnapAlertListener((next) => {
      if (!next) {
        setAlertOptions(null);
        return;
      }

      if (next.tone === 'error' || next.tone === 'destructive') {
        haptics.medium();
      } else if (next.tone === 'success') {
        haptics.success();
      } else {
        haptics.light();
      }

      setAlertOptions(next);
    });
  }, []);

  useEffect(() => {
    if (!alertOptions) return;

    backdropOpacity.setValue(0);
    cardScale.setValue(0.92);

    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }),
      Animated.spring(cardScale, {
        toValue: 1,
        friction: 7,
        tension: 120,
        useNativeDriver: true,
      }),
    ]).start();
  }, [alertOptions, backdropOpacity, cardScale]);

  const closeAndRun = (callback?: () => void) => {
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 120,
        useNativeDriver: true,
      }),
      Animated.timing(cardScale, {
        toValue: 0.94,
        duration: 120,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setAlertOptions(null);
      if (callback) {
        // Defer slightly so modal unmounts cleanly before navigation or follow-up modals
        setTimeout(callback, 10);
      }
    });
  };

  if (!alertOptions) {
    return null;
  }

  const tone: SnapAlertTone = alertOptions.tone || 'info';
  const meta = TONE_META[tone];
  const ToneIcon = meta.Icon;
  const dismissible = alertOptions.dismissible ?? true;

  const buttons: SnapAlertButton[] =
    alertOptions.buttons && alertOptions.buttons.length > 0
      ? alertOptions.buttons
      : [{ text: 'Đã hiểu', variant: 'primary' }];

  const handleBackdropDismiss = () => {
    if (!dismissible) return;
    haptics.light();
    const cancelBtn = buttons.find((b) => b.variant === 'secondary');
    closeAndRun(cancelBtn?.onPress);
  };

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={handleBackdropDismiss}
    >
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable style={styles.backdropPress} onPress={handleBackdropDismiss} />
        </Animated.View>

        <Animated.View
          style={[
            styles.card,
            {
              opacity: backdropOpacity,
              transform: [{ scale: cardScale }],
            },
          ]}
        >
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: meta.bg, borderColor: meta.border },
            ]}
          >
            <ToneIcon color={meta.color} size={26} strokeWidth={2.2} />
          </View>

          <Text style={styles.title}>{alertOptions.title}</Text>

          {alertOptions.message ? (
            <Text style={styles.message}>{alertOptions.message}</Text>
          ) : null}

          <View
            style={[
              styles.buttonRow,
              buttons.length === 1 && styles.buttonRowSingle,
            ]}
          >
            {buttons.map((btn, idx) => {
              const variant =
                btn.variant ||
                (buttons.length > 1 && idx === 0 ? 'secondary' : 'primary');

              return (
                <TouchableOpacity
                  key={`${btn.text}-${idx}`}
                  activeOpacity={0.82}
                  style={[
                    styles.button,
                    buttons.length > 1 && styles.buttonSplit,
                    variant === 'primary' && styles.buttonPrimary,
                    variant === 'secondary' && styles.buttonSecondary,
                    variant === 'destructive' && styles.buttonDestructive,
                  ]}
                  onPress={() => {
                    haptics.light();
                    closeAndRun(btn.onPress);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={btn.text}
                >
                  <Text
                    style={[
                      styles.buttonText,
                      variant === 'primary' && styles.buttonTextPrimary,
                      variant === 'secondary' && styles.buttonTextSecondary,
                      variant === 'destructive' && styles.buttonTextDestructive,
                    ]}
                    numberOfLines={1}
                  >
                    {btn.text}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(6, 6, 9, 0.76)',
  },
  backdropPress: {
    flex: 1,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.surface,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.48,
    shadowRadius: 24,
    elevation: 18,
  },
  iconBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    color: colors.textSecondary,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    marginTop: 2,
  },
  buttonRowSingle: {
    justifyContent: 'center',
  },
  button: {
    minHeight: 46,
    borderRadius: radii.pill,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  buttonSplit: {
    flex: 1,
    width: undefined,
  },
  buttonPrimary: {
    backgroundColor: colors.primary,
  },
  buttonSecondary: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  buttonDestructive: {
    backgroundColor: colors.error,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  buttonTextPrimary: {
    color: colors.onPrimary,
    fontWeight: '800',
  },
  buttonTextSecondary: {
    color: colors.text,
  },
  buttonTextDestructive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
