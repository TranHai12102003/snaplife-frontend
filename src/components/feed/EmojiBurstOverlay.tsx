import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, Easing, AccessibilityInfo } from 'react-native';

export interface EmojiBurstTrigger {
  emoji: string;
  key: number;
}

export interface EmojiBurstOverlayProps {
  burst: EmojiBurstTrigger | null;
}

interface ParticleConfig {
  startXPercent: number;
  driftX: number;
  swayX: number;
  peakY: number;
  delay: number;
  duration: number;
  fontSize: number;
  rotateStart: string;
  rotateEnd: string;
}

// 6 gracefully staggered trajectories rising from bottom edge of the Snap photo
const PARTICLES: ParticleConfig[] = [
  {
    startXPercent: 22,
    driftX: -14,
    swayX: 10,
    peakY: -175,
    delay: 0,
    duration: 720,
    fontSize: 30,
    rotateStart: '-12deg',
    rotateEnd: '14deg',
  },
  {
    startXPercent: 48,
    driftX: 8,
    swayX: -12,
    peakY: -225,
    delay: 40,
    duration: 760,
    fontSize: 36,
    rotateStart: '8deg',
    rotateEnd: '-10deg',
  },
  {
    startXPercent: 72,
    driftX: 16,
    swayX: -10,
    peakY: -190,
    delay: 80,
    duration: 730,
    fontSize: 28,
    rotateStart: '-8deg',
    rotateEnd: '16deg',
  },
  {
    startXPercent: 34,
    driftX: -8,
    swayX: 14,
    peakY: -205,
    delay: 120,
    duration: 750,
    fontSize: 32,
    rotateStart: '10deg',
    rotateEnd: '-14deg',
  },
  {
    startXPercent: 60,
    driftX: 12,
    swayX: -14,
    peakY: -235,
    delay: 165,
    duration: 770,
    fontSize: 34,
    rotateStart: '-10deg',
    rotateEnd: '12deg',
  },
  {
    startXPercent: 44,
    driftX: -16,
    swayX: 12,
    peakY: -165,
    delay: 205,
    duration: 700,
    fontSize: 26,
    rotateStart: '12deg',
    rotateEnd: '-8deg',
  },
];

export const EmojiBurstOverlay: React.FC<EmojiBurstOverlayProps> = ({ burst }) => {
  const [activeEmoji, setActiveEmoji] = useState<string | null>(null);
  const reduceMotionRef = useRef(false);
  const progressValues = useRef(PARTICLES.map(() => new Animated.Value(0))).current;
  const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      reduceMotionRef.current = enabled;
    });
    return () => {
      activeAnimRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!burst || reduceMotionRef.current) return;

    activeAnimRef.current?.stop();
    setActiveEmoji(burst.emoji);
    progressValues.forEach((v) => v.setValue(0));

    const anim = Animated.parallel(
      PARTICLES.map((p, idx) =>
        Animated.sequence([
          Animated.delay(p.delay),
          Animated.timing(progressValues[idx], {
            toValue: 1,
            duration: p.duration,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ])
      ),
      { stopTogether: false }
    );

    activeAnimRef.current = anim;
    anim.start(({ finished }) => {
      if (finished) {
        setActiveEmoji(null);
      }
    });
  }, [burst?.key]);

  if (!activeEmoji) return null;

  return (
    <View style={styles.container} pointerEvents="none">
      {PARTICLES.map((p, idx) => {
        const progress = progressValues[idx];
        const translateY = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [24, p.peakY],
        });
        const translateX = progress.interpolate({
          inputRange: [0, 0.35, 0.7, 1],
          outputRange: [0, p.swayX, -p.swayX * 0.5 + p.driftX * 0.6, p.driftX],
        });
        const scale = progress.interpolate({
          inputRange: [0, 0.18, 0.55, 1],
          outputRange: [0.35, 1.18, 1.0, 0.72],
        });
        const rotate = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [p.rotateStart, p.rotateEnd],
        });
        const opacity = progress.interpolate({
          inputRange: [0, 0.12, 0.65, 1],
          outputRange: [0, 1, 0.95, 0],
        });

        return (
          <Animated.View
            key={idx}
            style={[
              styles.particle,
              {
                left: `${p.startXPercent}%`,
                opacity,
                transform: [{ translateX }, { translateY }, { scale }, { rotate }],
              },
            ]}
          >
            <Text style={[styles.emojiText, { fontSize: p.fontSize, lineHeight: p.fontSize + 6 }]}>
              {activeEmoji}
            </Text>
          </Animated.View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
  },
  particle: {
    position: 'absolute',
    bottom: 18,
    marginLeft: -18,
  },
  emojiText: {
    textShadowColor: 'rgba(0, 0, 0, 0.35)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 6,
  },
});
