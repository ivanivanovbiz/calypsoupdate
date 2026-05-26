/**
 * Утилита для сохранения и получения предпочитаемой схемы диплинка
 * Сохраняет в cookies схему приложения, которое успешно открылось
 */

const COOKIE_NAME_TINKOFF = 'preferred_deeplink_tinkoff';
const COOKIE_NAME_ALFA = 'preferred_deeplink_alfa';
const COOKIE_MAX_AGE = 365 * 24 * 60 * 60; // 1 год в секундах

type BankType = 'tinkoff' | 'alfa';

const getCookieName = (bank: BankType): string => {
  return bank === 'tinkoff' ? COOKIE_NAME_TINKOFF : COOKIE_NAME_ALFA;
};

/**
 * Извлекает схему из URL диплинка
 * Например: "tbank://Main/..." → "tbank"
 */
export const extractSchemeFromUrl = (url: string): string | null => {
  const match = url.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//);
  return match ? match[1] : null;
};

/**
 * Сохраняет предпочитаемую схему в cookies
 */
export const savePreferredScheme = (bank: BankType, scheme: string): void => {
  if (typeof document === 'undefined') return;
  
  const cookieName = getCookieName(bank);
  document.cookie = `${cookieName}=${encodeURIComponent(scheme)}; max-age=${COOKIE_MAX_AGE}; path=/; SameSite=Lax`;
};

/**
 * Получает сохранённую предпочитаемую схему из cookies
 */
export const getPreferredScheme = (bank: BankType): string | null => {
  if (typeof document === 'undefined') return null;
  
  const cookieName = getCookieName(bank);
  const cookies = document.cookie.split(';');
  
  for (const cookie of cookies) {
    const [name, value] = cookie.trim().split('=');
    if (name === cookieName && value) {
      return decodeURIComponent(value);
    }
  }
  
  return null;
};

/**
 * Переупорядочивает список диплинков, ставя предпочитаемую схему первой
 */
export const reorderByPreferredScheme = (
  deeplinks: string[],
  bank: BankType
): string[] => {
  const preferredScheme = getPreferredScheme(bank);
  if (!preferredScheme || deeplinks.length === 0) {
    return deeplinks;
  }
  
  // Находим диплинки с предпочитаемой схемой
  const preferred: string[] = [];
  const rest: string[] = [];
  
  for (const link of deeplinks) {
    const scheme = extractSchemeFromUrl(link);
    if (scheme === preferredScheme) {
      preferred.push(link);
    } else {
      rest.push(link);
    }
  }
  
  return [...preferred, ...rest];
};

/**
 * Сохраняет успешную схему из URL диплинка
 */
export const saveSuccessfulDeeplink = (bank: BankType, url: string): void => {
  const scheme = extractSchemeFromUrl(url);
  if (scheme) {
    savePreferredScheme(bank, scheme);
  }
};

