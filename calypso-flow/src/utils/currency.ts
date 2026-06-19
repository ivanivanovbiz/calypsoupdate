/**
 * Currency symbol mapping
 * Maps currency codes to their symbols
 */
const CURRENCY_SYMBOLS: Record<string, string> = {
  RUB: '₽',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  CNY: '¥',
  KRW: '₩',
  TRY: '₺',
  INR: '₹',
  BRL: 'R$',
  AUD: 'A$',
  CAD: 'C$',
  CHF: 'Fr',
  MXN: '$',
  ZAR: 'R',
  AED: 'د.إ',
  SAR: '﷼',
  THB: '฿',
  PLN: 'zł',
  SEK: 'kr',
  NOK: 'kr',
  DKK: 'kr',
  CZK: 'Kč',
  HUF: 'Ft',
  UAH: '₴',
  KZT: '₸',
  UZS: 'so\'m',
  AZN: '₼',
};

/**
 * Get currency symbol by currency code
 * @param currency - Currency code (e.g., 'RUB', 'USD')
 * @returns Currency symbol or empty string if not found
 */
export const getCurrencySymbol = (currency?: string): string => {
  if (!currency) return '';
  return CURRENCY_SYMBOLS[currency.toUpperCase()] || '';
};

/**
 * Format amount with currency symbol
 * @param amount - Amount to format
 * @param currency - Currency code
 * @param position - Position of symbol ('after' or 'before')
 * @returns Formatted string with amount and currency symbol
 */
export const formatAmountWithCurrency = (
  amount: string | number,
  currency?: string,
  position: 'after' | 'before' = 'after'
): string => {
  const symbol = getCurrencySymbol(currency);
  if (!symbol) return String(amount);
  
  return position === 'after' 
    ? `${amount} ${symbol}` 
    : `${symbol}${amount}`;
};

