import { StyleProp, StyleSheet, TextStyle } from 'react-native';

export const fonts = {
  regular: 'Nunito_400Regular',
  regularItalic: 'Nunito_400Regular_Italic',
  medium: 'Nunito_500Medium',
  semiBold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  extraBold: 'Nunito_800ExtraBold',
} as const;

export type NunitoFontFamily = (typeof fonts)[keyof typeof fonts];

const DEFAULT_RN_FONT_SIZE = 14;

/**
 * Compensates for Nunito's slightly smaller x-height relative to Android Roboto:
 * - Small/body text (11..16px): +1.5px
 * - Headings/titles (17..27px): +1px
 * - Tiny circular badges (<= 10px) and hero amounts / large emojis (>= 28px): unchanged
 */
export function scaleNunitoFontSize(baseSize: number): number {
  if (baseSize <= 10 || baseSize >= 28) {
    return baseSize;
  }
  if (baseSize <= 16) {
    return baseSize + 1.5;
  }
  return baseSize + 1;
}

export function resolveNunitoFontFamily(
  fontWeight?: TextStyle['fontWeight'],
  fontStyle?: TextStyle['fontStyle']
): NunitoFontFamily {
  if (
    fontStyle === 'italic' &&
    (!fontWeight || fontWeight === 'normal' || fontWeight === '400' || fontWeight === 400)
  ) {
    return fonts.regularItalic;
  }

  const normalized = typeof fontWeight === 'number' ? String(fontWeight) : fontWeight;
  switch (normalized) {
    case '800':
    case '900':
      return fonts.extraBold;
    case '700':
    case 'bold':
      return fonts.bold;
    case '600':
      return fonts.semiBold;
    case '500':
      return fonts.medium;
    default:
      return fonts.regular;
  }
}

/**
 * Maps any React Native TextStyle to the matching static Nunito font face,
 * applies the global Nunito readability size scale (+1.5px body / +1px headings),
 * adjusts lineHeight proportionally so Vietnamese diacritics never clip,
 * and omits `fontWeight` so Android Fabric, iOS, and Web never synthesize faux-bold
 * or fall back to Roboto.
 * Non-Nunito explicit font families (such as 'monospace') are preserved untouched.
 */
export function applyNunitoStyle(
  style: StyleProp<TextStyle>,
  isNestedText = false
): StyleProp<TextStyle> {
  if (style == null) {
    return isNestedText
      ? style
      : { fontFamily: fonts.regular, fontSize: scaleNunitoFontSize(DEFAULT_RN_FONT_SIZE) };
  }

  const flat = StyleSheet.flatten(style);
  if (!flat) {
    return isNestedText
      ? style
      : { fontFamily: fonts.regular, fontSize: scaleNunitoFontSize(DEFAULT_RN_FONT_SIZE) };
  }

  // Respect explicit non-Nunito fontFamily (e.g. 'monospace')
  const hasExplicitFontFamily = Boolean(flat.fontFamily);
  const isAlreadyNunito = Boolean(flat.fontFamily && flat.fontFamily.startsWith('Nunito_'));
  if (hasExplicitFontFamily && !isAlreadyNunito) {
    return style;
  }

  // Inside nested <Text>, inherit parent's Nunito weight & scaled size unless overridden
  if (
    isNestedText &&
    !isAlreadyNunito &&
    flat.fontWeight == null &&
    flat.fontStyle == null &&
    flat.fontSize == null
  ) {
    return style;
  }

  const resolvedFamily = isAlreadyNunito
    ? (flat.fontFamily as NunitoFontFamily)
    : resolveNunitoFontFamily(flat.fontWeight, flat.fontStyle);

  const { fontWeight: _omitWeight, fontStyle, fontSize, lineHeight, ...rest } = flat;

  const hasExplicitSize = typeof fontSize === 'number';
  const baseSize = hasExplicitSize ? fontSize : isNestedText ? undefined : DEFAULT_RN_FONT_SIZE;
  const scaledSize = baseSize !== undefined ? scaleNunitoFontSize(baseSize) : undefined;
  const sizeDelta = baseSize !== undefined && scaledSize !== undefined ? scaledSize - baseSize : 0;

  const scaledLineHeight =
    typeof lineHeight === 'number'
      ? sizeDelta > 0
        ? lineHeight + Math.ceil(sizeDelta * 1.2)
        : lineHeight
      : undefined;

  const nextStyle: TextStyle = {
    ...rest,
    fontFamily: resolvedFamily,
    ...(scaledSize !== undefined ? { fontSize: scaledSize } : {}),
    ...(scaledLineHeight !== undefined ? { lineHeight: scaledLineHeight } : {}),
    ...(fontStyle && resolvedFamily !== fonts.regularItalic ? { fontStyle } : {}),
  };

  return nextStyle;
}
