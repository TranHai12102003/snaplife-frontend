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

/**
 * Format full media URL if backend returns relative path (e.g. /uploads/images/abc.jpg)
 */
export const getFullMediaUrl = (url?: string | null): string => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) {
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
 * Format Date object or ISO string to dd/MM/yyyy in local timezone
 */
export const formatDate = (dateInput?: string | Date | null): string => {
  const date = parseServerDate(dateInput);
  if (!date) return '';
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};
