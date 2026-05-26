import type { OrderData } from '../types';
import type { CardTransferDeepLinkProps } from '../components/payment/CardTransferActions';
import { formatAmount } from '../components/PaymentMethodSelector/InvoiceAmount';
import { getCurrencySymbol } from '../utils/currency';
import { getSenderVariant, isTransborderMethod } from './deeplinks';

/**
 * Определяет, что заказ показывается как CardTransferPageWithOrder (новый дизайн «перевод по карте»).
 * Аналогично тому, как в PaymentDetails ветки «Сбербанк + EMV QR», «ОТП ST0001», «Альфа-Банк QR»
 * ведут на PaymentView — здесь трансграны Альфа-Банка и Т-Банка (и Uzum) ведут на CardTransferPageWithOrder.
 *
 * Условия: метод card_ru / m2tbank и отправитель Т-Банк или Альфа-Банк, либо получатель Uzum.
 */
function isCardNumberLike(value: string): boolean {
  const digits = (value ?? '').replace(/\D/g, '');
  return digits.length >= 14 && digits.length <= 19;
}

export function isPhoneNumberLike(value: string): boolean {
  const digits = (value ?? '').replace(/\D/g, '');
  // 10-12 digits covers local/intl formats; 11 with leading 7 is typical RU
  return digits.length >= 10 && digits.length <= 12 && !isCardNumberLike(value);
}

export function formatPhoneNumberHuman(value: string): string {
  const digits = (value ?? '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('7')) {
    return `+7 ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7, 9)} ${digits.slice(9, 11)}`;
  }
  if (digits.length === 10) {
    return `+7 ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 8)} ${digits.slice(8, 10)}`;
  }
  return value;
}

export function shouldUseCardTransferDesign(orderData: OrderData | null | undefined): boolean {
  if (!orderData) return false;
  const methodCode = (orderData.methodCode ?? orderData.method ?? '').toLowerCase();
  const sender = (orderData.senderBank ?? '').toLowerCase();
  const recipientBank = (orderData.bankCode ?? '').toLowerCase();
  const recipientBankName = (orderData.bankName ?? '').toLowerCase();

  const isEuroallianceRecipient =
    recipientBankName.includes('евроальянс') || recipientBankName.includes('euroalliance') || recipientBank === 'euroalliance';

  const senderVariant = getSenderVariant(orderData.senderBank);
  const isTransborder = isTransborderMethod(orderData.method, orderData.methodCode);

  const isTBankTransgran =
    sender === 'tinkoff' ||
    sender === 'tbank' ||
    sender === 'ru_tinkoff' ||
    sender === 'tinkoffbank' ||
    isEuroallianceRecipient;
  const isAlfaTransgran =
    sender === 'alfa' ||
    sender === 'alfabank' ||
    sender === 'ru_alfabank' ||
    recipientBank === 'alfa' ||
    recipientBank === 'alfabank' ||
    recipientBank === 'ru_alfabank';

  // Сбербанк трансгран (m2... метод + отправитель Сбер) — та же страница CardTransfer, что и для Альфа/Т-Банк.
  const isSberTransgran = senderVariant === 'sber' && isTransborder;

  // ВТБ трансгран (m2... метод + отправитель ВТБ) — та же страница CardTransfer, что и для Альфа/Т-Банк/Сбер.
  const isVtbTransgran = senderVariant === 'vtb' && isTransborder;

  // Метод card_ru/card/m2tbank/m2sber, метод "alfa" или "t_alfa" при отправителе/получателе Альфа
  const isAlfaByMethod = methodCode === 't_alfa' || methodCode === 't_alfabank';
  const isM2Sber = methodCode === 'm2sber';
  const isMkTj = methodCode === 'mk_tj';
  const isCardTransferMethod =
    methodCode === 'card_ru' ||
    methodCode === 'card' ||
    methodCode === 'm2tbank' ||
    methodCode === 'm2sber' ||
    isMkTj ||
    (isSberTransgran && methodCode.startsWith('m2')) ||
    (isVtbTransgran && methodCode.startsWith('m2')) ||
    (methodCode === 'alfa' && isAlfaTransgran) ||
    isAlfaByMethod ||
    (isEuroallianceRecipient && isCardNumberLike(orderData.number ?? ''));

  if (!isCardTransferMethod) return false;

  return (
    isTBankTransgran ||
    isAlfaTransgran ||
    isAlfaByMethod ||
    isSberTransgran ||
    isM2Sber ||
    isVtbTransgran ||
    isMkTj
  );
}

/**
 * Определяет C2C перевод по номеру карты (обычный card_ru/card).
 * Нужен для нового интерфейса PaymentView без QR.
 */
export function shouldUseC2cCardPaymentView(orderData: OrderData | null | undefined): boolean {
  if (!orderData) return false;
  const methodCode = (orderData.methodCode ?? orderData.method ?? '').toLowerCase();
  const isCardMethod =
    methodCode === 'card_ru' ||
    methodCode === 'card' ||
    methodCode.includes('card') ||
    methodCode.includes('c2c');
  return isCardMethod;
}

/**
 * Определяет СБП перевод по номеру телефона.
 */
export function shouldUseSbpPaymentView(orderData: OrderData | null | undefined): boolean {
  if (!orderData) return false;
  const methodCode = (orderData.methodCode ?? '').toLowerCase();
  const method = (orderData.method ?? '').toLowerCase();
  const ps = (orderData.ps ?? '').toLowerCase();
  const isSbpMethod =
    methodCode.includes('sbp') ||
    method.includes('sbp') ||
    ps.includes('sbp') ||
    methodCode.includes('сбп') ||
    method.includes('сбп') ||
    ps.includes('сбп');
  return isSbpMethod;
}

function formatCardNumber(num: string): string {
  const digits = num.replace(/\D/g, '');
  return digits.replace(/(.{4})/g, '$1 ').trim();
}

/** Форматирует номер телефона без пробелов (для всех банков: Сбер, ВТБ, Альфа, Т-Банк и др.) */
function formatPhoneNumber(number: string): string {
  const digits = (number ?? '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('7')) {
    return `+7${digits.substring(1)}`;
  }
  return digits;
}

export interface CardTransferDisplayFromOrder {
  cardNumber: string;
  bankName: string;
  recipientName: string;
  amount: string;
  currency: string;
  paymentId: string;
  expiredAt?: string;
}

export function orderDataToCardTransferDisplay(orderData: OrderData): CardTransferDisplayFromOrder {
  const rawNumber = orderData.number ?? '';
  const isCardForDisplay = isCardNumberLike(rawNumber);

  return {
    // Карта (14–19 цифр) — с пробелами; телефон — без пробелов (Сбер, ВТБ, Альфа, Т-Банк и др.).
    cardNumber: isCardForDisplay
      ? formatCardNumber(rawNumber)
      : formatPhoneNumber(rawNumber),
    bankName: orderData.bankName || orderData.senderBankName || '',
    recipientName: orderData.name || '',
    amount: formatAmount(orderData.amount),
    currency: getCurrencySymbol(orderData.currency) || orderData.currency || '₽',
    paymentId: orderData.order_id || orderData.external_id || '',
    expiredAt: orderData.expired_at,
  };
}

export function orderDataToDeepLink(orderData: OrderData): CardTransferDeepLinkProps {
  const methodCodeLower = (orderData.methodCode ?? orderData.method ?? '').toLowerCase();
  return {
    senderBank: methodCodeLower === 'mk_tj' ? orderData.senderBank || 'sber' : orderData.senderBank,
    amount: orderData.amount,
    phone: (orderData.number ?? '').replace(/\s/g, ''),
    method: orderData.method,
    methodCode: orderData.methodCode,
    orderBankCode: orderData.bankCode,
    senderBankMemberId: orderData.senderBankMemberId,
  };
}
