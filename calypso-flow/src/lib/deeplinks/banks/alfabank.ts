/**
 * Генерация диплинков для Альфа-Банка и связанных приложений
 *
 * Телефон: Android — alfabank:///dashboard/webFeature?url=... (основной), alfabank://webFeature?url=... (запас);
 * iOS — alfabank:///dashboard/webFeature?url=..., cashline:///dashboard/webFeature?url=...
 * (внутренний HTTPS — web.alfabank.ru/transfers/phone-foreign)
 *
 * Регрессии и ручные проверки по этому потоку ведём на Android (Chrome / in-app WebView): порядок ссылок и query под него.
 */

import type { DeeplinkPlatform } from '../helpers';

export interface AlfaAppScheme {
  scheme: string;
  name: string;
  bgClass: string;
}

/**
 * Список приложений Альфа-Банка с метаданными для UI
 * alfabank первый — основное приложение
 * Обновлено: 2026-01-25 на основе реальных логов тестирования
 */
export const ALFA_APP_SCHEMES: AlfaAppScheme[] = [
  { scheme: 'alfabank', name: 'Альфа-Банк', bgClass: 'bg-[#EF3124] hover:bg-[#d42b1f]' },
  { scheme: 'bank100000000008', name: 'Альфа-Банк (ID)', bgClass: 'bg-[#EF3124] hover:bg-[#d42b1f]' },
  { scheme: 'kittycash', name: 'KittyCash', bgClass: 'bg-[#E91E63] hover:bg-[#d81b60]' },
  { scheme: 'splitactivities', name: 'Split', bgClass: 'bg-[#4CAF50] hover:bg-[#43a047]' },
  { scheme: 'triptally', name: 'TripTally', bgClass: 'bg-[#2196F3] hover:bg-[#1e88e5]' },
  { scheme: 'cashline', name: 'CashLine', bgClass: 'bg-[#9C27B0] hover:bg-[#8e24aa]' },
  { scheme: 'assistmekz', name: 'AssistMe KZ', bgClass: 'bg-[#FF9800] hover:bg-[#fb8c00]' },
  { scheme: 'smartfinancementor', name: 'Smart Finance', bgClass: 'bg-[#00BCD4] hover:bg-[#00acc1]' },
  { scheme: 'alfoto', name: 'Alfoto', bgClass: 'bg-[#607D8B] hover:bg-[#546e7a]' },
  { scheme: 'aweassist', name: 'AweAssist', bgClass: 'bg-[#795548] hover:bg-[#6d4c41]' },
  { scheme: 'aconcierge', name: 'AConcierge', bgClass: 'bg-[#3F51B5] hover:bg-[#3949ab]' },
  { scheme: 'a-interior', name: 'A-Interior', bgClass: 'bg-[#009688] hover:bg-[#00897b]' },
];

const ALFA_APPS = ALFA_APP_SCHEMES.map(app => app.scheme);

interface AlfaParams {
  qrPayload: string; // Строка для QR кода (ST0001x|Name=...|PersonalAcc=...|...|Sum=...|Purpose=...)
  amount: string | number;
}

/**
 * Парсит строку реквизитов и добавляет Sum перед Purpose
 * @param address - строка вида ST0001x|Name=...|PersonalAcc=...|...|Purpose=...
 * @param amount - сумма (строка или число, например "5000.00" или 5000.00)
 * @returns строка с добавленным Sum перед Purpose
 */
export const parseAndAddSum = (address: string, amount: string | number): string => {
  // Конвертируем amount в копейки (строку)
  const amountNum = typeof amount === 'string' ? parseFloat(amount.replace(/[^\d.]/g, '')) : amount;
  const sumInKopecks = Math.round(amountNum * 100).toString();

  // Разбиваем строку на части по |
  const parts = address.split('|');

  // Проверяем, есть ли уже Sum в строке
  const sumIndex = parts.findIndex(part => part.startsWith('Sum='));
  if (sumIndex !== -1) {
    // Если Sum уже есть, заменяем его
    parts[sumIndex] = `Sum=${sumInKopecks}`;
    return parts.join('|');
  }

  // Находим индекс Purpose
  const purposeIndex = parts.findIndex(part => part.startsWith('Purpose='));

  if (purposeIndex === -1) {
    // Если Purpose не найден, добавляем Sum в конец
    return `${address}|Sum=${sumInKopecks}`;
  }

  // Вставляем Sum перед Purpose
  const beforePurpose = parts.slice(0, purposeIndex);
  const purpose = parts[purposeIndex];
  const afterPurpose = parts.slice(purposeIndex + 1);

  return [...beforePurpose, `Sum=${sumInKopecks}`, purpose, ...afterPurpose].join('|');
};

/**
 * Генерирует URL для веб-версии Альфа-Онлайн (одинарное кодирование)
 * Формат: https://web.alfabank.ru/payments/qr-reader-navigator?payload={encoded_payload}
 */
export const buildAlfaWebUrl = (payload: string): string => {
  return `https://web.alfabank.ru/payments/qr-reader-navigator?payload=${encodeURIComponent(payload)}`;
};


/**
 * Кодирование URL для диплинка (стандартное — 1 раз)
 * payload закодирован 1 раз в webUrl + webUrl закодирован 1 раз = 2 раза итого
 */
const encodeForDeeplink = (url: string): string => {
  return encodeURIComponent(url);
};

/**
 * Генерирует диплинки для всех приложений Альфа-Банка
 */
export const buildForAlfa = ({ qrPayload, amount }: AlfaParams): string[] => {
  // Добавляем Sum в payload
  const payloadWithSum = parseAndAddSum(qrPayload, amount);

  // Строим URL для веб-версии (payload закодирован 1 раз)
  const webUrl = buildAlfaWebUrl(payloadWithSum);

  // Кодируем URL для диплинка (итого payload закодирован 2 раза)
  const encodedUrl = encodeForDeeplink(webUrl);

  return ALFA_APPS.map(app =>
    `${app}://web_feature?type=familyBranchMap&url=${encodedUrl}`
  );
};

export interface AlfaDeepLink extends AlfaAppScheme {
  url: string;
}

/**
 * Генерирует диплинки с метаданными для UI (название, цвет кнопки)
 */
export const buildForAlfaWithMeta = ({ qrPayload, amount }: AlfaParams): AlfaDeepLink[] => {
  const payloadWithSum = parseAndAddSum(qrPayload, amount);
  const webUrl = buildAlfaWebUrl(payloadWithSum);
  const encodedUrl = encodeForDeeplink(webUrl);

  return ALFA_APP_SCHEMES.map(app => ({
    ...app,
    url: `${app.scheme}://web_feature?type=familyBranchMap&url=${encodedUrl}`,
  }));
};

/**
 * Проверяет, является ли строка реквизитами формата ST0001x (ST00011, ST00012 и т.д.).
 * Последняя цифра не проверяется — общий префикс ST0001 для Альфа-Банка и ОТП.
 */
export const isAlfaRequisites = (address: string): boolean => {
  if (!address || typeof address !== 'string') {
    return false;
  }
  const trimmed = address.trim();
  return trimmed.startsWith('ST0001');
};

/**
 * Проверяет, является ли банк Альфа-Банком по коду или названию
 */
export const isAlfaBank = (bankCode?: string, bankName?: string): boolean => {
  if (!bankCode && !bankName) {
    return false;
  }

  const code = bankCode?.toLowerCase().trim() || '';
  const name = bankName?.toLowerCase().trim() || '';

  return (
    code === 'alfabank' ||
    code === 'alfa' ||
    code === 'ru_alfabank' ||
    name.includes('альфа') ||
    name.includes('alfa') ||
    name.includes('alfabank')
  );
};

/** Дефолт для UZ (как в рабочем диплинке), если API не прислал quickBankId */
export const ALFA_DEFAULT_UZ_QUICK_BANK_ID =
  'C8200_0_-796865321_AMobile_263211_tpsbrphone';

/** quickBankId: API (senderBankMemberId) или маппинг по банку получателя */
export const ALFA_QUICK_BANK_IDS: Record<string, string> = {
  amobile: ALFA_DEFAULT_UZ_QUICK_BANK_ID,
};

export const resolveAlfaQuickBankId = (
  orderBankCode?: string,
  fallback?: string
): string | undefined => {
  const api = fallback?.trim();
  if (api) return api;
  const key = orderBankCode?.toLowerCase().trim() ?? '';
  if (key && ALFA_QUICK_BANK_IDS[key]) return ALFA_QUICK_BANK_IDS[key];
  for (const [k, v] of Object.entries(ALFA_QUICK_BANK_IDS)) {
    if (key.includes(k) || k.includes(key)) return v;
  }
  return undefined;
};

const inferCountry = (digits: string): string => {
  if (digits.startsWith('998')) return 'UZ';
  if (digits.startsWith('992')) return 'TJ';
  if (digits.startsWith('996')) return 'KG';
  if (digits.startsWith('7') && digits.length === 11) return 'RU';
  if (digits.startsWith('375')) return 'BY';
  if (digits.startsWith('380')) return 'UA';
  return 'RU';
};

const digitsOnly = (phone: string): string => {
  let d = phone.replace(/\D/g, '');
  if (d.startsWith('8') && d.length === 11) d = '7' + d.slice(1);
  if (d.length === 10 && d.startsWith('9')) d = '7' + d;
  return d;
};

export const isPhoneNumber = (address: string): boolean => {
  const d = address.replace(/\D/g, '');
  return d.length >= 10 && d.length <= 15;
};

type PhoneWebOpts = {
  quickBankId?: string;
};

/**
 * HTTPS для обёртки webFeature (порядок полей как в рабочем H2CPay / ручном диплинке).
 * Сумму в query не передаём: клиент Альфы её из URL не подставляет в экран перевода.
 */
export const buildAlfaPhoneWebUrl = (phone: string, opts?: PhoneWebOpts): string => {
  const digits = digitsOnly(phone);
  const cc = inferCountry(digits);

  let qb = opts?.quickBankId?.trim();
  if (!qb && cc === 'UZ') {
    qb = ALFA_DEFAULT_UZ_QUICK_BANK_ID;
  }

  const u = new URL('https://web.alfabank.ru/transfers/phone-foreign');
  u.searchParams.set('countryCode', cc);
  u.searchParams.set('recipientPhoneNumber', digits);
  if (qb) {
    u.searchParams.set('quickBankId', qb);
  }

  return u.toString();
};

const wrapAndroidLegacy = (httpsUrl: string): string =>
  `alfabank://webFeature?url=${encodeURIComponent(httpsUrl)}`;

const wrapAndroidDashboard = (httpsUrl: string): string =>
  `alfabank:///dashboard/webFeature?url=${encodeURIComponent(httpsUrl)}`;

/** iOS: сначала основное приложение Альфа (часто только оно установлено) */
const wrapIosAlfabankDashboard = (httpsUrl: string): string =>
  `alfabank:///dashboard/webFeature?url=${encodeURIComponent(httpsUrl)}`;

/** Запас: Cashline / экосистема Альфа (как в H2CPay) */
const wrapIosCashline = (httpsUrl: string): string =>
  `cashline:///dashboard/webFeature?url=${encodeURIComponent(httpsUrl)}`;

interface AlfaPhoneParams {
  phone: string;
  platform?: DeeplinkPlatform;
  quickBankId?: string;
}

export const buildForAlfaPhone = ({
  phone,
  platform,
  quickBankId,
}: AlfaPhoneParams): string[] => {
  if (!isPhoneNumber(phone)) {
    return [];
  }

  const httpsUrl = buildAlfaPhoneWebUrl(phone, {
    quickBankId,
  });

  const androidDashboard = wrapAndroidDashboard(httpsUrl);
  const androidLegacy = wrapAndroidLegacy(httpsUrl);

  if (platform === 'ios') {
    return [wrapIosAlfabankDashboard(httpsUrl), wrapIosCashline(httpsUrl)];
  }

  if (platform === 'android') {
    return [androidDashboard, androidLegacy];
  }

  return [androidDashboard, androidLegacy, wrapIosAlfabankDashboard(httpsUrl), wrapIosCashline(httpsUrl)];
};
