import React, { useEffect, useRef } from 'react';
import {
  Animated,
  GestureResponderEvent,
  LayoutChangeEvent,
  PanResponder,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { Image } from 'expo-image';
import { haptics } from '../../utils/haptics';

interface ZoomableImageProps {
  uri: string;
  style?: StyleProp<ViewStyle>;
  minScale?: number;
  maxScale?: number;
  doubleTapScale?: number;
  onSwipeDismiss?: () => void;
}

const DOUBLE_TAP_MS = 280;

function getTouchDistance(e: GestureResponderEvent): number {
  const touches = e.nativeEvent.touches;
  if (!touches || touches.length < 2) return 0;
  const dx = touches[0].pageX - touches[1].pageX;
  const dy = touches[0].pageY - touches[1].pageY;
  return Math.hypot(dx, dy);
}

function getTouchCenter(e: GestureResponderEvent): { x: number; y: number } {
  const touches = e.nativeEvent.touches;
  if (!touches || touches.length < 2) return { x: 0, y: 0 };
  return {
    x: (touches[0].pageX + touches[1].pageX) / 2,
    y: (touches[0].pageY + touches[1].pageY) / 2,
  };
}

export const ZoomableImage: React.FC<ZoomableImageProps> = ({
  uri,
  style,
  minScale = 1,
  maxScale = 4,
  doubleTapScale = 2.5,
  onSwipeDismiss,
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const translateXAnim = useRef(new Animated.Value(0)).current;
  const translateYAnim = useRef(new Animated.Value(0)).current;
  const dismissYAnim = useRef(new Animated.Value(0)).current;

  const scaleRef = useRef(1);
  const translateXRef = useRef(0);
  const translateYRef = useRef(0);
  const containerSizeRef = useRef({ width: 360, height: 640 });

  // Active gesture state refs
  const isPinchingRef = useRef(false);
  const pinchStartDistRef = useRef(0);
  const pinchStartScaleRef = useRef(1);
  const pinchStartCenterRef = useRef({ x: 0, y: 0 });
  const pinchStartTranslateRef = useRef({ x: 0, y: 0 });

  const panAnchorTouchRef = useRef<{ x: number; y: number } | null>(null);
  const panStartTranslateRef = useRef({ x: 0, y: 0 });
  const gestureMovedRef = useRef(false);
  const lastTapTimeRef = useRef(0);
  const isDismissDraggingRef = useRef(false);

  const onSwipeDismissRef = useRef(onSwipeDismiss);
  onSwipeDismissRef.current = onSwipeDismiss;

  const clampPan = (x: number, y: number, scale: number) => {
    const { width, height } = containerSizeRef.current;
    const maxX = Math.max(0, (width * (scale - 1)) / 2);
    const maxY = Math.max(0, (height * (scale - 1)) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  const animateTo = (nextScale: number, nextX: number, nextY: number) => {
    const clamped = clampPan(nextX, nextY, nextScale);
    scaleRef.current = nextScale;
    translateXRef.current = clamped.x;
    translateYRef.current = clamped.y;

    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: nextScale,
        friction: 7,
        tension: 90,
        useNativeDriver: true,
      }),
      Animated.spring(translateXAnim, {
        toValue: clamped.x,
        friction: 7,
        tension: 90,
        useNativeDriver: true,
      }),
      Animated.spring(translateYAnim, {
        toValue: clamped.y,
        friction: 7,
        tension: 90,
        useNativeDriver: true,
      }),
    ]).start();
  };

  // Reset transform whenever photo URI changes
  useEffect(() => {
    scaleRef.current = 1;
    translateXRef.current = 0;
    translateYRef.current = 0;
    scaleAnim.setValue(1);
    translateXAnim.setValue(0);
    translateYAnim.setValue(0);
    dismissYAnim.setValue(0);
  }, [uri, scaleAnim, translateXAnim, translateYAnim, dismissYAnim]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      containerSizeRef.current = { width, height };
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (evt, g) => {
        if (evt.nativeEvent.touches.length >= 2) return true;
        if (scaleRef.current > 1.02) return Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3;
        return Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx);
      },
      onPanResponderTerminationRequest: () => false,

      onPanResponderGrant: (evt) => {
        gestureMovedRef.current = false;
        isDismissDraggingRef.current = false;

        if (evt.nativeEvent.touches.length >= 2) {
          isPinchingRef.current = true;
          pinchStartDistRef.current = getTouchDistance(evt);
          pinchStartScaleRef.current = scaleRef.current;
          pinchStartCenterRef.current = getTouchCenter(evt);
          pinchStartTranslateRef.current = {
            x: translateXRef.current,
            y: translateYRef.current,
          };
          panAnchorTouchRef.current = null;
        } else {
          isPinchingRef.current = false;
          const touch = evt.nativeEvent.touches[0];
          panAnchorTouchRef.current = touch
            ? { x: touch.pageX, y: touch.pageY }
            : { x: evt.nativeEvent.pageX, y: evt.nativeEvent.pageY };
          panStartTranslateRef.current = {
            x: translateXRef.current,
            y: translateYRef.current,
          };
        }
      },

      onPanResponderMove: (evt, g) => {
        const touchCount = evt.nativeEvent.touches.length;

        // 2-finger pinch-to-zoom (even if 2nd finger landed mid-gesture)
        if (touchCount >= 2) {
          gestureMovedRef.current = true;
          isDismissDraggingRef.current = false;
          dismissYAnim.setValue(0);

          const dist = getTouchDistance(evt);
          const center = getTouchCenter(evt);

          if (!isPinchingRef.current || pinchStartDistRef.current <= 0) {
            isPinchingRef.current = true;
            pinchStartDistRef.current = dist;
            pinchStartScaleRef.current = scaleRef.current;
            pinchStartCenterRef.current = center;
            pinchStartTranslateRef.current = {
              x: translateXRef.current,
              y: translateYRef.current,
            };
            return;
          }

          const rawScale = pinchStartScaleRef.current * (dist / pinchStartDistRef.current);
          const clampedScale = Math.max(minScale * 0.85, Math.min(maxScale * 1.1, rawScale));

          const panDx = center.x - pinchStartCenterRef.current.x;
          const panDy = center.y - pinchStartCenterRef.current.y;
          const nextPan = clampPan(
            pinchStartTranslateRef.current.x + panDx,
            pinchStartTranslateRef.current.y + panDy,
            Math.max(minScale, clampedScale)
          );

          scaleRef.current = clampedScale;
          translateXRef.current = nextPan.x;
          translateYRef.current = nextPan.y;

          scaleAnim.setValue(clampedScale);
          translateXAnim.setValue(nextPan.x);
          translateYAnim.setValue(nextPan.y);
          return;
        }

        // Transitioning smoothly from 2 fingers -> 1 finger without jump
        if (isPinchingRef.current) {
          isPinchingRef.current = false;
          const touch = evt.nativeEvent.touches[0];
          panAnchorTouchRef.current = touch
            ? { x: touch.pageX, y: touch.pageY }
            : { x: evt.nativeEvent.pageX, y: evt.nativeEvent.pageY };
          panStartTranslateRef.current = {
            x: translateXRef.current,
            y: translateYRef.current,
          };
          return;
        }

        if (Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6) {
          gestureMovedRef.current = true;
        }

        // 1-finger pan while zoomed in
        if (scaleRef.current > 1.02) {
          const touch = evt.nativeEvent.touches[0];
          const anchor = panAnchorTouchRef.current;
          const dx = touch && anchor ? touch.pageX - anchor.x : g.dx;
          const dy = touch && anchor ? touch.pageY - anchor.y : g.dy;
          const nextPan = clampPan(
            panStartTranslateRef.current.x + dx,
            panStartTranslateRef.current.y + dy,
            scaleRef.current
          );
          translateXRef.current = nextPan.x;
          translateYRef.current = nextPan.y;
          translateXAnim.setValue(nextPan.x);
          translateYAnim.setValue(nextPan.y);
          return;
        }

        // 1-finger vertical swipe-to-dismiss when at 1x zoom
        if (onSwipeDismissRef.current && (isDismissDraggingRef.current || Math.abs(g.dy) > 10)) {
          isDismissDraggingRef.current = true;
          dismissYAnim.setValue(g.dy);
        }
      },

      onPanResponderRelease: (evt, g) => {
        const wasPinching = isPinchingRef.current;
        isPinchingRef.current = false;
        panAnchorTouchRef.current = null;

        // Snap scale back into [minScale, maxScale]
        if (scaleRef.current < minScale) {
          animateTo(minScale, 0, 0);
          return;
        }
        if (scaleRef.current > maxScale) {
          animateTo(maxScale, translateXRef.current, translateYRef.current);
          return;
        }

        // Handle swipe-down/up dismiss at 1x
        if (isDismissDraggingRef.current && scaleRef.current <= 1.02) {
          isDismissDraggingRef.current = false;
          if (Math.abs(g.dy) > 100 || Math.abs(g.vy) > 0.8) {
            haptics.light();
            Animated.timing(dismissYAnim, {
              toValue: g.dy >= 0 ? 320 : -320,
              duration: 160,
              useNativeDriver: true,
            }).start(() => {
              onSwipeDismissRef.current?.();
            });
          } else {
            Animated.spring(dismissYAnim, {
              toValue: 0,
              friction: 7,
              useNativeDriver: true,
            }).start();
          }
          return;
        }

        // Double-tap detection (only on clean single-finger tap)
        if (!wasPinching && !gestureMovedRef.current && Math.abs(g.dx) < 10 && Math.abs(g.dy) < 10) {
          const now = Date.now();
          if (now - lastTapTimeRef.current < DOUBLE_TAP_MS) {
            lastTapTimeRef.current = 0;
            haptics.light();
            if (scaleRef.current > 1.05) {
              animateTo(minScale, 0, 0);
            } else {
              const { width, height } = containerSizeRef.current;
              const tapX = evt.nativeEvent.locationX ?? width / 2;
              const tapY = evt.nativeEvent.locationY ?? height / 2;
              const targetX = (width / 2 - tapX) * (doubleTapScale - 1);
              const targetY = (height / 2 - tapY) * (doubleTapScale - 1);
              animateTo(doubleTapScale, targetX, targetY);
            }
          } else {
            lastTapTimeRef.current = now;
          }
        }
      },

      onPanResponderTerminate: () => {
        isPinchingRef.current = false;
        isDismissDraggingRef.current = false;
        panAnchorTouchRef.current = null;
        if (scaleRef.current < minScale) {
          animateTo(minScale, 0, 0);
        }
        Animated.spring(dismissYAnim, {
          toValue: 0,
          friction: 7,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  return (
    <View style={[styles.container, style]} onLayout={handleLayout} {...panResponder.panHandlers}>
      <Animated.View
        style={[
          styles.imageWrap,
          {
            transform: [
              { translateY: dismissYAnim },
              { translateX: translateXAnim },
              { translateY: translateYAnim },
              { scale: scaleAnim },
            ],
          },
        ]}
      >
        <Image
          source={{ uri }}
          style={styles.image}
          contentFit="contain"
          cachePolicy="memory-disk"
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageWrap: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
