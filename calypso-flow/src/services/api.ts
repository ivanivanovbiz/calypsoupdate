import { OrderData, ApiResponse } from '../types';

const API_BASE_URL_RAW =
  (import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_LARAVEL_APP_HOST ?? '';

const normalizeApiBaseUrl = (raw: string): string => {
  const trimmed = raw.replace(/\/+$/, '');
  if (!trimmed) return '';
  return trimmed;
};

const API_BASE_URL = normalizeApiBaseUrl(API_BASE_URL_RAW);
const isCalypsoPaymentsApi = /\/payments$/i.test(API_BASE_URL);

const resolveSenderBank = (root: any) => {
  const source =
    root?.invoice?.sender_bank ??
    root?.invoice?.senderBank ??
    root?.sender_bank ??
    root?.senderBank ??
    null;

  if (!source) {
    return {
      code: '',
      name: '',
      logo: '',
      memberId: '',
    };
  }

  if (typeof source === 'string') {
    return {
      code: source,
      name: '',
      logo: '',
      memberId:
        root?.invoice?.sender_bank_member_id ??
        root?.sender_bank_member_id ??
        '',
    };
  }

  const logo =
    typeof source.logo === 'string'
      ? source.logo
      : source.logo?.url || '';

  const memberId =
    source.member_id ??
    source.bank_member_id ??
    root?.invoice?.sender_bank_member_id ??
    root?.sender_bank_member_id ??
    root?.invoice?.method?.bank_member_id ??
    '';

  return {
    code:
      source.code ??
      source.slug ??
      source.short_name ??
      source.bank_code ??
      '',
    name: source.name ?? source.title ?? '',
    logo,
    memberId: memberId || '',
  };
};

const resolveMethodCode = (method: any): string | undefined => {
  if (!method) return undefined;
  return (
    method.code ??
    method.slug ??
    method.key ??
    method.identifier ??
    method.name
  );
};

const FINAL_STATE_BY_KEYWORD: Array<{ keyword: string; state: OrderData["state"] }> = [
  { keyword: 'success', state: 'success' },
  { keyword: 'finished', state: 'finished' },
  { keyword: 'cancel', state: 'canceled' },
  { keyword: 'canceled', state: 'canceled' },
  { keyword: 'expired', state: 'expired' },
  { keyword: 'dispute', state: 'dispute' },
  { keyword: 'fail', state: 'failed' },
  { keyword: 'error', state: 'failed' },
];

const KNOWN_STATES = new Set<OrderData["state"]>([
  'created',
  'pending',
  'checking',
  'in_check',
  'finished',
  'success',
  'canceled',
  'expired',
  'dispute',
  'failed',
]);

const normalizeOrderState = (rawState: unknown, rawStatus: unknown, rawReason: unknown): OrderData["state"] => {
  const stateStr = typeof rawState === 'string' ? rawState.toLowerCase().trim() : '';
  const statusStr = typeof rawStatus === 'string' ? rawStatus.toLowerCase().trim() : '';
  const reasonStr = typeof rawReason === 'string' ? rawReason.toLowerCase().trim() : '';

  // reason приоритетнее "залипшего" pending: бэкенд иногда отдает pending + reason=success/canceled
  if (reasonStr) {
    const byReason = FINAL_STATE_BY_KEYWORD.find(({ keyword }) => reasonStr.includes(keyword));
    if (byReason) return byReason.state;
  }

  if (KNOWN_STATES.has(stateStr as OrderData["state"])) {
    return stateStr as OrderData["state"];
  }

  if (KNOWN_STATES.has(statusStr as OrderData["state"])) {
    return statusStr as OrderData["state"];
  }

  return 'pending';
};

const normalizeCalypsoState = (rawStatus: unknown): OrderData["state"] => {
  const status = typeof rawStatus === 'string' ? rawStatus.toLowerCase().trim() : '';
  if (status === 'paid') return 'success';
  if (status === 'rejected') return 'canceled';
  if (status === 'expired') return 'expired';
  if (status === 'dispute') return 'dispute';
  if (status === 'checking') return 'checking';
  if (status === 'pending' || status === 'created') return 'pending';
  return normalizeOrderState(status, status, undefined);
};

const normalizeCalypsoStatusForApi = (status: string): string => {
  const normalized = status.toLowerCase().trim();
  if (normalized === 'success' || normalized === 'finished') return 'paid';
  if (normalized === 'canceled' || normalized === 'cancelled' || normalized === 'failed') return 'rejected';
  if (normalized === 'in_check') return 'checking';
  return normalized;
};

const statusEndpoint = (orderId: string): string =>
  isCalypsoPaymentsApi ? `${API_BASE_URL}/${orderId}/status/` : `${API_BASE_URL}/${orderId}/status`;

/**
 * Проверяет, что сырой ответ — «плоский» формат (result с id, address, recipient без invoice).
 */
function isFlatOrderPayload(raw: any): boolean {
  return (
    raw &&
    typeof raw.id !== 'undefined' &&
    typeof raw.address !== 'undefined' &&
    typeof raw.recipient !== 'undefined' &&
    !raw.invoice
  );
}

/**
 * Проверяет формат провайдера (dlink / bank_account / ends_at / bank).
 */
function isProviderOrderPayload(raw: any): boolean {
  if (!raw || raw.invoice) return false;
  const hasDlink =
    (typeof raw.dlink === 'string' && raw.dlink.trim() !== '') ||
    (typeof raw.qrm_qr_link === 'string' && raw.qrm_qr_link.trim() !== '') ||
    (typeof raw.qr_link === 'string' && raw.qr_link.trim() !== '') ||
    (typeof raw.qr === 'string' && raw.qr.trim() !== '');
  const hasBankAccount = typeof raw.bank_account === 'string' && raw.bank_account.trim() !== '';
  const hasRequisite = typeof raw.requisite === 'string' && raw.requisite.trim() !== '';
  const hasBank = raw.bank && (raw.bank.name || raw.bank.id || raw.bank.code);
  const hasEndsAt = typeof raw.ends_at !== 'undefined' && raw.ends_at !== null;
  return (hasDlink || hasBankAccount || hasRequisite) && hasBank && hasEndsAt;
}

function normalizeBankCode(nameOrCode: string | number | undefined | null): string {
  const raw = (nameOrCode ?? '').toString().toLowerCase();
  if (!raw) return '';
  if (raw.includes('альфа') || raw.includes('alfa')) return 'alfabank';
  if (raw.includes('сбер') || raw.includes('sber')) return 'sberbank';
  if (raw.includes('тинь') || raw.includes('т-банк') || raw.includes('tbank') || raw.includes('tinkoff')) return 'tbank';
  if (raw.includes('втб') || raw.includes('vtb')) return 'vtb';
  if (raw.includes('otp') || raw.includes('отп')) return 'otp';
  return raw;
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function firstPresent(...values: unknown[]): unknown {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return '';
}

function resolveProviderMethod(raw: any, address: string): string {
  const explicit =
    raw.method ??
    raw.method_code ??
    raw.methodCode ??
    raw.method_name ??
    raw.methodName ??
    '';
  const explicitStr = String(explicit || '').toLowerCase();
  if (explicitStr) return explicitStr;

  const upperAddress = (address || '').toUpperCase();
  const hasSt = upperAddress.startsWith('ST0001');
  const isNspkLink = (address || '').includes('qr.nspk.ru/');
  if (isNspkLink) return 'nspk';
  if (raw.is_spay || (Array.isArray(raw.type) && raw.type.includes(7)) || hasSt) {
    return 'apayqr';
  }
  if (raw.is_sbp) return 'sbp';
  if (raw.card_number) return 'c2c';
  if (raw.phone_number) return 'sbp';
  return 'pending';
}

function resolveProviderState(raw: any, endsAtMs?: number): OrderData["state"] {
  const invoiceTimeIsUp = raw.invoice_time_is_up === true;
  if (invoiceTimeIsUp) return 'expired';

  if (endsAtMs && endsAtMs <= Date.now()) return 'expired';

  if (typeof raw.state === 'string') {
    return normalizeOrderState(raw.state, raw.status, raw.appeal_reason ?? raw.message);
  }

  if (typeof raw.state === 'number') {
    // Маппинг по наиболее частым значениям (уточним, если у провайдера другие коды).
    const map: Record<number, OrderData["state"]> = {
      0: 'created',
      1: 'pending',
      2: 'pending',
      3: 'in_check',
      4: 'success',
      5: 'canceled',
      6: 'failed',
      7: 'expired',
    };
    return map[raw.state] ?? 'pending';
  }

  return 'pending';
}

/**
 * Адаптирует сырые данные из API/WebSocket в формат OrderData.
 * Поддерживает формат с result (id, address, recipient, bank, bankName, method, country, amount, state)
 * и старый формат с invoice.
 */
export function adaptOrderData(raw: any): OrderData {
  const calypsoPayload = raw?.result && raw.result.payment_id ? raw.result : raw;
  if (calypsoPayload && typeof calypsoPayload.payment_id !== 'undefined') {
    const state = normalizeCalypsoState(calypsoPayload.status);
    const externalDetails = isPlainObject(calypsoPayload.external_bank_details)
      ? calypsoPayload.external_bank_details
      : isPlainObject(calypsoPayload.externalBankDetails)
        ? calypsoPayload.externalBankDetails
        : {};
    const bankDetails = isPlainObject(calypsoPayload.bank_details)
      ? calypsoPayload.bank_details
      : isPlainObject(calypsoPayload.bankDetails)
        ? calypsoPayload.bankDetails
        : {};
    const number = firstPresent(
      externalDetails.address,
      externalDetails.card_number,
      externalDetails.cardNumber,
      externalDetails.phone_number,
      externalDetails.phone,
      externalDetails.requisite,
      externalDetails.account_number,
      externalDetails.accountNumber,
      calypsoPayload.number,
      calypsoPayload.address,
      calypsoPayload.requisite,
      bankDetails.card_number,
      bankDetails.cardNumber,
      bankDetails.phone_number,
      bankDetails.phone,
      bankDetails.account_number,
      bankDetails.accountNumber
    );
    const bankName = firstPresent(
      externalDetails.bankName,
      externalDetails.bank_name,
      externalDetails.bank,
      calypsoPayload.bank_name,
      calypsoPayload.bankName,
      calypsoPayload.bank,
      bankDetails.bank_name,
      bankDetails.bankName,
      bankDetails.bank
    );
    const recipient = firstPresent(
      externalDetails.recipient,
      externalDetails.recipient_name,
      externalDetails.recipientName,
      externalDetails.full_name,
      externalDetails.fullName,
      externalDetails.holder,
      externalDetails.holder_name,
      externalDetails.holderName,
      calypsoPayload.recipient,
      calypsoPayload.name,
      bankDetails.full_name,
      bankDetails.fullName,
      bankDetails.recipient,
      bankDetails.recipientName
    );
    const method = String(firstPresent(externalDetails.method, calypsoPayload.method, 'payment'));
    const deeplink = firstPresent(
      externalDetails.deeplink,
      externalDetails.deep_link,
      externalDetails.dlink,
      externalDetails.tpay_link,
      externalDetails.tinkoff_pay_link,
      calypsoPayload.deeplink,
      calypsoPayload.deep_link
    );
    const expiredAt = firstPresent(
      externalDetails.expired_at,
      externalDetails.expires_at,
      calypsoPayload.expires_at,
      calypsoPayload.expired_at
    );

    return {
      order_id: String(calypsoPayload.payment_id),
      external_id: String(calypsoPayload.merchant_order_id ?? calypsoPayload.payment_id),
      amount: String(firstPresent(externalDetails.amount, calypsoPayload.amount)),
      number: String(number),
      name: String(recipient),
      currency: String(calypsoPayload.currency ?? 'RUB'),
      method,
      methodCode: method || undefined,
      ps: calypsoPayload.ps,
      bankName: String(bankName),
      bankCode: normalizeBankCode(firstPresent(externalDetails.bankCode, externalDetails.bank_code, externalDetails.bank, calypsoPayload.bank_code, calypsoPayload.bank) as string),
      senderBank: calypsoPayload.sender_bank ?? undefined,
      senderBankName: calypsoPayload.sender_bank_name ?? '',
      senderBankLogo: '',
      senderBankMemberId: undefined,
      created_at: calypsoPayload.created_at ?? '',
      expired_at: expiredAt ? String(expiredAt) : undefined,
      state,
      status: String(calypsoPayload.status ?? state),
      message: calypsoPayload.description ?? calypsoPayload.message ?? '',
      success_uri: calypsoPayload.success_uri,
      fail_uri: calypsoPayload.fail_uri,
      logo_url: '',
      check_required: false,
      redirectUrl: undefined,
      deeplink: deeplink ? String(deeplink) : undefined,
      invoice: undefined,
    };
  }

  if (isProviderOrderPayload(raw)) {
    const address = String(
      raw.qrm_qr_link ??
      raw.qr_link ??
      raw.qr ??
      raw.dlink ??
      raw.bank_account ??
      raw.card_number ??
      raw.phone_number ??
      ''
    ).trim();
    const deeplink =
      (typeof raw.deeplink === 'string' && raw.deeplink.trim()) ||
      (typeof raw.deep_link === 'string' && raw.deep_link.trim()) ||
      (typeof raw.tpay_link === 'string' && raw.tpay_link.trim()) ||
      (typeof raw.tinkoff_pay_link === 'string' && raw.tinkoff_pay_link.trim()) ||
      undefined;
    const bankName = String(raw.bank?.name ?? '');
    const bankCode = normalizeBankCode(raw.bank?.code ?? raw.bank?.name ?? raw.bank?.id);
    const amountValue = raw.amount ?? raw.base_amount ?? raw.target_amount ?? '';
    const amount = amountValue === null || typeof amountValue === 'undefined' ? '' : String(amountValue);
    const createdMs = typeof raw.created === 'number' ? raw.created : undefined;
    const endsMs = typeof raw.ends_at === 'number' ? raw.ends_at : undefined;
    const created_at = createdMs ? new Date(createdMs).toISOString() : '';
    const expired_at = endsMs ? new Date(endsMs).toISOString() : undefined;
    const method = resolveProviderMethod(raw, address);
    const state = resolveProviderState(raw, endsMs);

    const redirectUrlRaw = typeof raw.redirect_url === 'string' ? raw.redirect_url : undefined;
    const redirectUrl =
      redirectUrlRaw && redirectUrlRaw.includes('qr.nspk.ru')
        ? undefined
        : redirectUrlRaw;
    return {
      order_id: String(raw.id ?? raw.operation_id ?? ''),
      external_id: String(raw.id ?? raw.operation_id ?? ''),
      amount,
      number: address,
      name: String(raw.requisite ?? ''),
      currency: raw.bank?.currency ?? raw.currency ?? 'RUB',
      method,
      methodCode: method || undefined,
      ps: raw.ps,
      bankName,
      bankCode: bankCode || '',
      senderBank: bankCode || undefined,
      senderBankName: bankName || '',
      senderBankLogo: raw.bank?.icon ?? '',
      senderBankMemberId: raw.bank?.sbp_id ?? undefined,
      created_at,
      expired_at,
      state,
      status: String(raw.status ?? state),
      message: raw.message ?? '',
      success_uri: raw.success_uri ?? raw.redirect_url ?? undefined,
      fail_uri: raw.fail_uri ?? undefined,
      logo_url: raw.bank?.icon ?? '',
      check_required: false,
      redirectUrl,
      deeplink,
      invoice: undefined,
    };
  }

  if (isFlatOrderPayload(raw)) {
    const deeplink =
      (typeof raw.deeplink === 'string' && raw.deeplink.trim()) ||
      (typeof raw.deep_link === 'string' && raw.deep_link.trim()) ||
      (typeof raw.tpay_link === 'string' && raw.tpay_link.trim()) ||
      (typeof raw.tinkoff_pay_link === 'string' && raw.tinkoff_pay_link.trim()) ||
      undefined;
    const resolvedState = normalizeOrderState(raw.state, raw.status, raw.reason ?? raw.message);
    const methodCode = typeof raw.method === 'string' ? raw.method : '';
    const methodLower = methodCode.toLowerCase();
    const bankCode = String(raw.bank ?? '').toLowerCase();
    const senderFromMethod =
      methodLower === 'm2tbank'
        ? 'tbank'
        : methodLower === 'm2sber'
          ? 'sber'
          : methodLower === 'm2vtb'
            ? 'vtb'
            : undefined;
    const isAlfaByMethodFlat = methodLower === 't_alfa' || methodLower === 't_alfabank';
    const isAlfaCardRu =
      (methodLower === 'card_ru' || methodLower === 'card') &&
      (bankCode === 'alfa' || bankCode === 'alfabank' || bankCode === 'ru_alfabank');
    const senderBankFlat = senderFromMethod ?? (isAlfaCardRu || isAlfaByMethodFlat ? 'alfa' : undefined);
    const senderBankNameFlat = senderFromMethod
      ? senderFromMethod === 'sber'
        ? ''
        : 'Т-Банк'
      : isAlfaCardRu || isAlfaByMethodFlat
        ? 'Альфа-Банк'
        : '';
    const address = String(raw.address ?? '');
    const isUrl = address.startsWith('http://') || address.startsWith('https://');
    const isImageUrl = isUrl && /\.(png|jpg|jpeg|gif|webp|svg)(\?|$)/i.test(address);
    const isRedirectUrl = isUrl && !isImageUrl;
    const isNspkLink = isUrl && address.includes('qr.nspk.ru');
    return {
      order_id: raw.id,
      external_id: raw.id,
      amount: raw.amount ?? '',
      number: isRedirectUrl && !isNspkLink ? '' : address,
      name: raw.recipient ?? '',
      currency: raw.country ?? raw.currency ?? 'RUB',
      method: methodCode,
      methodCode: methodCode || undefined,
      ps: raw.ps,
      bankName: raw.bankName ?? '',
      bankCode: raw.bank ?? '',
      senderBank: senderBankFlat,
      senderBankName: senderBankNameFlat,
      senderBankLogo: '',
      senderBankMemberId: undefined,
      created_at: raw.created_at ?? raw.expired_at ?? '',
      expired_at: raw.expired_at,
      state: resolvedState,
      status: String(raw.status ?? resolvedState),
      message: raw.message ?? '',
      success_uri: raw.success_uri,
      fail_uri: raw.fail_uri,
      logo_url: '',
      check_required: false,
      redirectUrl: isRedirectUrl && !isNspkLink ? address : undefined,
      deeplink,
      invoice: raw.invoice?.otp
        ? {
            otp: {
              time_send: raw.invoice?.otp?.time_send ?? null,
              expired_sec: raw.invoice?.otp?.expired_sec ?? null,
              resend_sec: raw.invoice?.otp?.resend_sec ?? null,
            },
          }
        : undefined,
    };
  }

  const senderBank = resolveSenderBank(raw);
  const resolvedState = normalizeOrderState(raw.state, raw.status, raw.reason ?? raw.invoice?.message ?? raw.message);
  const methodData = raw.invoice?.method || {};

  const methodCode = resolveMethodCode(methodData);
  const methodName =
    methodData?.name ||
    methodData?.title ||
    methodData?.label ||
    methodCode ||
    '';

  const address = (raw.invoice?.address ?? raw.address ?? '').toString();
  const isUrl = address.startsWith('http://') || address.startsWith('https://');
  const isImageUrl = isUrl && /\.(png|jpg|jpeg|gif|webp|svg)(\?|$)/i.test(address);
  const isRedirectUrl = isUrl && !isImageUrl;
  const isNspkLink = isUrl && address.includes('qr.nspk.ru');

  const bankCode = (raw.invoice?.bank?.code ?? raw.invoice?.bank?.slug ?? raw.bank ?? '').toString().toLowerCase();
  const bankNameLower = (raw.invoice?.bank?.name ?? raw.bankName ?? '').toString().toLowerCase();
  const bankNameDisplay = (raw.invoice?.bank?.name ?? raw.bankName ?? '').toString();
  const methodLower = (methodCode ?? '').toString().toLowerCase();
  const isEuroalliance = bankNameLower.includes('евроальянс') || bankNameLower.includes('euroalliance') || bankCode === 'euroalliance';
  const deeplink =
    (typeof raw?.deeplink === 'string' && raw.deeplink.trim()) ||
    (typeof raw?.deep_link === 'string' && raw.deep_link.trim()) ||
    (typeof raw?.tpay_link === 'string' && raw.tpay_link.trim()) ||
    (typeof raw?.tinkoff_pay_link === 'string' && raw.tinkoff_pay_link.trim()) ||
    undefined;
  const resolvedSenderCode =
    senderBank.code ||
    (methodLower === 'm2tbank' ? 'tbank' : undefined) ||
    (methodLower === 'm2sber' ? 'sber' : undefined) ||
    (methodLower === 'm2vtb' ? 'vtb' : undefined) ||
    (methodLower === 't_alfa' || methodLower === 't_alfabank' ? 'alfa' : undefined) ||
    (isEuroalliance ? 'tbank' : undefined) ||
    ((methodLower === 'card_ru' || methodLower === 'card') && (bankCode === 'alfa' || bankCode === 'alfabank' || bankCode === 'ru_alfabank') ? 'alfa' : undefined);
  const resolvedSenderName =
    senderBank.name ||
    (resolvedSenderCode === 'tbank' ? 'Т-Банк' : '') ||
    (resolvedSenderCode === 'alfa' ? 'Альфа-Банк' : '') ||
    (resolvedSenderCode === 'sber' ? 'Сбербанк' : '');

  return {
    order_id: raw.order_id ?? raw.id ?? raw.external_id ?? '',
    external_id: raw.external_id ?? raw.order_id ?? raw.id ?? '',
    amount: raw.amount ?? raw.init_amount ?? '',
    number: isRedirectUrl && !isNspkLink ? '' : address,
    name: (raw.invoice?.recipient ?? raw.recipient ?? '').toString(),
    currency: raw.currency ?? raw.country ?? 'RUB',
    method: methodName,
    methodCode,
    ps: raw.ps,
    bankName: bankNameDisplay || raw.invoice?.bank?.name || raw.bankName || '',
    bankCode: raw.invoice?.bank?.code ?? raw.bank ?? '',
    senderBank: resolvedSenderCode || senderBank.code || undefined,
    senderBankName: resolvedSenderName || senderBank.name || '',
    senderBankLogo: senderBank.logo || '',
    senderBankMemberId: senderBank.memberId || undefined,
    created_at: raw.created_at,
    expired_at: raw.expired_at,
    state: resolvedState,
    status: String(raw.status ?? resolvedState),
    message: raw.invoice?.message || '',
    success_uri: raw.success_uri,
    fail_uri: raw.fail_uri,
    logo_url: raw.invoice?.method?.logo?.url || '',
    check_required: raw.invoice?.method?.check_required ?? false,
    redirectUrl: isRedirectUrl && !isNspkLink ? address : undefined,
    deeplink,
    invoice: raw.invoice?.otp
      ? {
          otp: {
            time_send: raw.invoice?.otp?.time_send ?? null,
            expired_sec: raw.invoice?.otp?.expired_sec ?? null,
            resend_sec: raw.invoice?.otp?.resend_sec ?? null,
          },
        }
      : undefined,
  };
}

class ApiService {
  private async request<T>(endpoint: string, options?: RequestInit): Promise<T> {
    if (!API_BASE_URL) {
      throw new Error('VITE_LARAVEL_APP_HOST is not set (empty)');
    }
    const url = `${API_BASE_URL}${endpoint}`;
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
      ...options,
    });

    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }

    return response.json();
  }

  async fetchTransaction(orderId: string): Promise<ApiResponse<OrderData>> {
    const endpoint = isCalypsoPaymentsApi ? `/${orderId}/status/` : `/${orderId}`;
    const raw = await this.request<any>(endpoint);
    const payload = raw.result ?? raw.data ?? raw;
    return {
      ...raw,
      data: adaptOrderData(payload),
      success: raw.success ?? true,
    };
  }

  async updateTransactionStatus(orderId: string, status: string): Promise<ApiResponse<any>> {
    const endpoint = isCalypsoPaymentsApi ? `/${orderId}/status/` : `/${orderId}/status`;
    return this.request<ApiResponse<any>>(endpoint, {
      method: 'PATCH',
      body: JSON.stringify({ status: isCalypsoPaymentsApi ? normalizeCalypsoStatusForApi(status) : status }),
    });
  }

  async uploadFile(orderId: string, file: File): Promise<ApiResponse<any>> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('status', isCalypsoPaymentsApi ? 'checking' : 'in_check');
    formData.append('_method', 'PATCH');

    const response = await fetch(statusEndpoint(orderId), {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      throw new Error(`Upload failed! Status: ${response.status}`);
    }

    return response.json();
  }

  async getOrderMethods(orderId: string, currency: string): Promise<any[]> {
    const prefix = API_BASE_URL.endsWith('/orders') ? '' : '/orders';
    const response = await this.request<any>(`${prefix}/${orderId}/methods?currency=${currency}`);
    return response.data || [];
  }

  async createInvoice(
    orderId: string,
    method: string,
    cardData?: {
      card_number?: string;
      expiry_date?: string;
      cvv?: string;
      holder?: string;
      card?: {
        number?: string;
        expiry?: string;
        cvv?: string;
        holder?: string;
      };
    },
    payerData?: {
      fingerprint?: string;
      userIp?: string;
      customerName?: string;
      phone?: string;
      email?: string;
    }
  ): Promise<any> {
    const prefix = API_BASE_URL.endsWith('/orders') ? '' : '/orders';
    const body: any = { method };

    // Если переданы данные карты, добавляем их в тело запроса
    if (cardData) {
      if (cardData.card_number) {
        // Формат с полями card_number, expiry_date, cvv, holder
        body.card_number = cardData.card_number;
        body.expiry_date = cardData.expiry_date;
        body.cvv = cardData.cvv;
        if (cardData.holder) {
          body.holder = cardData.holder;
        }
      } else if (cardData.card) {
        // Формат с объектом card
        body.card = {
          number: cardData.card.number,
          expiry: cardData.card.expiry,
          cvv: cardData.card.cvv,
          holder: cardData.card.holder,
        };
      }
    }

    // Если переданы payer данные, добавляем их
    if (payerData) {
      body.payer = {};
      if (payerData.fingerprint) {
        body.payer.fingerprint = payerData.fingerprint;
      }
      if (payerData.userIp) {
        body.payer.userIp = payerData.userIp;
      }
      if (payerData.customerName) {
        body.payer.customerName = payerData.customerName;
      }
      if (payerData.phone) {
        body.payer.phone = payerData.phone;
      }
      if (payerData.email) {
        body.payer.email = payerData.email;
      }
    }

    return this.request<any>(`${prefix}/${orderId}/payments`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async uploadUtr(orderId: string, utr: string): Promise<ApiResponse<any>> {
    const url = statusEndpoint(orderId);

    const response = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        status: isCalypsoPaymentsApi ? 'checking' : 'in_check',
        utr,
      }),
    });

    if (!response.ok) {
      throw new Error(`Upload UTR failed! Status: ${response.status}`);
    }

    return response.json();
  }

  /**
   * Отправка OTP на подтверждение.
   * Бэкенд возвращает success/message и data с полями time_send/expired_sec/resend_sec.
   */
  async submitOtp(
    orderId: string,
    otp: string
  ): Promise<ApiResponse<{ time_send?: string | null; expired_sec?: number | null; resend_sec?: number | null }>> {
    const url = statusEndpoint(orderId);

    const response = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        status: isCalypsoPaymentsApi ? 'checking' : 'in_check',
        otp,
      }),
    });

    const json = await response.json();

    if (!response.ok) {
      const err: any = new Error((json as any)?.message ?? `Submit OTP failed! Status: ${response.status}`);
      err.response = json;
      throw err;
    }

    return json;
  }

  /**
   * Повторная отправка OTP (тот же endpoint, тело { resend_otp: true }).
   * Бэкенд возвращает success/message и data с time_send/expired_sec/resend_sec.
   */
  async resendOtp(
    orderId: string
  ): Promise<ApiResponse<{ time_send?: string | null; expired_sec?: number | null; resend_sec?: number | null }>> {
    const url = statusEndpoint(orderId);

    const response = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        status: isCalypsoPaymentsApi ? 'checking' : 'in_check',
        resend_otp: true,
      }),
    });

    const json = await response.json();

    if (!response.ok) {
      const err: any = new Error((json as any)?.message ?? `Resend OTP failed! Status: ${response.status}`);
      err.response = json;
      throw err;
    }

    return json;
  }

  async sendDisputeMessage(orderId: string, reason: string, email: string, file?: File): Promise<ApiResponse<any>> {
    try {
      // Используем endpoint /status с JSON данными
      const url = statusEndpoint(orderId);

      // Создаем объект с данными согласно API документации
      const disputeData: any = {
        status: 'dispute',
        email: email,
        reason: reason
      };

      // Если есть файл, конвертируем его в base64
      if (file) {
        const base64 = await this.fileToBase64(file);
        disputeData.file = base64;
      }

      const response = await fetch(url, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(disputeData),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Dispute submission failed! Status: ${response.status}, Message: ${errorText}`);
      }

      const result = await response.json();
      return result;
    } catch (error) {
      // Ошибки отправки обращения в продакшене пробрасываем без логов в консоль
      throw error;
    }
  }

  // Вспомогательный метод для конвертации файла в base64
  private fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64 = reader.result as string;
        // Убираем префикс "data:image/jpeg;base64," и оставляем только base64
        const base64Data = base64.split(',')[1];
        resolve(base64Data);
      };
      reader.onerror = error => reject(error);
    });
  }
}

export const apiService = new ApiService();
