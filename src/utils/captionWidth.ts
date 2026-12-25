const NARROW_CHARS = new Set([
  'i',
  'l',
  'j',
  'I',
  '!',
  '|',
  '.',
  ',',
  ':',
  ';',
  "'",
  '`',
  'í',
  'ì',
  'ỉ',
  'ĩ',
  'ị',
  'Í',
  'Ì',
  'Ỉ',
  'Ĩ',
  'Ị',
]);

const SEMI_NARROW_CHARS = new Set(['t', 'f', 'r', '(', ')', '[', ']', '{', '}', ' ', '/', '\\', '-', '"']);

const WIDE_CHARS = new Set(['m', 'w', 'M', 'W', 'G', 'O', 'Q', 'D', 'Ô', 'Ơ', 'Ồ', 'Ố', 'Ổ', 'Ỗ', 'Ộ', 'Ờ', 'Ớ', 'Ở', 'Ỡ', 'Ợ', 'Đ']);

const HARD_SAFETY_CHAR_LIMIT = 80;

export const DEFAULT_CAPTION_MAX_WIDTH = 308;
export const CAPTION_EFFECTIVE_FONT_SIZE = 15.5;

export function sanitizeSingleLineCaption(raw: string): string {
  return raw.replace(/\r?\n/g, ' ');
}

function getCharWidthFactor(ch: string): number {
  if (NARROW_CHARS.has(ch)) return 0.35;
  if (SEMI_NARROW_CHARS.has(ch)) return 0.44;
  if (WIDE_CHARS.has(ch)) return 0.9;
  const code = ch.codePointAt(0) ?? 0;
  // Emoji / wide pictographs
  if (code > 0x2600) return 1.15;
  // Uppercase Latin / Vietnamese (calibrated for Nunito SemiBold)
  if (ch !== ch.toLowerCase() && ch === ch.toUpperCase()) return 0.75;
  return 0.59;
}

export function estimateCaptionPixelWidth(text: string, fontSize: number = 14): number {
  let width = 0;
  for (const ch of Array.from(text)) {
    width += getCharWidthFactor(ch) * fontSize;
  }
  return width;
}

export function fitCaptionToSingleLine(
  raw: string,
  maxInnerWidth: number = DEFAULT_CAPTION_MAX_WIDTH,
  fontSize: number = 14
): { text: string; exceeded: boolean } {
  const sanitized = sanitizeSingleLineCaption(raw);
  const chars = Array.from(sanitized);
  const effectiveMax = Math.max(180, maxInnerWidth);

  let accWidth = 0;
  const kept: string[] = [];
  let exceeded = false;

  for (const ch of chars) {
    if (kept.length >= HARD_SAFETY_CHAR_LIMIT) {
      exceeded = true;
      break;
    }
    const nextWidth = accWidth + getCharWidthFactor(ch) * fontSize;
    if (nextWidth > effectiveMax) {
      exceeded = true;
      break;
    }
    kept.push(ch);
    accWidth = nextWidth;
  }

  return {
    text: kept.join(''),
    exceeded,
  };
}
