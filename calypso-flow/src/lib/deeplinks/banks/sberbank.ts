import type { DeeplinkPlatform } from '../helpers';
import { formatAmount, toCents } from '../helpers';

interface SberParams {
  phone: string;
  amount: string | number;
  platform: DeeplinkPlatform;
}

/**
 * Веб-фолбэк (веб-версия СберБанк Онлайн)
 */
export const SBER_WEB_FALLBACK = 'https://web1.online.sberbank.ru/transfers';

/**
 * Метод mk_tj (Таджикистан): Android — экран оплаты услуги в приложении Сбера (без подстановки суммы/реквизитов из заказа).
 */
export const SBER_MK_TJ_SERVICE_INIT_INTENT =
  'intent://ru.sberbankmobile/android-app/ru.sberbankmobile/payments/services/init?psh=p&did=1755684725085000782&cs=1963930218594#Intent;scheme=android-app;package=ru.sberbankmobile;end';

/**
 * Приоритетные схемы для iOS — порядок из gateway prepay.homes
 * bank00000000111 — CBR-формат, bank100000000111 — альтернативный
 */
const IOS_PRIORITY_SCHEMES = [
  'bank00000000111',
  'onlineios-app',
  'sberbankonline',
  'sbolonline',
  'bank100000000111',
];

/**
 * Приоритетные схемы для Android
 */
const ANDROID_PRIORITY_SCHEMES = [
  'sberbankonline',
  'sbolonline',
  'bank100000000111',
  'bank00000000111',
];

/**
 * Дополнительные iOS-схемы (привязаны к другим версиям приложения Сбера)
 */
const ADDITIONAL_SCHEMES = [
  'ios-app-smartonline',
  'budgetonline-ios',
  'app-online-ios',
  'btripsexpenses',
  'onlineappmobile',
  'assetsonline-ios',
];

// для передачи в Sber лучше всего оставлять только цифры
const normalizePhoneParam = (phone: string): string =>
  phone.replace(/[^0-9]/g, '');

const buildIosLinks = (phone: string, amount: number, isCard: boolean, isAccount: boolean): string[] => {
  const normalizedPhone = normalizePhoneParam(phone);
  const sum = Math.round(amount);
  const amountFormatted = (amount / 100).toFixed(2);

  // Для номеров счетов используем специальный формат
  if (isAccount) {
    const links: string[] = [];
    
    // Приоритетные схемы первыми
    for (const scheme of IOS_PRIORITY_SCHEMES) {
      links.push(`${scheme}://p2ptransfer?amount=${amountFormatted}&isNeedToOpenNextScreen=true&skipContactsScreen=true&to=${normalizedPhone}&type=account`);
    }
    
    // Дополнительные схемы
    for (const scheme of ADDITIONAL_SCHEMES) {
      if (scheme.includes('ios')) {
        links.push(`${scheme}://sbolonline/p2ptransfer?amount=${amountFormatted}&isNeedToOpenNextScreen=true&skipContactsScreen=true&to=${normalizedPhone}&type=account`);
      } else {
        links.push(`${scheme}://p2ptransfer?amount=${amountFormatted}&isNeedToOpenNextScreen=true&skipContactsScreen=true&to=${normalizedPhone}&type=account`);
      }
    }
    
    return Array.from(new Set(links));
  }

  // Определяем тип для диплинка (для карт и телефонов)
  const requisiteType = isCard ? 'card_number' : 'phone_number';
  const links: string[] = [];

  // Приоритетные схемы первыми - унифицированный формат
  links.push(`sberbankonline://payments/p2p?type=${requisiteType}&requisiteNumber=${normalizedPhone}&amount=${sum}`);
  links.push(`sbolonline://payments/p2p?type=${requisiteType}&requisiteNumber=${normalizedPhone}&amount=${sum}`);
  links.push(`bank100000000111://payments/p2p?type=${requisiteType}&requisiteNumber=${normalizedPhone}&amount=${sum}`);

  // Дополнительные схемы - старый формат для совместимости
  links.push(`budgetonline-ios://sbolonline/${
    isCard
      ? `p2ptransfer?amount=${sum}&isNeedToOpenNextScreen=true&skipContactsScreen=true&to=${normalizedPhone}&type=cardNumber`
      : `payments/p2p-by-phone-number?phoneNumber=${normalizedPhone}&amount=${sum}&isNeedToOpenNextScreen=true&skipContactsScreen=true`
  }`);
  links.push(`assetsonline-ios://sbolonline/${
    isCard
      ? `p2ptransfer?amount=${sum}&isNeedToOpenNextScreen=true&skipContactsScreen=true&to=${normalizedPhone}&type=cardNumber`
      : `payments/p2p-by-phone-number?phoneNumber=${normalizedPhone}&amount=${sum}&isNeedToOpenNextScreen=true&skipContactsScreen=true`
  }`);
  links.push(`ios-app-smartonline://sbolonline/${
    isCard
      ? `p2ptransfer?amount=${sum}&isNeedToOpenNextScreen=true&skipContactsScreen=true&to=${normalizedPhone}&type=cardNumber`
      : `payments/p2p-by-phone-number?phoneNumber=${normalizedPhone}&amount=${sum}&isNeedToOpenNextScreen=true&skipContactsScreen=true`
  }`);

  // Для карт добавляем дополнительную попытку как phone_number
  if (isCard) {
    links.push(`sberbankonline://payments/p2p?type=phone_number&requisiteNumber=${normalizedPhone}&amount=${sum}`);
  }

  return Array.from(new Set(links));
};

const buildAndroidLinks = (phone: string, amount: number, isCard: boolean, isAccount: boolean): string[] => {
  const normalizedPhone = normalizePhoneParam(phone);
  const amountFormatted = (amount / 100).toFixed(2);

  // Для номеров счетов используем специальный формат
  if (isAccount) {
    const links: string[] = [];
    
    // Intent схемы (основные для Android)
    links.push(`intent://ru.sberbankmobile/p2ptransfer?amount=${amountFormatted}&isNeedToOpenNextScreen=true&skipContactsScreen=true&to=${normalizedPhone}&type=account#Intent;scheme=https;end`);
    links.push(`android-app://ru.sberbankmobile/p2ptransfer?amount=${amountFormatted}&isNeedToOpenNextScreen=true&skipContactsScreen=true&to=${normalizedPhone}&type=account`);
    
    // Приоритетные схемы для фоллбэка
    for (const scheme of ANDROID_PRIORITY_SCHEMES) {
      links.push(`${scheme}://p2ptransfer?amount=${amountFormatted}&isNeedToOpenNextScreen=true&skipContactsScreen=true&to=${normalizedPhone}&type=account`);
    }
    
    return Array.from(new Set(links));
  }

  // Определяем тип для диплинка
  const requisiteType = isCard ? 'card_number' : 'phone_number';
  const links: string[] = [];

  // Intent схемы (основные для Android)
  links.push(`intent://ru.sberbankmobile/payments/p2p?type=${requisiteType}&requisiteNumber=${normalizedPhone}&isNeedToOpenNextScreen=true#Intent;scheme=https;end`);
  links.push(`android-app://ru.sberbankmobile/payments/p2p?type=${requisiteType}&requisiteNumber=${normalizedPhone}&isNeedToOpenNextScreen=true`);

  // Приоритетные схемы для фоллбэка
  for (const scheme of ANDROID_PRIORITY_SCHEMES) {
    links.push(`${scheme}://payments/p2p?type=${requisiteType}&requisiteNumber=${normalizedPhone}&isNeedToOpenNextScreen=true`);
  }

  // Для карт добавляем дополнительную попытку как phone_number
  if (isCard) {
    links.push(`intent://ru.sberbankmobile/payments/p2p?type=phone_number&requisiteNumber=${normalizedPhone}&isNeedToOpenNextScreen=true#Intent;scheme=https;end`);
    for (const scheme of ANDROID_PRIORITY_SCHEMES) {
      links.push(`${scheme}://payments/p2p?type=phone_number&requisiteNumber=${normalizedPhone}&isNeedToOpenNextScreen=true`);
    }
  }

  return Array.from(new Set(links));
};

export const buildForSber = ({ phone, amount, platform }: SberParams): string[] => {
  const cents = toCents(amount);
  const normalizedPhone = phone.replace(/[^0-9]/g, '');
  const phoneLength = normalizedPhone.length;
  
  // Определяем тип: номер счета (20 цифр), карта (16-19), телефон (остальное)
  const isAccount = phoneLength === 20;
  const isCard = phoneLength >= 16 && phoneLength <= 19 && !isAccount;

  return platform === 'ios'
    ? buildIosLinks(phone, cents, isCard, isAccount)
    : buildAndroidLinks(phone, cents, isCard, isAccount);
};

interface SberTransParams {
  phone: string;
  amount: string | number;
  platform: DeeplinkPlatform;
}

// ВАЖНО: для transfers/abroad/foreignbank в разобранном Android‑клиенте
// мы не нашли чтения phone/amount из URI, так что эти параметры почти наверняка будут проигнорированы.
// Тем не менее, можно передавать номер как requisiteNumber для единообразия.
export const buildForSberTrans = ({ phone, amount, platform }: SberTransParams): string[] => {
  const formatted = formatAmount(amount);
  const normalizedPhone = normalizePhoneParam(phone);

  const params = `?requisiteNumber=${encodeURIComponent(
    normalizedPhone,
  )}&amount=${encodeURIComponent(formatted)}`;

  const iosSchemes = [
    'onlineios-app://sbolonline/transfers/overseas',
    'onlineappmobile://sbolonline/transfers/overseas',
    'budgetonline-ios://sbolonline/transfers/overseas',
    'sbolonline://transfers/overseas',
    'ios-app-smartonline://sbolonline/transfers/overseas',
    'app-online-ios://transfers/overseas',
    'btripsexpenses://sbolonline/transfers/overseas',
    'sberbankonline://transfers/overseas',
    'bank100000000111://transfers/overseas',
  ];

  const androidSchemes = [
    'intent://ru.sberbankmobile/transfers/overseas#Intent;scheme=https;end',
    'android-app://ru.sberbankmobile/transfers/overseas',
    'intent://ru.sberbankmobile/android-app/transfers/overseas#Intent;scheme=https;end',
    'sberbankonline://transfers/overseas',
    'onlineappmobile://sbolonline/transfers/overseas',
    'onlineios-app://sbolonline/transfers/overseas',
    'budgetonline-ios://sbolonline/transfers/overseas',
    'sbolonline://transfers/overseas',
    'ios-app-smartonline://sbolonline/transfers/overseas',
    'app-online-ios://transfers/overseas',
    'btripsexpenses://sbolonline/transfers/overseas',
  ];

  const schemes = platform === 'ios' ? iosSchemes : androidSchemes;
  return schemes.map((scheme) => `${scheme}${params}`);
};