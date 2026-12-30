import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import { colors, radii, spacing } from '../../theme';
import {
  registerSnapToastListener,
  SnapToastOptions,
  SnapToastVariant,
} from '../../utils/snapToast';

const VARIANT_META: Record<
  SnapToastVariant,
  {
    bg: string;
    border: string;
    iconColor: string;
    Icon: React.ComponentType<{ color?: string; size?: number }>;
  }
> = {
  success: {
    bg: colors.toastSuccessBg,
    border: colors.successBorder,
    iconColor: colors.receive,
    Icon: CheckCircle2,
  },
  error: {
    bg: colors.toastErrorBg,
    border: colors.errorBorder,
    iconColor: colors.error,
    Icon: AlertCircle,
  },
  info: {
    bg: colors.toastInfoBg,
    border: colors.borderStrong,
    iconColor: colors.info,
    Icon: Info,
  },
};

export const SnapToastHost: React.FC = () => {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<SnapToastOptions | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    const clearTimer = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const unsubscribe = registerSnapToastListener((next) => {
      clearTimer();
      if (!next) {
        setToast(null);
        return;
      }

      setToast(next);
      opacity.setValue(0);
      translateY.setValue(12);
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          friction: 8,
          tension: 140,
          useNativeDriver: true,
        }),
      ]).start();

      const duration = next.durationMs ?? 2800;
      timerRef.current = setTimeout(() => {
        Animated.parallel([
          Animated.timing(opacity, {
            toValue: 0,
            duration: 150,
            useNativeDriver: true,
          }),
          Animated.timing(translateY, {
            toValue: 8,
            duration: 150,
            useNativeDriver: true,
          }),
        ]).start(() => {
          setToast(null);
        });
      }, duration);
    });

    return () => {
      clearTimer();
      unsubscribe();
    };
  }, [opacity, translateY]);

  if (!toast) return null;

  const variant: SnapToastVariant = toast.variant ?? 'info';
  const meta = VARIANT_META[variant];
  const VariantIcon = meta.Icon;

  return (
    <View
      style={[styles.wrapper, { bottom: Math.max(insets.bottom, 12) + 74 }]}
      pointerEvents="box-none"
    >
      <Animated.View
        style={[
          styles.banner,
          {
            backgroundColor: meta.bg,
            borderColor: meta.border,
            opacity,
            transform: [{ translateY }],
          },
        ]}
      >
        <VariantIcon color={meta.iconColor} size={17} />
        <Text style={styles.message} numberOfLines={2}>
          {toast.message}
        </Text>
        {toast.action ? (
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => {
              const handler = toast.action?.onPress;
              setToast(null);
              handler?.();
            }}
            accessibilityRole="button"
            accessibilityLabel={toast.action.label}
          >
            <Text style={styles.actionText}>{toast.action.label}</Text>
          </TouchableOpacity>
        ) : null}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: spacing.base,
    right: spacing.base,
    alignItems: 'center',
    zIndex: 999,
  },
  banner: {
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: radii.pill,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.42,
    shadowRadius: 16,
    elevation: 14,
  },
  message: {
    color: colors.text,
    fontSize: 13.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  actionBtn: {
    marginLeft: 4,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
  },
  actionText: {
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
});
