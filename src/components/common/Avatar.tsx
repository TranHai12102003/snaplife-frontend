import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { colors } from '../../theme';
import { getFullMediaUrl } from '../../utils/formatters';

export type AvatarFallbackTone = 'surface' | 'primaryTint' | 'primary';

export interface AvatarProps {
  uri?: string | null;
  name?: string | null;
  size?: number;
  borderColor?: string;
  borderWidth?: number;
  fallbackTone?: AvatarFallbackTone;
  fontSize?: number;
  style?: StyleProp<ViewStyle>;
}

const FALLBACK_STYLES: Record<
  AvatarFallbackTone,
  { backgroundColor: string; textColor: string; defaultBorderColor?: string }
> = {
  surface: {
    backgroundColor: colors.surfaceLight,
    textColor: colors.primary,
  },
  primaryTint: {
    backgroundColor: colors.primaryTint,
    textColor: colors.primary,
    defaultBorderColor: colors.photoPillBorder,
  },
  primary: {
    backgroundColor: colors.primary,
    textColor: colors.onPrimary,
  },
};

/**
 * Unified user avatar with automatic Cloudinary 'avatar' optimization
 * and consistent monogram fallback across SnapLife.
 */
export const Avatar: React.FC<AvatarProps> = ({
  uri,
  name,
  size = 40,
  borderColor,
  borderWidth,
  fallbackTone = 'surface',
  fontSize,
  style,
}) => {
  const resolvedUrl = uri ? getFullMediaUrl(uri, 'avatar') : null;
  const radius = size / 2;
  const tone = FALLBACK_STYLES[fallbackTone];
  const resolvedBorderColor =
    borderColor ?? (!resolvedUrl ? tone.defaultBorderColor : undefined);
  const resolvedBorderWidth =
    borderWidth ?? (resolvedBorderColor ? 1 : 0);

  const containerStyle: ViewStyle = {
    width: size,
    height: size,
    borderRadius: radius,
    overflow: 'hidden',
    ...(resolvedBorderWidth > 0 && resolvedBorderColor
      ? { borderWidth: resolvedBorderWidth, borderColor: resolvedBorderColor }
      : null),
  };

  if (resolvedUrl) {
    return (
      <View style={[containerStyle, style]}>
        <Image
          source={{ uri: resolvedUrl }}
          style={styles.image}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
      </View>
    );
  }

  const initial = (name?.trim()?.[0] || 'S').toUpperCase();
  const computedFontSize = fontSize ?? Math.max(10, Math.round(size * 0.4));

  return (
    <View
      style={[
        containerStyle,
        styles.fallback,
        { backgroundColor: tone.backgroundColor },
        style,
      ]}
    >
      <Text
        style={[
          styles.initial,
          { color: tone.textColor, fontSize: computedFontSize },
        ]}
        numberOfLines={1}
      >
        {initial}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  image: {
    width: '100%',
    height: '100%',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    fontWeight: '800',
  },
});
