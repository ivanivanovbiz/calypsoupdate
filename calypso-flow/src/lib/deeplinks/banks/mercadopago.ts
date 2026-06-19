interface MercadoPagoParams {
  account: string;
  amount: string;
}

const BANK_NAME = 'Mercado Pago';

export const buildForMercadoPago = ({ account, amount }: MercadoPagoParams): string[] => {
  const rawAccount = String(account ?? '').trim();
  const normalizedAccount = rawAccount.replace(/\s+/g, '');
  if (!normalizedAccount) {
    return [];
  }

  const numericAmount = Number(String(amount ?? '').replace(/[^\d.]/g, ''));
  const formattedAmount = Number.isFinite(numericAmount) ? numericAmount.toFixed(2) : undefined;

  const accountPayload = {
    id: normalizedAccount,
    type: 'cvu',
    bankName: BANK_NAME,
  };

  const encodedAccount = encodeURIComponent(JSON.stringify(accountPayload));
  const base = `mercadopago://money-out/transfers/unified/input?flow_id=start_new_transfer&account=${encodedAccount}`;
  const deeplink = formattedAmount ? `${base}&amount=${encodeURIComponent(formattedAmount)}` : base;

  return [deeplink];
};
