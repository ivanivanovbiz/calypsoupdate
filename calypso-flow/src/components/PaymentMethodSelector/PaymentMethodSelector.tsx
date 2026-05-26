import { InvoiceAmount } from "./InvoiceAmount.tsx";
import { PaymentMethods } from "./PaymentMethods.tsx";
import LoaderDots from "../LoaderDots/LoaderDots.tsx";
import CardForm from "../CardForm/CardForm.tsx";
import LanguageSwitcher from "../LanguageSwitcher/LanguageSwitcher.tsx";

interface PaymentMethodSelectorProps {
  methods: any[];
  loading: boolean;
  error: string | null;
  onSelectMethod: (method: string) => void;
  onCardSubmit?: (cardData: {
    card_number: string;
    expiry_date: string;
    cvv: string;
    holder?: string;
  }) => void;
  invoiceCreated: boolean;
  orderData: { amount: string; currency: string };
  cardFormLoading?: boolean;
  showLanguageSwitcher?: boolean;
}

const PaymentMethodSelector = ({ 
  methods, 
  loading, 
  error, 
  onSelectMethod, 
  onCardSubmit,
  invoiceCreated, 
  orderData,
  cardFormLoading = false,
  showLanguageSwitcher = false,
}: PaymentMethodSelectorProps) => {
  // Если валюта AZN и нет метода, всегда показываем форму карты
  const isAZN = orderData.currency?.toUpperCase() === 'AZN';
  
  if (!invoiceCreated) {
    // Для AZN всегда показываем форму карты, если нет метода
    if (isAZN && onCardSubmit) {
      return (
        <CardForm
          amount={orderData.amount}
          currency={orderData.currency}
          onSubmit={onCardSubmit}
          loading={cardFormLoading}
          showLanguageSwitcher={showLanguageSwitcher}
        />
      );
    }
    
    // Для других валют показываем лоадер при загрузке
    if (loading) return <LoaderDots/>;
    if (error) return <div style={{color: 'red'}}>{error}</div>;
    
    if (!methods || methods.length === 0) return <div>Нет доступных методов оплаты</div>;
    return (
      <div>
        <main className="box-border flex flex-col gap-8 items-center mx-auto my-0 w-full">
          {showLanguageSwitcher && (
            <div className="w-full flex justify-end mb-2">
              <LanguageSwitcher />
            </div>
          )}
          <InvoiceAmount amount={orderData.amount} currency={orderData.currency} />
          <PaymentMethods methods={methods} onSelectMethod={onSelectMethod} />
        </main>
      </div>
    );
  }

  // После создания инвойса и обновления заказа показываем детали оплаты
  return (
    <div>
      <main className="box-border flex flex-col gap-8 items-center mx-auto my-0 w-full">
        {showLanguageSwitcher && (
          <div className="w-full flex justify-end mb-2">
            <LanguageSwitcher />
          </div>
        )}
        <InvoiceAmount amount={orderData.amount} currency={orderData.currency} />
        {/* Можно добавить другие детали оплаты, если нужно */}
      </main>
    </div>
  );
};

export default PaymentMethodSelector;
