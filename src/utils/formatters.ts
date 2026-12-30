import { API_CONFIG } from '../constants/config';

/**
 * Format currency to Vietnamese standard or specified currency
 * e.g., 50000 -> 50.000 ₫
 */
export const formatCurrency = (amount?: number | null, currency: string = 'VND'): string => {
  if (amount === undefined || amount === null || Number.isNaN(amount)) return '0 ₫';

  if (currency === 'VND') {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(amount);
  }

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency,
  }).format(amount);
};

/**
 * Compact VND format for calendars & bar charts
 * e.g., 85000 -> 85k, 1250000 -> 1.3tr
 */
export const formatCompactCurrency = (amount?: number | null): string => {
  if (!amount || amount <= 0) return '0';
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    return `${millions % 1 === 0 ? millions.toFixed(0) : millions.toFixed(1)}tr`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}k`;
  }
  return `${Math.round(amount)}`;
};

/**
 * Format raw numeric string with Vietnamese thousand separators while typing
 * e.g., "45000" -> "45.000"
 */
export const formatNumericInput = (raw: string): string => {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('vi-VN');
};

export type MediaImageVariant = 'feed' | 'thumb' | 'avatar' | 'full';

const CLOUDINARY_IMAGE_UPLOAD_MARKER = '/image/upload/';
const CLOUDINARY_VERSION_PREFIX_REGEX = /^v\d+\//;

const CLOUDINARY_VARIANT_TRANSFORMS: Record<MediaImageVariant, string> = {
  feed: 'f_auto,q_auto:good,w_900,c_limit',
  thumb: 'f_auto,q_auto:eco,w_360,c_limit',
  avatar: 'f_auto,q_auto:eco,w_180,h_180,c_fill,g_face',
  full: 'f_auto,q_auto:good,w_1440,c_limit',
};

const optimizeCloudinaryImageUrl = (url: string, variant: MediaImageVariant): string => {
  if (!url.includes('res.cloudinary.com')) {
    return url;
  }
  const markerIndex = url.indexOf(CLOUDINARY_IMAGE_UPLOAD_MARKER);
  if (markerIndex < 0) {
    return url;
  }

  const afterMarkerIndex = markerIndex + CLOUDINARY_IMAGE_UPLOAD_MARKER.length;
  const suffix = url.slice(afterMarkerIndex);
  // Only inject transform when URL points directly to a versioned asset (no existing transform)
  if (!CLOUDINARY_VERSION_PREFIX_REGEX.test(suffix)) {
    return url;
  }

  const transform = CLOUDINARY_VARIANT_TRANSFORMS[variant];
  return `${url.slice(0, afterMarkerIndex)}${transform}/${suffix}`;
};

/**
 * Format full media URL and automatically apply Cloudinary WebP/AVIF delivery optimization
 * so Feed, thumbnails, and avatars load 3-5x faster on mobile networks.
 */
export const getFullMediaUrl = (
  url?: string | null,
  variant: MediaImageVariant = 'feed'
): string => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return optimizeCloudinaryImageUrl(url, variant);
  }
  if (url.startsWith('file://') || url.startsWith('content://') || url.startsWith('data:')) {
    return url;
  }
  const baseUrl = API_CONFIG.BASE_URL.replace(/\/$/, '');
  const relativePath = url.startsWith('/') ? url : `/${url}`;
  return `${baseUrl}${relativePath}`;
};

const ISO_NO_TZ_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/;

/**
 * Parse a backend timestamp safely as UTC when the server omits the trailing 'Z'
 * (common with SQL Server datetime2 -> DateTimeKind.Unspecified).
 */
export const parseServerDate = (dateInput?: string | Date | null): Date | null => {
  if (!dateInput) return null;
  if (dateInput instanceof Date) return dateInput;

  const trimmed = dateInput.trim();
  const normalized = ISO_NO_TZ_REGEX.test(trimmed) ? `${trimmed}Z` : trimmed;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * Format relative time for posts/comments (e.g., "5 phút trước", "2 giờ trước")
 */
export const formatRelativeTime = (dateStr?: string | null): string => {
  const date = parseServerDate(dateStr);
  if (!date) return '';
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffInSeconds < 60) return 'Vừa xong';
  const diffInMinutes = Math.floor(diffInSeconds / 60);
  if (diffInMinutes < 60) return `${diffInMinutes} phút trước`;
  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) return `${diffInHours} giờ trước`;
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays < 7) return `${diffInDays} ngày trước`;

  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

/**
 * Safely parse a backend DateOnly ("YYYY-MM-DD") or ISO date string into local calendar parts
 * without UTC-midnight timezone day shifts.
 */
export const parseDateOnlyParts = (
  raw?: string | null
): { year: number; month: number; day: number } | null => {
  if (!raw) return null;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw.trim());
  if (isoMatch) {
    return {
      year: Number(isoMatch[1]),
      month: Number(isoMatch[2]),
      day: Number(isoMatch[3]),
    };
  }
  const parsed = parseServerDate(raw);
  if (!parsed) return null;
  return {
    year: parsed.getFullYear(),
    month: parsed.getMonth() + 1,
    day: parsed.getDate(),
  };
};

/**
 * Format Date object or ISO string to dd/MM/yyyy in local timezone
 */
export const formatDate = (dateInput?: string | Date | null): string => {
  const date = parseServerDate(dateInput);
  if (!date) return '';
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};
