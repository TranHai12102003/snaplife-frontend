import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import {
  CAPTION_EFFECTIVE_FONT_SIZE,
  DEFAULT_CAPTION_MAX_WIDTH,
  fitCaptionToSingleLine,
} from '../utils/captionWidth';
import { haptics } from '../utils/haptics';

/**
 * Shared single-line caption controller with width clamping, haptic warning,
 * horizontal shake feedback, and clean timer cleanup.
 */
export function useSingleLineCaption(initialMaxWidth: number = DEFAULT_CAPTION_MAX_WIDTH) {
  const [caption, setCaptionState] = useState('');
  const [captionLimitWarning, setCaptionLimitWarning] = useState(false);

  const captionShakeX = useRef(new Animated.Value(0)).current;
  const maxInnerWidthRef = useRef(initialMaxWidth);
  const warningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
    };
  }, []);

  const triggerCaptionLimitShake = useCallback(() => {
    haptics.medium();
    setCaptionLimitWarning(true);
    if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
    warningTimerRef.current = setTimeout(() => setCaptionLimitWarning(false), 260);

    captionShakeX.stopAnimation();
    captionShakeX.setValue(0);
    Animated.sequence([
      Animated.timing(captionShakeX, { toValue: -7, duration: 42, useNativeDriver: true }),
      Animated.timing(captionShakeX, { toValue: 7, duration: 42, useNativeDriver: true }),
      Animated.timing(captionShakeX, { toValue: -5, duration: 40, useNativeDriver: true }),
      Animated.timing(captionShakeX, { toValue: 5, duration: 40, useNativeDriver: true }),
      Animated.timing(captionShakeX, { toValue: 0, duration: 46, useNativeDriver: true }),
    ]).start();
  }, [captionShakeX]);

  const handleCaptionChange = useCallback(
    (raw: string) => {
      const { text, exceeded } = fitCaptionToSingleLine(
        raw,
        maxInnerWidthRef.current,
        CAPTION_EFFECTIVE_FONT_SIZE
      );
      if (exceeded) {
        triggerCaptionLimitShake();
      }
      setCaptionState(text);
    },
    [triggerCaptionLimitShake]
  );

  const resetCaption = useCallback((raw: string = '') => {
    const { text } = fitCaptionToSingleLine(
      raw,
      maxInnerWidthRef.current,
      CAPTION_EFFECTIVE_FONT_SIZE
    );
    setCaptionState(text);
  }, []);

  const setMaxInnerWidth = useCallback((width: number) => {
    maxInnerWidthRef.current = width;
  }, []);

  const getTrimmedCaption = useCallback(
    () =>
      fitCaptionToSingleLine(
        caption,
        maxInnerWidthRef.current,
        CAPTION_EFFECTIVE_FONT_SIZE
      ).text.trim(),
    [caption]
  );

  return {
    caption,
    captionLimitWarning,
    captionShakeX,
    handleCaptionChange,
    resetCaption,
    setMaxInnerWidth,
    getTrimmedCaption,
  };
}
