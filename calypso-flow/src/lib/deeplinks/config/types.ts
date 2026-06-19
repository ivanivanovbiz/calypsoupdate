/**
 * Типы для системы диплинков
 */

export type BankCode =
  | 'ru_tinkoff'
  | 'ru_vtb'
  | 'ru_sberbank'
  | 'ru_sberbank_trans'
  | 'ru_alfabank'
  | 'ar_mercadopago';

export type SenderVariant = 'sber' | 'tinkoff' | 'vtb' | 'alfa' | 'otp' | 'mercadopago';

export enum DeeplinkType {
  PHONE = 'phone',
  ACCOUNT = 'account',
  CARD_RU = 'card_ru',
  CARD_TJ = 'card_tj',
  CARD_UZ = 'card_uz',
}

export type DeeplinkPlatform = 'ios' | 'android';
export type ClientPlatform = 'ios' | 'android' | 'desktop';
