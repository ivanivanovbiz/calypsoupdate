/**
 * UI-константы для компонентов диплинков
 */

import type { SenderVariant } from './types';

/**
 * Отображаемые названия банков
 */
export const DISPLAY_NAME_BY_VARIANT: Record<SenderVariant, string> = {
  sber: 'Сбербанк',
  tinkoff: 'T-Pay',
  vtb: 'VTB Pay',
  alfa: 'Альфа-Банк',
  otp: 'ОТП Банк',
  mercadopago: 'Mercado Pago',
};

/**
 * Пути к логотипам банков (белые версии для кнопок)
 */
export const LOGO_BY_VARIANT: Record<SenderVariant, string> = {
  sber: '/assets/banks/sber_pay.svg',
  tinkoff: '/assets/banks/t_pay.svg',
  vtb: '/assets/banks/vtb_pay.svg',
  alfa: '/assets/banks/alfabank_mark_white.svg',
  otp: '/assets/banks/alfabank_white.svg',
  mercadopago: '/assets/banks/mercadopago.svg',
};
