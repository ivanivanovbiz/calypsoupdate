/**
 * Конфигурация вариантов банков-отправителей и логика резолва
 */

import type { SenderVariant, BankCode } from './types';
import { resolveTinkoffMemberId } from '../banks/tinkoff';
import { resolveVtbBankCode } from '../banks/vtb';
import { resolveAlfaQuickBankId } from '../banks/alfabank';

/**
 * Маппинг кодов банков на варианты
 */
export const SENDER_VARIANT_MAP: Record<string, SenderVariant> = {
  sber: 'sber',
  sberbank: 'sber',
  ru_sberbank: 'sber',
  ru_sberbank_trans: 'sber',
  sbol: 'sber',
  tinkoff: 'tinkoff',
  tbank: 'tinkoff',
  ru_tinkoff: 'tinkoff',
  tinkoffbank: 'tinkoff',
  vtb: 'vtb',
  ru_vtb: 'vtb',
  alfabank: 'alfa',
  alfa: 'alfa',
  otpbank: 'otp',
  otp: 'otp',
  mercadopago: 'mercadopago',
  'mercado pago': 'mercadopago',
};

/**
 * Хинты для определения варианта по методу
 */
export const METHOD_VARIANT_HINTS: Array<[string, SenderVariant]> = [
  ['sberbank', 'sber'],
  ['sber', 'sber'],
  ['sbol', 'sber'],
  ['spay', 'sber'],
  ['tinkoffbank', 'tinkoff'],
  ['tinkoff', 'tinkoff'],
  ['tbank', 'tinkoff'],
  ['tpay', 'tinkoff'],
  ['tinkoffpay', 'tinkoff'],
  ['vtbbank', 'vtb'],
  ['vtb', 'vtb'],
  ['vpay', 'vtb'],
  ['alfabank', 'alfa'],
  ['alfa', 'alfa'],
  ['qr_alfa', 'alfa'],
  ['apay', 'alfa'],
  ['qr_otp', 'otp'],
  ['otpbank', 'otp'],
  ['otp', 'otp'],
  ['mercadopago', 'mercadopago'],
  ['mercadop', 'mercadopago'],
  ['mp', 'mercadopago'],
  // mk_tj → sanitizeMethodHint даёт mktj
  ['mktj', 'sber'],
];

/**
 * Получает вариант банка по коду отправителя
 */
export const getSenderVariant = (senderBank?: string): SenderVariant | undefined => {
  if (!senderBank) return undefined;
  return SENDER_VARIANT_MAP[senderBank.toLowerCase()];
};

/**
 * Очистка строки метода для сопоставления
 */
const sanitizeMethodHint = (value?: string): string | undefined => {
  if (!value) return undefined;

  let sanitized = value.toLowerCase().trim();
  sanitized = sanitized.replace(/^m2[_-]?/, '');
  sanitized = sanitized.replace(/^\*/, '');
  sanitized = sanitized.replace(/^[_-]+/, '');
  sanitized = sanitized.replace(/[^a-z0-9]+/g, '');

  return sanitized || undefined;
};

/**
 * Определяет вариант банка по методу/methodCode
 */
export const resolveVariantFromMethodHints = (
  method?: string,
  methodCode?: string
): SenderVariant | undefined => {
  const sources = [method, methodCode];

  const tryResolve = (matcher: (sanitized: string, suffix: string) => boolean) => {
    for (const source of sources) {
      const sanitized = sanitizeMethodHint(source);
      if (!sanitized) continue;

      for (const [suffix, variant] of METHOD_VARIANT_HINTS) {
        if (matcher(sanitized, suffix)) {
          return variant;
        }
      }
    }
    return undefined;
  };

  return (
    tryResolve((sanitized, suffix) => sanitized === suffix) ??
    tryResolve((sanitized, suffix) => sanitized.endsWith(suffix))
  );
};

/**
 * Проверяет, является ли метод трансграничным (m2)
 */
export const isTransborderMethod = (method?: string, methodCode?: string): boolean => {
  const value = (methodCode || method || '').toLowerCase();
  return value.startsWith('m2');
};

/**
 * Проверяет, является ли метод deeplink-методом
 */
export const isDeeplinkMethod = (method?: string, methodCode?: string): boolean => {
  const value = (methodCode || method || '').toLowerCase();
  return value.includes('deeplink');
};

/**
 * Определяет предпочтительный вариант банка
 * Приоритет: senderBank > method > methodCode
 */
export const resolvePreferredVariant = (
  senderBank: string | undefined,
  method: string | undefined,
  methodCode: string | undefined
): SenderVariant | undefined => {
  const methodVariant = resolveVariantFromMethodHints(method, methodCode);
  const senderVariant = getSenderVariant(senderBank);

  if (isTransborderMethod(method, methodCode)) {
    return methodVariant ?? senderVariant ?? 'tinkoff';
  }

  // Для deeplink метода - по умолчанию tinkoff если нет sender банка
  if (isDeeplinkMethod(method, methodCode)) {
    return senderVariant ?? methodVariant ?? 'tinkoff';
  }

  return senderVariant ?? methodVariant;
};

/**
 * Определяет вариант банка для QR-форматов (000201, ST0001) с учётом всех полей с бэкенда.
 * Гарантирует, что при адресе 000201 или ST0001 всегда можно определить банк для PaymentView.
 * Использует: method, methodCode, ps, senderBank, bankName, bankCode.
 */
export const resolveVariantForQrFormat = (
    address: string | undefined,
    method?: string,
    methodCode?: string,
    ps?: string,
    senderBank?: string,
    bankName?: string,
    bankCode?: string
): 'sber' | 'alfa' | 'otp' | undefined => {
  const trimmed = (address ?? '').trim();
  const upperAddress = trimmed.toUpperCase();
  const isEmv = upperAddress.startsWith('000201');
  const isSt0001 = upperAddress.startsWith('ST0001');
  if (!isEmv && !isSt0001) return undefined;

  // 1. Стандартный резолв (method, methodCode/ps, senderBank, bankName)
  // Проверяем methodCode и ps отдельно, чтобы не терять сигнал ps, если methodCode уже заполнен.
  const standardSources = [methodCode, ps];
  for (const methodSignal of standardSources) {
  const standard = resolvePreferredVariantWithRecipient(
      senderBank,
      method,
      methodSignal,
      bankName
    );
    if (standard === 'sber' || standard === 'alfa' || standard === 'otp') {
      return standard;
    }
  }

  // 2. Проверяем ps (часто приходит с бэкенда для qr_alfa, qr_otp)
  const psLower = (ps ?? '').toLowerCase();
  if (psLower.includes('qr_alfa') || psLower === 'alfa' || psLower.includes('alfabank')) return 'alfa';
  if (psLower.includes('qr_otp') || psLower === 'otp' || psLower.includes('otpbank')) return 'otp';
  if (psLower.includes('sber') || psLower.includes('sbol') || psLower.includes('spay')) return 'sber';

  // 3. Проверяем bankCode
  const codeLower = (bankCode ?? '').toLowerCase();
  if (codeLower.includes('alfa') || codeLower === 'ru_alfabank') return 'alfa';
  if (codeLower.includes('otp') || codeLower === 'ru_otpbank') return 'otp';
  if (codeLower.includes('sber') || codeLower === 'ru_sberbank') return 'sber';

  // 4. Проверяем method (может быть в другом регистре или формате)
  const methodLower = (method ?? '').toLowerCase();
  if (methodLower.includes('qr_alfa') || methodLower.includes('alfa')) return 'alfa';
  if (methodLower.includes('qr_otp') || methodLower.includes('otp')) return 'otp';
  if (methodLower.includes('sber') || methodLower.includes('sbol') || methodLower.includes('spay')) return 'sber';

  // 5. Fallback по формату: 000201 → Sber или Alfa (Alfa при qr_alfa чаще), ST0001 → Alfa или OTP
  if (isEmv) return 'sber'; // EMV по умолчанию чаще СберПэй
  if (isSt0001) return 'alfa'; // ST0001 используют Альфа и ОТП, Альфа распространённее
  return undefined;
};


/**
 * Определяет предпочтительный вариант банка с учётом банка получателя
 * Приоритет: method > senderBank > recipientBankName
 *
 * method - метод платежа (явно указывает нужный банк, например t_alfa)
 * senderBank - банк отправителя (откуда переводят)
 * recipientBankName - банк получателя (куда переводят, самый низкий приоритет)
 */
export const resolvePreferredVariantWithRecipient = (
  senderBank: string | undefined,
  method: string | undefined,
  methodCode: string | undefined,
  recipientBankName: string | undefined
): SenderVariant | undefined => {
  // 1. Проверяем method/methodCode (высший приоритет - явное указание в методе)
  const methodVariant = resolveVariantFromMethodHints(method, methodCode);
  if (methodVariant) {
    return methodVariant;
  }

  // 2. Проверяем senderBank (средний приоритет - банк отправителя)
  const senderVariant = getSenderVariant(senderBank);
  if (senderVariant) {
    return senderVariant;
  }

  // 3. Проверяем recipientBankName (низший приоритет - банк получателя)
  if (recipientBankName) {
    const bankNameLower = recipientBankName.toLowerCase();
    if (bankNameLower.includes('альфа') || bankNameLower.includes('alfa')) {
      return 'alfa';
    }
    if (bankNameLower.includes('сбер') || bankNameLower.includes('sber')) {
      return 'sber';
    }
    if (bankNameLower.includes('втб') || bankNameLower.includes('vtb')) {
      return 'vtb';
    }
    if (bankNameLower.includes('тинькофф') || bankNameLower.includes('tinkoff') || bankNameLower.includes('т-банк') || bankNameLower.includes('tbank')) {
      return 'tinkoff';
    }
    if (bankNameLower.includes('отп') || bankNameLower.includes('otp')) {
      return 'otp';
    }
    if (bankNameLower.includes('mercado pago') || bankNameLower.includes('mercadopago')) {
      return 'mercadopago';
    }
  }

  return undefined;
};

/**
 * Преобразует вариант в BankCode
 */
export const resolveBankCodeForVariant = (
  variant: SenderVariant | undefined,
  isTransborder: boolean
): BankCode | undefined => {
  if (variant === 'sber') {
    return isTransborder ? 'ru_sberbank_trans' : 'ru_sberbank';
  }
  if (variant === 'tinkoff') {
    return 'ru_tinkoff';
  }
  if (variant === 'vtb') {
    return 'ru_vtb';
  }
  if (variant === 'alfa') {
    return 'ru_alfabank';
  }
  if (variant === 'mercadopago') {
    return 'ar_mercadopago';
  }
  return undefined;
};

/**
 * Определяет bankMemberId в зависимости от варианта
 */
export const resolveBankMemberId = (
  variant: SenderVariant | undefined,
  orderBankCode?: string,
  fallback?: string
): string | undefined => {
  // Для Тинькофф используем специальную логику
  if (variant === 'tinkoff') {
    return resolveTinkoffMemberId(orderBankCode, fallback);
  }

  // Для ВТБ используем коды 'TJ/73' или 'AB/87'
  if (variant === 'vtb') {
    return resolveVtbBankCode(orderBankCode);
  }

  if (variant === 'alfa') {
    return resolveAlfaQuickBankId(orderBankCode, fallback);
  }

  return fallback;
};

/**
 * Проверяет, поддерживается ли банк-отправитель для диплинков
 */
export const isSenderBankSupported = (
  senderBank?: string,
  method?: string,
  methodCode?: string
): boolean => {
  const variant = resolvePreferredVariant(senderBank, method, methodCode);
  return (
    variant === 'sber' ||
    variant === 'tinkoff' ||
    variant === 'vtb' ||
    variant === 'alfa' ||
    variant === 'mercadopago'
  );
};
