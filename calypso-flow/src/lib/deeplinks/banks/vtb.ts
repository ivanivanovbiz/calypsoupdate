import type { DeeplinkPlatform } from '../helpers';

interface VtbParams {
  phone: string;
  amount?: string | number;
  isTransborder?: boolean;
  bankMemberId?: string;
  platform?: DeeplinkPlatform;
}

const WEB_BASE = 'https://online.vtb.ru/i/';

/**
 * Веб-фолбэк ВТБ
 */
export const VTB_WEB_FALLBACK = 'https://online.vtb.ru';

export type VtbBankCode = 'TJ/73' | 'AB/87' | 'UZ/49';

/**
 * App-схема vtb:// — обнаружена в gateway prepay.homes.
 * На веб-ссылках online.vtb.ru автоматически происходит редирект в приложение,
 * но прямая схема vtb:// позволяет открыть без промежуточной страницы.
 */
const VTB_APP_SCHEME = 'vtb';

export const buildForVTB = ({ phone, amount: _amount, isTransborder = false, bankMemberId, platform }: VtbParams): string[] => {
  const normalizedPhone = phone.replace(/^\+/, '');
  const isCard = normalizedPhone.length >= 16;
  const links: string[] = [];

  if (!isCard && !isTransborder) {
    const webUrl = `${WEB_BASE}ppl/${normalizedPhone}`;

    if (platform === 'ios' || platform === 'android') {
      // На мобильных пробуем app-схему, затем веб
      links.push(`${VTB_APP_SCHEME}://ppl/${normalizedPhone}`);
    }
    links.push(webUrl);
    return links;
  }

  if (isTransborder) {
    let bankCode: VtbBankCode = 'TJ/73';
    if (bankMemberId === 'TJ/73' || bankMemberId === 'AB/87' || bankMemberId === 'UZ/49') {
      bankCode = bankMemberId as VtbBankCode;
    }

    const webUrl = `${WEB_BASE}phone/${bankCode}/?phoneNumber=${normalizedPhone}&deeplink=true`;

    if (platform === 'ios' || platform === 'android') {
      links.push(`${VTB_APP_SCHEME}://phone/${bankCode}/?phoneNumber=${normalizedPhone}&deeplink=true`);
    }
    links.push(webUrl);
    return links;
  }

  // Фоллбэк
  const webUrl = `${WEB_BASE}ppl/${normalizedPhone}`;
  if (platform === 'ios' || platform === 'android') {
    links.push(`${VTB_APP_SCHEME}://ppl/${normalizedPhone}`);
  }
  links.push(webUrl);
  return links;
};

/**
 * Маппинг банков на коды ВТБ для трансграничных переводов
 * Коды: TJ/73 (Таджикистан), AB/87 (Абхазия), UZ/49 (Узбекистан)
 */
export const VTB_BANK_CODES: Record<string, VtbBankCode> = {
  // Абхазия
  amra: 'AB/87',
  ab: 'AB/87',
  abkhazia: 'AB/87',
  
  // Таджикистан
  humo: 'TJ/73',
  alif: 'TJ/73',
  'alif-bank': 'TJ/73',
  eskhata: 'TJ/73',
  dcitybank: 'TJ/73',
  spitamenbank: 'TJ/73',
  amonat: 'TJ/73',
  amobile: 'TJ/73',
  vasl: 'TJ/73',
  mcbank: 'TJ/73',
  
  // Узбекистан
  uz: 'UZ/49',
  uzbekistan: 'UZ/49',
  jusan: 'UZ/49',
  ipak_yuli: 'UZ/49',
  aloqabank: 'UZ/49',
  anorbank: 'UZ/49',
  asakabank: 'UZ/49',
  asia_alliance_bank: 'UZ/49',
  ipoteka_bank: 'UZ/49',
  turon_bank: 'UZ/49',
  xalq_banki: 'UZ/49',
  universal: 'UZ/49',
  'kapital-bank': 'UZ/49',
  'uzum-bank': 'UZ/49',
  'tbc-bank': 'UZ/49',
  ziraatbank: 'UZ/49',
  'garant-bank': 'UZ/49',
  'poytaxt-bank': 'UZ/49',
  'madad-invest-bank': 'UZ/49',
  'apex-bank': 'UZ/49',
  'smart-bank': 'UZ/49',
  'hayot-bank': 'UZ/49',
  'yangi-bank': 'UZ/49',
  'avo-bank': 'UZ/49',
  agrobank: 'UZ/49',
  euroalliance: 'UZ/49',
};

/**
 * Определяет код ВТБ по коду банка-получателя
 */
export const resolveVtbBankCode = (orderBankCode?: string): VtbBankCode => {
  if (!orderBankCode) return 'UZ/49'; // Дефолт - Узбекистан
  
  const key = orderBankCode.toLowerCase().trim();
  
  // Точное совпадение
  if (VTB_BANK_CODES[key]) {
    return VTB_BANK_CODES[key];
  }
  
  // Частичное совпадение
  for (const [bankKey, code] of Object.entries(VTB_BANK_CODES)) {
    if (key.includes(bankKey) || bankKey.includes(key)) {
      return code;
    }
  }
  
  // Дефолт - Узбекистан
  return 'UZ/49';
};

/**
 * Определяет код ВТБ по номеру телефона (по коду страны)
 */
export const resolveVtbBankCodeByPhone = (phone: string): VtbBankCode => {
  const digits = phone.replace(/\D/g, '');
  
  // Таджикистан (+992)
  if (digits.startsWith('992')) {
    return 'TJ/73';
  }
  
  // Узбекистан (+998)
  if (digits.startsWith('998')) {
    return 'UZ/49';
  }
  
  // Абхазия (+7 840, +7 940)
  if (digits.startsWith('7840') || digits.startsWith('7940')) {
    return 'AB/87';
  }
  
  // Дефолт - Узбекистан
  return 'UZ/49';
};

