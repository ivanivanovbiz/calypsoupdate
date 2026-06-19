export type DeeplinkPlatform = 'ios' | 'android';
export type ClientPlatform = 'ios' | 'android' | 'desktop';

type AmountInput = number | string;

const normalizeAmountInput = (amount: AmountInput): number => {
  if (typeof amount === 'number') {
    return amount;
  }
  const sanitized = String(amount).replace(',', '.').replace(/[^\d.]/g, '');
  const parsed = parseFloat(sanitized);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const normaliseAccount = (value: string | number): string => {
  const clear = String(value).replace(/[^0-9]/g, '');
  if (clear.startsWith('8') && clear.length === 11) {
    return `7${clear.slice(1)}`;
  }
  return clear;
};

export const normalizePhone = (value: string | number): string => normaliseAccount(value);

export const toCents = (amount: AmountInput): number => {
  const numeric = normalizeAmountInput(amount);
  return Math.round(numeric * 100);
};

export const formatAmount = (amount: AmountInput): string => {
  const numeric = normalizeAmountInput(amount);
  return numeric.toFixed(2);
};

/**
 * Определяет платформу для диплинков (без desktop)
 */
export const detectPlatform = (): DeeplinkPlatform => {
  if (typeof navigator === 'undefined') {
    return 'android';
  }
  return /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'ios' : 'android';
};

/**
 * Определяет платформу клиента (включая desktop)
 */
export const detectClientPlatform = (): ClientPlatform => {
  if (typeof navigator === 'undefined') {
    return 'android';
  }
  if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) {
    return 'ios';
  }
  if (/Android/i.test(navigator.userAgent)) {
    return 'android';
  }
  return 'desktop';
};

/**
 * Проверяет, является ли URL ссылкой на изображение
 */
export const isImageUrl = (url: string): boolean => {
  if (!url) return false;
  return /\.(png|jpg|jpeg|gif|webp|svg)(\?|$)/i.test(url);
};

