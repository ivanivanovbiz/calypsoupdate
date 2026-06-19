/**
 * Централизованная конфигурация банков для диплинков
 *
 * Для добавления нового банка:
 * 1. Добавить BankId в тип
 * 2. Добавить конфигурацию в BANK_CONFIGS
 * 3. Если нужны специфичные диплинки — создать файл в banks/
 */

import type { DeeplinkPlatform } from './types';

/**
 * Тип реквизита
 */
export type RequisiteType =
  | 'phone'           // Номер телефона (10-15 цифр: RU, TJ, UZ, KZ и др.)
  | 'card_ru'         // Карта РФ (16 цифр)
  | 'card_tj'         // Карта Таджикистан
  | 'card_uz'         // Карта Узбекистан
  | 'account_st'      // Счёт в формате ST0001x (Альфа/ОТП QR)
  | 'qr_emv'          // EMV QR-код (начинается с 000201)
  | 'account'         // Обычный счёт (20 цифр)
  | 'upi'             // UPI ID (содержит @)
  | 'url'             // URL ссылка
  | 'image'           // URL картинки
  | 'unknown';

/**
 * Идентификаторы банков
 */
export type BankId =
  | 'alfa'
  | 'sber'
  | 'tinkoff'
  | 'vtb'
  | 'gazprom'
  | 'raiffeisen';

/**
 * Конфигурация приложения банка
 */
export interface BankAppConfig {
  /** Схема диплинка (например: 'alfabank', 'sberbankonline') */
  scheme: string;
  /** Название для UI */
  name: string;
  /** Android package (если отличается от схемы) */
  androidPackage?: string;
  /** Приоритет для iOS (меньше = выше) */
  iosPriority?: number;
}

/**
 * Конфигурация банка
 */
export interface BankConfig {
  /** Уникальный идентификатор */
  id: BankId;
  /** Название для UI */
  displayName: string;
  /** Путь к логотипу */
  logo?: string;
  /** Цвет бренда (CSS) */
  brandColor?: string;

  /** Типы реквизитов, для которых поддерживается диплинк */
  supportedRequisites: RequisiteType[];

  /** Приложения банка */
  apps: BankAppConfig[];

  /** Веб-fallback URL (функция, принимающая реквизиты) */
  webFallback?: (address: string, amount: string) => string | null;

  /** Функция генерации диплинков (если не стандартная) */
  buildDeeplinks?: (params: {
    address: string;
    amount: string;
    requisiteType: RequisiteType;
    platform?: DeeplinkPlatform;
    bankMemberId?: string;
  }) => string[];

  /** Коды банка для матчинга (bankCode, bankName) */
  matchCodes: string[];

  /** Коды методов, которые активируют этот банк */
  methodHints?: string[];
}

/**
 * Определяет тип реквизита по строке
 */
export const detectRequisiteType = (address: string): RequisiteType => {
  if (!address || typeof address !== 'string') {
    return 'unknown';
  }

  const trimmed = address.trim();

  // URL картинки
  if (/\.(png|jpg|jpeg|gif|webp|svg)(\?|$)/i.test(trimmed)) {
    return 'image';
  }

  // URL
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return 'url';
  }

  // Формат ST0001x (Альфа, ОТП и др.)
  if (trimmed.startsWith('ST0001')) {
    return 'account_st';
  }

  // EMV QR-код (стандартный формат, используется многими банками)
  if (trimmed.startsWith('000201')) {
    return 'qr_emv';
  }

  // UPI (содержит @)
  if (trimmed.includes('@')) {
    return 'upi';
  }

  // Только цифры
  const digitsOnly = trimmed.replace(/\D/g, '');

  // Телефон (10-15 цифр: RU 11, TJ 12, UZ 12, KZ 11 и др.)
  if (digitsOnly.length >= 10 && digitsOnly.length <= 15) {
    return 'phone';
  }

  // Карта (16-19 цифр)
  if (digitsOnly.length >= 16 && digitsOnly.length <= 19) {
    return 'card_ru';
  }

  // Счёт (20 цифр)
  if (digitsOnly.length === 20) {
    return 'account';
  }

  return 'unknown';
};

/**
 * Конфигурации банков
 */
export const BANK_CONFIGS: Record<BankId, BankConfig> = {
  alfa: {
    id: 'alfa',
    displayName: 'Альфа-Банк',
    logo: '/assets/banks/alfabank.svg',
    brandColor: '#EF3124',
    supportedRequisites: ['account_st', 'phone'], // ST0001x QR и номер телефона
    apps: [
      { scheme: 'alfabank', name: 'Альфа-Банк', androidPackage: 'ru.alfabank.mobile.android' },
      { scheme: 'kittycash', name: 'KittyCash' },
      { scheme: 'splitactivities', name: 'Split' },
      { scheme: 'triptally', name: 'TripTally' },
      { scheme: 'cashline', name: 'CashLine' },
      { scheme: 'assistmekz', name: 'AssistMe KZ' },
      { scheme: 'smartfinancementor', name: 'Smart Finance' },
    ],
    webFallback: (address) => {
      // ST0001x — QR страница
      if (address.startsWith('ST0001')) {
        return `https://web.alfabank.ru/payments/qr-reader-navigator?payload=${encodeURIComponent(address)}`;
      }
      // Телефон — страница платежей
      const digits = address.replace(/\D/g, '');
      if (digits.length >= 10 && digits.length <= 11) {
        return `https://alfabank.ru/payments/?phone=${encodeURIComponent(digits)}`;
      }
      return null;
    },
    matchCodes: ['alfa', 'alfabank', 'ru_alfabank', 'альфа'],
  },

  sber: {
    id: 'sber',
    displayName: 'Сбербанк',
    logo: '/assets/banks/sber_pay.svg',
    brandColor: '#21A038',
    supportedRequisites: ['phone', 'card_ru', 'account'],
    apps: [
      { scheme: 'bank00000000111', name: 'СберБанк (CBR)', androidPackage: 'ru.sberbankmobile', iosPriority: 1 },
      { scheme: 'onlineios-app', name: 'СберБанк Online iOS', iosPriority: 2 },
      { scheme: 'sberbankonline', name: 'СберБанк Онлайн', androidPackage: 'ru.sberbankmobile', iosPriority: 3 },
      { scheme: 'sbolonline', name: 'СБОЛ', androidPackage: 'ru.sberbankmobile', iosPriority: 4 },
      { scheme: 'bank100000000111', name: 'СберБанк (alt)', androidPackage: 'ru.sberbankmobile', iosPriority: 5 },
      { scheme: 'ios-app-smartonline', name: 'Сбер Умный' },
      { scheme: 'budgetonline-ios', name: 'Сбер Бюджет' },
      { scheme: 'app-online-ios', name: 'Сбер Активы' },
      { scheme: 'btripsexpenses', name: 'Сбер Командировки' },
      { scheme: 'onlineappmobile', name: 'СберБанк Mobile' },
      { scheme: 'assetsonline-ios', name: 'Сбер Assets' },
    ],
    webFallback: () => 'https://web1.online.sberbank.ru/transfers',
    matchCodes: ['sber', 'sberbank', 'ru_sberbank', 'ru_sberbank_trans', 'sbol', 'сбербанк'],
    methodHints: ['sberbank', 'sber', 'sbol', 'spay'],
  },

  tinkoff: {
    id: 'tinkoff',
    displayName: 'Т-Банк',
    logo: '/assets/banks/t_pay.svg',
    brandColor: '#FFDD2D',
    supportedRequisites: ['phone', 'card_ru'],
    apps: [
      { scheme: 'bank100000000004', name: 'Т-Банк', androidPackage: 'com.idamob.tinkoff.android', iosPriority: 1 },
      { scheme: 'tbank', name: 'Т-Банк', iosPriority: 2 },
      { scheme: 'tinkoffbank', name: 'Тинькофф', iosPriority: 3 },
      // Альтернативные схемы для перебора
      { scheme: 'catch', name: 'Catch' },
      { scheme: 'clanstrix', name: 'Clanstrix' },
      { scheme: 'tofficewheels', name: 'Office Wheels' },
      { scheme: 'smarthome', name: 'Smart Home' },
      { scheme: 'tassets', name: 'T-Assets' },
      { scheme: 'yellowt', name: 'Yellow T' },
      { scheme: 'outpharmas', name: 'Outpharmas' },
      { scheme: 'logapp', name: 'LogApp' },
      { scheme: 'temperology', name: 'Temperology' },
      { scheme: 'gymapp', name: 'Gym App' },
      { scheme: 'invault', name: 'InVault' },
      { scheme: 'tsplit', name: 'T-Split' },
      { scheme: 'yourmoney', name: 'Your Money' },
      { scheme: 'tdata', name: 'T-Data' },
      { scheme: 'tfinskills', name: 'T-FinSkills' },
      { scheme: 'freelancecase', name: 'Freelance Case', iosPriority: 4 },
      { scheme: 'petraise', name: 'PetRaise' },
      { scheme: 'feedaways', name: 'Feedaways' },
      { scheme: 'shuttersmart', name: 'ShutterSmart' },
      { scheme: 'goaloriented', name: 'Goal Oriented' },
      { scheme: 'tfinstudy', name: 'T-FinStudy' },
      { scheme: 'mobtrs', name: 'MobTRS' },
      { scheme: 'tmydocs', name: 'T-MyDocs' },
      { scheme: 'tguard', name: 'T-Guard' },
      { scheme: 'wheels', name: 'Wheels' },
      { scheme: 'towncenter', name: 'Town Center' },
      { scheme: 'tbirdst', name: 'T-Birds' },
    ],
    webFallback: () => 'https://www.tbank.ru/auth',
    matchCodes: ['tinkoff', 'tbank', 'ru_tinkoff', 'tinkoffbank', 'т-банк', 'тинькофф'],
    methodHints: ['tinkoffbank', 'tinkoff', 'tbank'],
  },

  vtb: {
    id: 'vtb',
    displayName: 'ВТБ',
    logo: '/assets/banks/vtb_pay.svg',
    brandColor: '#009FDF',
    supportedRequisites: ['phone'],
    apps: [
      { scheme: 'vtb', name: 'ВТБ Онлайн' },
    ],
    webFallback: (address) => {
      const phone = address.replace(/\D/g, '');
      return `https://online.vtb.ru/i/ppl/${phone}`;
    },
    matchCodes: ['vtb', 'ru_vtb', 'втб'],
    methodHints: ['vtbbank', 'vtb'],
  },

  gazprom: {
    id: 'gazprom',
    displayName: 'Газпромбанк',
    logo: '/assets/banks/gazprom.svg',
    brandColor: '#0066B3',
    supportedRequisites: [], // Пока нет диплинков
    apps: [],
    matchCodes: ['gazprom', 'gazprombank', 'газпромбанк'],
  },

  raiffeisen: {
    id: 'raiffeisen',
    displayName: 'Райффайзен',
    logo: '/assets/banks/raiffeisen.svg',
    brandColor: '#FFE600',
    supportedRequisites: [], // Пока нет диплинков
    apps: [],
    matchCodes: ['raiffeisen', 'raiff', 'райффайзен'],
  },
};

/**
 * Находит банк по коду или названию
 */
export const findBankByCode = (code?: string, name?: string): BankConfig | undefined => {
  if (!code && !name) return undefined;

  const searchTerms = [
    code?.toLowerCase().trim(),
    name?.toLowerCase().trim(),
  ].filter(Boolean) as string[];

  for (const config of Object.values(BANK_CONFIGS)) {
    for (const term of searchTerms) {
      if (config.matchCodes.some(c => c.toLowerCase() === term || term.includes(c.toLowerCase()))) {
        return config;
      }
    }
  }

  return undefined;
};

/**
 * Находит банк по методу
 */
export const findBankByMethod = (method?: string, methodCode?: string): BankConfig | undefined => {
  if (!method && !methodCode) return undefined;

  const searchTerm = (methodCode || method || '').toLowerCase();

  for (const config of Object.values(BANK_CONFIGS)) {
    if (config.methodHints?.some(hint => searchTerm.includes(hint))) {
      return config;
    }
  }

  return undefined;
};

/**
 * Проверяет, поддерживает ли банк диплинк для данного типа реквизита
 */
export const bankSupportsRequisite = (
  bankId: BankId,
  requisiteType: RequisiteType
): boolean => {
  const config = BANK_CONFIGS[bankId];
  if (!config) return false;
  return config.supportedRequisites.includes(requisiteType);
};

/**
 * Проверяет, нужно ли показывать диплинк для данной комбинации банк + реквизит
 */
export const shouldShowDeeplink = (
  bankCode?: string,
  bankName?: string,
  address?: string,
  senderBank?: string,
  method?: string,
  methodCode?: string
): { show: boolean; bankConfig?: BankConfig; requisiteType: RequisiteType } => {
  if (!address) {
    return { show: false, requisiteType: 'unknown' };
  }

  const requisiteType = detectRequisiteType(address);

  // URL (не картинка) — редирект, не показываем диплинк
  if (requisiteType === 'url') {
    return { show: false, requisiteType };
  }

  // Картинка — показываем картинку, не диплинк
  if (requisiteType === 'image') {
    return { show: false, requisiteType };
  }

  // EMV QR-код — отображается как QR с кнопкой скачать, диплинк не нужен
  if (requisiteType === 'qr_emv') {
    return { show: false, requisiteType };
  }

  // Ищем банк по senderBank или method
  let bankConfig = findBankByCode(senderBank);
  if (!bankConfig) {
    bankConfig = findBankByMethod(method, methodCode);
  }

  // Для Альфа проверяем по bankCode/bankName получателя
  const recipientBank = findBankByCode(bankCode, bankName);
  if (recipientBank?.id === 'alfa') {
    // Альфа показывает диплинк для ST0001x и телефона
    const alfaSupported = requisiteType === 'account_st' || requisiteType === 'phone';
    return {
      show: alfaSupported,
      bankConfig: recipientBank,
      requisiteType,
    };
  }

  // Для остальных банков проверяем поддержку типа реквизита
  if (bankConfig && bankConfig.supportedRequisites.includes(requisiteType)) {
    return { show: true, bankConfig, requisiteType };
  }

  return { show: false, bankConfig, requisiteType };
};

/**
 * Получает все банки
 */
export const getAllBanks = (): BankConfig[] => Object.values(BANK_CONFIGS);

/**
 * Получает банк по ID
 */
export const getBankById = (id: BankId): BankConfig | undefined => BANK_CONFIGS[id];
