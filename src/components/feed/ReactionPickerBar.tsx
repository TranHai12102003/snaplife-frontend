import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Pressable,
  AccessibilityInfo,
  Easing,
} from 'react-native';
import { ReactionType } from '../../types/post.types';
import { colors, radii } from '../../theme';
import { REACTION_EMOJIS } from '../../constants/reactions';
import { haptics } from '../../utils/haptics';

export interface ReactionBarLayout {
  pageX: number;
  pageY: number;
  width: number;
  height: number;
}

export interface ReactionPickerBarProps {
  visible: boolean;
  hoveredIndex: number;
  postReaction?: ReactionType | null;
  onSelectEmoji: (type: ReactionType) => void;
  onClose: () => void;
  onLayoutBar?: (layout: ReactionBarLayout) => void;
  align?: 'left' | 'center' | 'right';
}

const SLOT_WIDTH = 44;

export const ReactionPickerBar: React.FC<ReactionPickerBarProps> = ({
  visible,
  hoveredIndex,
  postReaction,
  onSelectEmoji,
  onClose,
  onLayoutBar,
  align = 'left',
}) => {
  // Keep mounted during exit animation so fade-out plays cleanly
  const [shouldRender, setShouldRender] = useState(visible);
  const reduceMotionRef = useRef(false);
  const prevHoveredRef = useRef(-1);
  const isSelectingRef = useRef(false);

  const barScale = useRef(new Animated.Value(0.85)).current;
  const barOpacity = useRef(new Animated.Value(0)).current;
  const barTranslateY = useRef(new Animated.Value(12)).current;

  const emojiAnims = useRef(
    REACTION_EMOJIS.map(() => ({
      scale: new Animated.Value(1),
      translateY: new Animated.Value(0),
      opacity: new Animated.Value(1),
    }))
  ).current;

  // Unscaled wrapper ref so measureInWindow is never distorted by barScale
  const measureRef = useRef<React.ComponentRef<typeof View>>(null);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      reduceMotionRef.current = enabled;
    });
  }, []);

  const measureBar = () => {
    if (!measureRef.current) return;
    measureRef.current.measureInWindow((pageX, pageY, width, height) => {
      if (pageX !== undefined && width > 0) {
        onLayoutBar?.({ pageX, pageY, width, height });
      }
    });
  };

  useEffect(() => {
    if (visible) {
      setShouldRender(true);
      isSelectingRef.current = false;
      const reduced = reduceMotionRef.current;

      barScale.stopAnimation();
      barOpacity.stopAnimation();
      barTranslateY.stopAnimation();

      barScale.setValue(reduced ? 1 : 0.88);
      barOpacity.setValue(0);
      barTranslateY.setValue(reduced ? 0 : 10);

      emojiAnims.forEach((anim) => {
        anim.scale.stopAnimation();
        anim.translateY.stopAnimation();
        anim.opacity.stopAnimation();
        anim.scale.setValue(reduced ? 1 : 0.72);
        anim.translateY.setValue(reduced ? 0 : 8);
        anim.opacity.setValue(1);
      });

      // Smooth critically-damped entrance (no bouncy settle lag)
      Animated.parallel(
        [
          Animated.timing(barScale, {
            toValue: 1,
            duration: reduced ? 60 : 170,
            easing: Easing.out(Easing.back(1.2)),
            useNativeDriver: true,
          }),
          Animated.timing(barOpacity, {
            toValue: 1,
            duration: reduced ? 60 : 130,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(barTranslateY, {
            toValue: 0,
            duration: reduced ? 60 : 170,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ],
        { stopTogether: false }
      ).start();

      if (!reduced) {
        Animated.stagger(
          16,
          emojiAnims.map((anim) =>
            Animated.parallel(
              [
                Animated.timing(anim.scale, {
                  toValue: 1,
                  duration: 170,
                  easing: Easing.out(Easing.back(1.35)),
                  useNativeDriver: true,
                }),
                Animated.timing(anim.translateY, {
                  toValue: 0,
                  duration: 165,
                  easing: Easing.out(Easing.cubic),
                  useNativeDriver: true,
                }),
              ],
              { stopTogether: false }
            )
          )
        ).start();
      }

      const raf = requestAnimationFrame(measureBar);
      const timer = setTimeout(measureBar, 60);
      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(timer);
      };
    } else if (shouldRender) {
      const reduced = reduceMotionRef.current;
      Animated.parallel(
        [
          Animated.timing(barScale, {
            toValue: 0.9,
            duration: reduced ? 40 : 110,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(barOpacity, {
            toValue: 0,
            duration: reduced ? 40 : 100,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(barTranslateY, {
            toValue: 8,
            duration: reduced ? 40 : 110,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
        ],
        { stopTogether: false }
      ).start(({ finished }) => {
        if (finished) {
          setShouldRender(false);
        }
      });
    }
  }, [visible]);

  // Only animate emojis when hoveredIndex actually changes (never interrupt initial stagger on open)
  useEffect(() => {
    if (!visible) {
      prevHoveredRef.current = -1;
      return;
    }

    if (hoveredIndex === prevHoveredRef.current) {
      return;
    }

    if (hoveredIndex !== -1) {
      haptics.selection();
    }
    prevHoveredRef.current = hoveredIndex;

    const reduced = reduceMotionRef.current;
    emojiAnims.forEach((anim, idx) => {
      if (idx === hoveredIndex) {
        Animated.parallel(
          [
            Animated.spring(anim.scale, {
              toValue: reduced ? 1.2 : 1.55,
              friction: 5,
              tension: 180,
              useNativeDriver: true,
            }),
            Animated.spring(anim.translateY, {
              toValue: reduced ? -6 : -18,
              friction: 5,
              tension: 180,
              useNativeDriver: true,
            }),
          ],
          { stopTogether: false }
        ).start();
      } else {
        const targetScale = hoveredIndex !== -1 ? 0.9 : 1;
        Animated.parallel(
          [
            Animated.spring(anim.scale, {
              toValue: targetScale,
              friction: 7,
              tension: 160,
              useNativeDriver: true,
            }),
            Animated.spring(anim.translateY, {
              toValue: 0,
              friction: 7,
              tension: 160,
              useNativeDriver: true,
            }),
          ],
          { stopTogether: false }
        ).start();
      }
    });
  }, [hoveredIndex, visible]);

  const handleEmojiPress = (index: number) => {
    if (isSelectingRef.current) return;
    isSelectingRef.current = true;

    const anim = emojiAnims[index];
    const reaction = REACTION_EMOJIS[index];
    haptics.light();

    if (reduceMotionRef.current) {
      onSelectEmoji(reaction.type);
      return;
    }

    anim.translateY.stopAnimation();
    anim.scale.stopAnimation();
    anim.opacity.stopAnimation();

    // Continuous parabolic pop-and-drop curve (no spring settle pause at apex):
    // Phase 1 (105ms): decelerate smoothly up to apex (-24px) while swelling to 1.32x
    // Phase 2 (145ms): accelerate smoothly downward with gravity (+22px) while scaling down & fading
    Animated.sequence([
      Animated.parallel([
        Animated.timing(anim.translateY, {
          toValue: -24,
          duration: 105,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(anim.scale, {
          toValue: 1.32,
          duration: 105,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(anim.translateY, {
          toValue: 22,
          duration: 145,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(anim.scale, {
          toValue: 0.72,
          duration: 145,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(anim.opacity, {
          toValue: 0,
          duration: 135,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start(() => {
      onSelectEmoji(reaction.type);
    });
  };

  if (!visible && !shouldRender) return null;

  const overlayAlignStyle =
    align === 'center'
      ? styles.overlayCenter
      : align === 'right'
      ? styles.overlayRight
      : styles.overlayLeft;

  return (
    <View style={[styles.overlayContainer, overlayAlignStyle]} pointerEvents={visible ? 'box-none' : 'none'}>
      {/* Dismiss backdrop when tapped outside */}
      {visible ? (
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityLabel="Đóng thanh chọn biểu cảm"
        />
      ) : null}

      {/* Unscaled measurement wrapper for accurate drag hit-testing */}
      <View ref={measureRef} onLayout={measureBar} collapsable={false}>
        <Animated.View
          style={[
            styles.container,
            {
              opacity: barOpacity,
              transform: [{ scale: barScale }, { translateY: barTranslateY }],
            },
          ]}
        >
          <View style={styles.emojisRow}>
            {REACTION_EMOJIS.map((r, index) => {
              const anim = emojiAnims[index];
              const isCurrentSelected = postReaction === r.type;
              const isHovered = hoveredIndex === index;

              // Clamp edge tooltips so first/last labels never clip off narrow screens
              const tooltipAlign =
                index === 0
                  ? styles.tooltipAlignLeft
                  : index === REACTION_EMOJIS.length - 1
                  ? styles.tooltipAlignRight
                  : styles.tooltipAlignCenter;

              return (
                <TouchableOpacity
                  key={r.type}
                  style={styles.emojiSlot}
                  onPress={() => handleEmojiPress(index)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={r.label}
                >
                  {isHovered ? (
                    <View style={[styles.tooltipContainer, tooltipAlign]} pointerEvents="none">
                      <Text style={styles.tooltipText} numberOfLines={1}>
                        {r.label}
                      </Text>
                    </View>
                  ) : null}

                  <Animated.View
                    style={[
                      styles.emojiWrapper,
                      {
                        opacity: anim.opacity,
                        transform: [
                          { scale: anim.scale },
                          { translateY: anim.translateY },
                        ],
                      },
                    ]}
                  >
                    <Text style={styles.emojiText}>{r.emoji}</Text>
                    {isCurrentSelected && !isHovered ? (
                      <View style={styles.selectedDot} />
                    ) : null}
                  </Animated.View>
                </TouchableOpacity>
              );
            })}
          </View>
        </Animated.View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlayContainer: {
    position: 'absolute',
    bottom: 58,
    zIndex: 9999,
  },
  overlayLeft: {
    left: 10,
  },
  overlayCenter: {
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  overlayRight: {
    right: 0,
  },
  backdrop: {
    position: 'absolute',
    top: -1000,
    left: -1000,
    right: -1000,
    bottom: -1000,
  },
  container: {
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.42,
    shadowRadius: 14,
    elevation: 10,
  },
  emojisRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  emojiSlot: {
    width: SLOT_WIDTH,
    height: SLOT_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  tooltipContainer: {
    position: 'absolute',
    top: -42,
    backgroundColor: colors.photoPill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    zIndex: 10000,
  },
  tooltipAlignCenter: {
    alignSelf: 'center',
  },
  tooltipAlignLeft: {
    left: 0,
  },
  tooltipAlignRight: {
    right: 0,
  },
  tooltipText: {
    color: colors.text,
    fontSize: 11,
    fontWeight: '700',
  },
  emojiWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiText: {
    fontSize: 26,
    lineHeight: 32,
  },
  selectedDot: {
    position: 'absolute',
    bottom: -4,
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.primary,
  },
});
