import type { DeeplinkPlatform } from '../helpers';

interface TinkoffParams {
  phone: string;
  amount: string | number;
  bankMemberId?: string;
  platform?: DeeplinkPlatform;
}

/**
 * Все схемы приложений Тинькофф (43 схемы)
 * Источник: реальные логи тестирования на Android (tbank new/events.log)
 * Порядок важен: более популярные приложения идут первыми
 */
const BASE_SCHEMES = [
  // Основные приложения (самые популярные)
  'bank100000000004',
  'tbank',
  'tinkoffbank',
  'catch',
  'freelancecase',
  'yourmoney',
  
  // Финансовые приложения
  'tfinskills',
  'tfinstudy',
  'tsplit',
  'tassets',
  'tdata',
  'wwwtdata',
  
  // Офисные и бизнес приложения
  'toffice',
  'tguard',
  'tmydocs',
  
  // Lifestyle приложения
  'clanstrix',
  'smarthome',
  'yellowt',
  'gymapp',
  'wheels',
  'tbirdst',
  'temperology',
  'logapp',
  
  // Специализированные приложения
  'invault',
  'outpharmas',
  'petraise',
  'feedaways',
  'shuttersmart',
  'goaloriented',
  'mobtrs',
  
  // Дополнительные приложения из логов
  'actorjournalt',
  'briebalancet',
  'craftanglet',
  'divevector',
  'exitkint',
  'familyrelatet',
  'framedit',
  'glossflowt',
  'greenreturnt',
  'plantu',
  'ressinside',
  'weavet',
  'youreporter',
];

const IOS_PRIORITY_SCHEMES = [
  // Для iOS сначала пробуем «чистый» tbank, затем исторические схемы
  'tbank',
  'tinkoffbank',
  'bank100000000004',
  'freelancecase',
];

/** Package T-Bank (Android). При смене в сторе — обновить. */
const TINKOFF_PACKAGE = 'com.idamob.tinkoff.android';
/** Альтернативный package (обнаружен в gateway prepay.homes) */
const TINKOFF_PACKAGE_ALT = 'ru.tinkoff.mb.payments';

/**
 * Веб-фолбэк Т-Банка
 */
export const TBANK_WEB_FALLBACK = 'https://www.tbank.ru/auth';

// Android: приоритетные схемы для intent-ссылок (в таком порядке будут пробоваться)
const ANDROID_PRIORITY_SCHEMES = [
  'tbank',
  'tinkoffbank',
  'bank100000000004',
];

const resolveSchemes = (platform?: DeeplinkPlatform): string[] => {
  if (platform === 'ios') {
    // iOS: приоритетные схемы первыми, затем остальные (нужен перебор)
    return Array.from(new Set([...IOS_PRIORITY_SCHEMES, ...BASE_SCHEMES]));
  }
  
  if (platform === 'android') {
    // Android: используем приоритетные схемы для фоллбэка
    // Intent откроет приложение напрямую, обычные схемы - фоллбэк
    return ANDROID_PRIORITY_SCHEMES;
  }
  
  // Desktop: все схемы для универсальности
  return BASE_SCHEMES;
};

/**
 * Android: Intent-ссылка для открытия приложения. Схема и package должны совпадать с приложением в сторе.
 * При некорректном открытии проверить актуальность TINKOFF_PACKAGE и формата path в документации Т-Банка.
 */
const buildAndroidLinks = (scheme: string, path: string): string[] => [
  `intent://Main/${path}#Intent;scheme=${scheme};package=${TINKOFF_PACKAGE};end`,
  `intent://Main/${path}#Intent;scheme=${scheme};package=${TINKOFF_PACKAGE_ALT};end`,
  `${scheme}://Main/${path}`,
];

const buildIosLink = (scheme: string, path: string): string =>
  `${scheme}://Main/${path}`;

/**
 * Собирает диплинки Т-Банка для перевода по карте (C2C) или по номеру телефона.
 * iOS: scheme://Main/... (tbank, bank100000000004 и др.). Android: intent с package com.idamob.tinkoff.android.
 * При смене формата URL в приложении Т-Банка диплинки могут открываться некорректно — тогда обновить path.
 */
export const buildForTinkoff = ({
  phone,
  amount,
  bankMemberId = '10076',
  platform,
}: TinkoffParams): string[] => {
  const hasLeadingPlus = phone.trim().startsWith('+');
  const normalizedPhone = phone.replace(/^\+/, '').replace(/\D/g, '');
  const isPhone = hasLeadingPlus || normalizedPhone.length < 16;
  const formattedAmount = String(amount);
  const schemes = resolveSchemes(platform);

  return schemes.flatMap((scheme) => {
    const path = isPhone
      ? `PayByMobileNumber?numberPhone=%2B${encodeURIComponent(
          normalizedPhone,
        )}&amount=${encodeURIComponent(formattedAmount)}&bankMemberId=${encodeURIComponent(
          bankMemberId,
        )}`
      : `Pay/C2C?amount=${encodeURIComponent(
          formattedAmount,
        )}&targetCardNumber=${encodeURIComponent(normalizedPhone)}`;

    if (platform === 'ios') {
      return [buildIosLink(scheme, path)];
    }

    if (platform === 'android') {
      return buildAndroidLinks(scheme, path);
    }

    // Both platforms (desktop fallback)
    return [buildIosLink(scheme, path), ...buildAndroidLinks(scheme, path)];
  });
};

/**
 * Маппинг банков-получателей на bankMemberId для Тинькофф
 */
export const TINKOFF_MEMBER_IDS: Record<string, string> = {
  agrobank: '20002',
  vtb: '10120',
  euroalliance: '20014',
  mcbank: '20033',
  tinkoff: '10086',
  eximbank: '30002',
  sber: '30001',
  jusan: '20003',
  humo: '10025',
  ipak_yuli: '20001',
  aloqabank: '20012',
  anorbank: '20026',
  asakabank: '20005',
  asia_alliance_bank: '20014',
  ipoteka_bank: '20004',
  turon_bank: '20003',
  xalq_banki: '20009',
  'alif-bank': '10003',
  dcitybank: '10002',
  eskhata: '10005',
  amra: '10076',
  vasl: '10094',
  spitamenbank: '10037',
  amonat: '10086',
  alif: '10003',
  universal: '20025',
  amobile: '10092',
  'kapital-bank': '20021',
  'uzum-bank': '20033',
  'tbc-bank': '20020',
  ziraatbank: '20024',
  'garant-bank': '20029',
  'poytaxt-bank': '20016',
  'madad-invest-bank': '20028',
  'apex-bank': '20035',
  'smart-bank': '20034',
  'hayot-bank': '20036',
  'yangi-bank': '20037',
  'avo-bank': '20023',
  octobank: '20038',
  octobankc: '20038',
};

/**
 * Определяет bankMemberId для Тинькофф по коду банка-получателя
 */
export const resolveTinkoffMemberId = (
  orderBankCode?: string,
  fallback?: string
): string => {
  const key = orderBankCode?.toLowerCase().trim() ?? '';

  if (key) {
    // Точное совпадение
    if (TINKOFF_MEMBER_IDS[key]) {
      return TINKOFF_MEMBER_IDS[key];
    }
    // Частичное совпадение
    for (const [bankKey, memberId] of Object.entries(TINKOFF_MEMBER_IDS)) {
      if (key.includes(bankKey) || bankKey.includes(key)) {
        return memberId;
      }
    }
  }

  return fallback || '10076';
};
