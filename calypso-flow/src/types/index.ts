export interface OrderData {
  order_id: string;
  external_id: string;
  amount: string;
  number: string;
  name: string;
  currency: string;
  method: string;
  methodCode?: string;
  ps?: string;
  bankName: string;
  bankCode: string;
  senderBank?: string;
  senderBankName?: string;
  senderBankLogo?: string;
  senderBankMemberId?: string;
  created_at: string;
  expired_at?: string;
  state: TransactionState;
  status: string;
  message: string;
  success_uri?: string;
  fail_uri?: string;
  logo_url?: string;
  check_required?: boolean;
  redirectUrl?: string; // URL для редиректа (используется в NSPK и других методах)
  deeplink?: string; // Универсальная ссылка (например, T-Pay link)
  invoice?: {
    otp?: {
      time_send?: string | null;
      expired_sec?: number | string | null;
      resend_sec?: number | string | null;
    } | null;
  } | null;
}

export type TransactionState = 'created' | 'pending' | 'checking' | 'in_check' | 'finished' | 'success' | 'canceled' | 'expired' | 'dispute' | 'failed';

export interface TransactionStatus {
  status: 'success' | 'failed' | 'canceled' | 'expired' | 'dispute';
  amount: string;
  currency: string;
  redirectUri?: string;
  number: string;
  orderId: string;
}

export interface UploadState {
  fileUploaded: boolean;
  uploadError: string | null;
  isUploading: boolean;
}

export interface AnalyticsEvent {
  category: string;
  action: string;
  label?: string;
  value?: number;
}

export interface BankInfo {
  name: string;
  code: string;
  logo?: string;
}

export interface PaymentDetails {
  number: string;
  amount: string;
  name: string;
  bankName: string;
  currency: string;
  bankLogo?: string;
}

export interface ApiResponse<T> {
  data: T;
  success: boolean;
  message?: string;
} 
