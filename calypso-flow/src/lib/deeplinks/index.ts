import { buildForSber, buildForSberTrans } from './banks/sberbank';
import { buildForTinkoff } from './banks/tinkoff';
import { buildForVTB } from './banks/vtb';
import { buildForMercadoPago } from './banks/mercadopago';
import {
  buildForAlfaPhone,
  buildAlfaPhoneWebUrl,
  isPhoneNumber as isAlfaPhone,
} from './banks/alfabank';
import {
  detectPlatform,
  formatAmount,
  normaliseAccount,
  normalizePhone,
} from './helpers';
import type { DeeplinkPlatform, BankCode } from './config/types';

// Re-export types
export type { BankCode, SenderVariant, DeeplinkType, DeeplinkPlatform, ClientPlatform } from './config/types';

interface GenerateDeepLinksParams {
  phone: string;
  amount: string | number;
  bank: BankCode;
  bankMemberId?: string;
  isTransborder?: boolean;
  platform?: DeeplinkPlatform;
}

type BankBuilderParams = {
  phone: string;
  amount: string;
  bankMemberId?: string;
  isTransborder?: boolean;
  platform: DeeplinkPlatform;
};

type BankBuilder = (params: BankBuilderParams) => string[];

const BANK_BUILDERS: Record<BankCode, BankBuilder> = {
  ru_tinkoff: (params) => buildForTinkoff({
    phone: params.phone,
    amount: params.amount,
    bankMemberId: params.bankMemberId,
    platform: params.platform,
  }),
  ru_vtb: (params) => buildForVTB({
    phone: params.phone,
    isTransborder: params.isTransborder,
    bankMemberId: params.bankMemberId,
    platform: params.platform,
  }),
  ru_sberbank: (params) => buildForSber({
    phone: params.phone,
    amount: params.amount,
    platform: params.platform,
  }),
  ru_sberbank_trans: (params) => buildForSberTrans({
    phone: params.phone,
    amount: params.amount,
    platform: params.platform,
  }),
  ru_alfabank: (params) =>
    buildForAlfaPhone({
      phone: params.phone,
      platform: params.platform,
      quickBankId: params.bankMemberId,
    }),
  ar_mercadopago: (params) => buildForMercadoPago({
    account: params.phone,
    amount: params.amount,
  }),
};

export const generateDeepLinks = ({
  phone,
  amount,
  bank,
  bankMemberId,
  isTransborder = false,
  platform,
}: GenerateDeepLinksParams): string[] => {
  const normalizedAccount = normaliseAccount(phone);
  const formattedAmount = formatAmount(amount);
  const resolvedPlatform = platform || detectPlatform();

  const bankKey: BankCode =
    isTransborder && bank === 'ru_sberbank' ? 'ru_sberbank_trans' : bank;

  const builder = BANK_BUILDERS[bankKey];
  if (!builder) {
    throw new Error(`Unsupported bank code: ${bank}`);
  }

  // Для Тинькофф важно уметь отличать номер телефона от карты по исходному значению:
  // если исходная строка начиналась с "+", считаем это телефоном и сохраняем "+".
  let phoneForBuilder = normalizedAccount;
  const rawPhoneTrim = String(phone).trim();
  if (bankKey === 'ru_tinkoff') {
    if (rawPhoneTrim.startsWith('+')) {
      phoneForBuilder = `+${normalizedAccount}`;
    }
  }
  if (bankKey === 'ru_alfabank' && rawPhoneTrim.startsWith('+')) {
    phoneForBuilder = `+${normalizedAccount}`;
  }

  const links = builder({
    phone: phoneForBuilder,
    amount: formattedAmount,
    bankMemberId,
    isTransborder,
    platform: resolvedPlatform,
  });

  return Array.from(new Set(links));
};

interface GenerateDesktopLinkParams {
  phone: string;
  bank: BankCode;
  isTransborder?: boolean;
  bankMemberId?: string;
  amount?: string | number;
}

export const generateDesktopLink = ({
  phone,
  bank,
  isTransborder,
  bankMemberId,
}: GenerateDesktopLinkParams): string | null => {
  const normalizedPhone = normalizePhone(phone);

  if (bank === 'ru_sberbank' || bank === 'ru_sberbank_trans') {
    return 'https://web1.online.sberbank.ru/transfers';
  }

  if (bank === 'ru_tinkoff') {
    return 'https://www.tbank.ru/auth';
  }

  if (bank === 'ru_vtb') {
    const base = 'https://online.vtb.ru/i/';
    return isTransborder
      ? `${base}phone/TJ/73/?phoneNumber=${normalizedPhone}&deeplink=true`
      : `${base}ppl/${normalizedPhone}`;
  }

  if (bank === 'ru_alfabank' && isAlfaPhone(phone)) {
    return buildAlfaPhoneWebUrl(phone, {
      quickBankId: bankMemberId,
    });
  }

  return null;
};

// Re-export from helpers
export * from './helpers';

// Re-export from config
export * from './config/variants';
export * from './config/ui';
export * from './config/banks';

// Re-export attemptDeepLinks
export * from './attemptDeepLinks';

// Re-export from banks
export * from './banks/alfabank';
export {
  buildForTinkoff,
  TINKOFF_MEMBER_IDS,
  TBANK_WEB_FALLBACK,
  resolveTinkoffMemberId,
} from './banks/tinkoff';
export {
  buildForVTB,
  VTB_BANK_CODES,
  VTB_WEB_FALLBACK,
  resolveVtbBankCode,
  resolveVtbBankCodeByPhone,
} from './banks/vtb';
export {
  buildForSber,
  buildForSberTrans,
  SBER_WEB_FALLBACK,
  SBER_MK_TJ_SERVICE_INIT_INTENT,
} from './banks/sberbank';

