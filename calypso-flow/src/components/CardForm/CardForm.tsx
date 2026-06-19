import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "../Button/Button.tsx";
import { InvoiceAmount } from "../PaymentMethodSelector/InvoiceAmount.tsx";
import LanguageSwitcher from "../LanguageSwitcher/LanguageSwitcher.tsx";
import "./CardForm.css";

interface CardFormProps {
  amount: string;
  currency: string;
  onSubmit: (cardData: {
    card_number: string;
    expiry_date: string;
    cvv: string;
    holder?: string;
  }) => void;
  loading?: boolean;
  showLanguageSwitcher?: boolean;
}


const CardForm: React.FC<CardFormProps> = ({
  amount,
  currency,
  onSubmit,
  loading = false,
  showLanguageSwitcher = false,
}) => {
  const { t } = useTranslation();
  const [cardNumber, setCardNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [cvv, setCvv] = useState("");
  const [holder, setHolder] = useState("");
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [errors, setErrors] = useState<{
    card_number?: string;
    expiry_date?: string;
    cvv?: string;
  }>({});

  const formatCardNumber = (value: string) => {
    const cleaned = value.replace(/\s/g, "");
    const formatted = cleaned.match(/.{1,4}/g)?.join(" ") || cleaned;
    return formatted.slice(0, 19);
  };

  const formatExpiryDate = (value: string) => {
    const cleaned = value.replace(/\D/g, "");
    if (cleaned.length >= 2) {
      return `${cleaned.slice(0, 2)}/${cleaned.slice(2, 4)}`;
    }
    return cleaned;
  };

  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatCardNumber(e.target.value);
    setCardNumber(formatted);
    if (errors.card_number) {
      setErrors((prev) => ({ ...prev, card_number: undefined }));
    }
  };

  const handleExpiryDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatExpiryDate(e.target.value);
    setExpiryDate(formatted);
    if (errors.expiry_date) {
      setErrors((prev) => ({ ...prev, expiry_date: undefined }));
    }
  };

  const handleCvvChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 4);
    setCvv(value);
    if (errors.cvv) {
      setErrors((prev) => ({ ...prev, cvv: undefined }));
    }
  };

  const validateForm = () => {
    const newErrors: typeof errors = {};
    const cleanedCardNumber = cardNumber.replace(/\s/g, "");

    if (!cleanedCardNumber || cleanedCardNumber.length < 13 || cleanedCardNumber.length > 19) {
      newErrors.card_number = "Номер карты должен содержать от 13 до 19 цифр";
    }

    if (!expiryDate || expiryDate.length !== 5) {
      newErrors.expiry_date = "Введите дату в формате MM/YY";
    } else {
      const [month] = expiryDate.split("/");
      const monthNum = parseInt(month, 10);
      if (monthNum < 1 || monthNum > 12) {
        newErrors.expiry_date = "Месяц должен быть от 01 до 12";
      }
    }

    if (!cvv || cvv.length < 3 || cvv.length > 4) {
      newErrors.cvv = "CVV должен содержать 3 или 4 цифры";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateForm()) {
      const cleanedCardNumber = cardNumber.replace(/\s/g, "");
      onSubmit({
        card_number: cleanedCardNumber,
        expiry_date: expiryDate,
        cvv: cvv,
        holder: holder.trim() || undefined,
      });
    }
  };

  return (
    <div className="flex flex-col gap-6 md:gap-8 items-center mx-auto my-0 w-full">
      {showLanguageSwitcher && (
        <div className="w-full flex justify-end mb-2">
          <LanguageSwitcher />
        </div>
      )}
      <InvoiceAmount amount={amount} currency={currency} />
      
      <form onSubmit={handleSubmit} className="w-full max-w-md">
        {/* Контейнер формы в стиле Details */}
        <div className="details-block flex flex-col py-4 px-4 text-lightText dark:text-darkText bg-lightBackground dark:bg-base-dark dark:border-darkBorder rounded-2xl border border-whiteDefault shadow-[0_0_20px_rgba(0,0,0,0.1)] gap-3 w-full">
          {/* Номер карты */}
          <div className="space-y-2">
            <label className="block text-[13px] font-semibold text-gray2-light dark:text-gray2-dark">
              {t("mainBlock.cardForm.cardNumber", "Номер карты")}
            </label>
            <div 
              className={`box-border flex items-center px-4 md:px-5 w-full h-[52px] md:h-[55px] bg-white dark:bg-base-dark border rounded-[12px] md:rounded-[14px] shadow-[0_2px_8px_rgba(0,0,0,0.08)] md:shadow-[0_4px_20px_rgba(0,0,0,0.1)] transition-all ${
                focusedField === 'card_number' 
                  ? 'border-accent shadow-[0_0_0_3px_rgba(0,122,255,0.1)]' 
                  : errors.card_number 
                    ? 'border-red' 
                    : 'border-whiteDefault dark:border-darkBorder'
              }`}
            >
              <input
                type="text"
                value={cardNumber}
                onChange={handleCardNumberChange}
                onFocus={() => setFocusedField('card_number')}
                onBlur={() => setFocusedField(null)}
                placeholder={t("mainBlock.cardForm.cardNumberPlaceholder", "0000 0000 0000 0000")}
                className="w-full bg-transparent text-[17px] font-bold leading-[23px] tracking-[-0.02em] text-gray-light dark:text-gray-dark outline-none placeholder:text-[rgba(128,128,128,0.55)]"
                maxLength={19}
              />
            </div>
            {errors.card_number && (
              <p className="text-red text-[13px] px-1">{errors.card_number}</p>
            )}
          </div>

          {/* Срок действия и CVV */}
          <div className="flex flex-col sm:flex-row gap-4 sm:gap-4">
            <div className="flex-1 space-y-2">
              <label className="block text-[13px] font-semibold text-gray2-light dark:text-gray2-dark">
                {t("mainBlock.cardForm.expiryDate", "Срок действия")}
              </label>
              <div 
                className={`box-border flex items-center px-4 md:px-5 w-full h-[52px] md:h-[55px] bg-white dark:bg-base-dark border rounded-[12px] md:rounded-[14px] shadow-[0_2px_8px_rgba(0,0,0,0.08)] md:shadow-[0_4px_20px_rgba(0,0,0,0.1)] transition-all ${
                  focusedField === 'expiry_date' 
                    ? 'border-accent shadow-[0_0_0_3px_rgba(0,122,255,0.1)]' 
                    : errors.expiry_date 
                      ? 'border-red' 
                      : 'border-whiteDefault dark:border-darkBorder'
                }`}
              >
                <input
                  type="text"
                  value={expiryDate}
                  onChange={handleExpiryDateChange}
                  onFocus={() => setFocusedField('expiry_date')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={t("mainBlock.cardForm.expiryDatePlaceholder", "MM/YY")}
                  className="w-full bg-transparent text-[17px] font-bold leading-[23px] tracking-[-0.02em] text-gray-light dark:text-gray-dark outline-none placeholder:text-[rgba(128,128,128,0.55)]"
                  maxLength={5}
                />
              </div>
              {errors.expiry_date && (
                <p className="text-red text-[13px] px-1">{errors.expiry_date}</p>
              )}
            </div>

            <div className="flex-1 space-y-2">
              <label className="block text-[13px] font-semibold text-gray2-light dark:text-gray2-dark">
                {t("mainBlock.cardForm.cvv", "CVV")}
              </label>
              <div 
                className={`box-border flex items-center px-4 md:px-5 w-full h-[52px] md:h-[55px] bg-white dark:bg-base-dark border rounded-[12px] md:rounded-[14px] shadow-[0_2px_8px_rgba(0,0,0,0.08)] md:shadow-[0_4px_20px_rgba(0,0,0,0.1)] transition-all ${
                  focusedField === 'cvv' 
                    ? 'border-accent shadow-[0_0_0_3px_rgba(0,122,255,0.1)]' 
                    : errors.cvv 
                      ? 'border-red' 
                      : 'border-whiteDefault dark:border-darkBorder'
                }`}
              >
                <input
                  type="text"
                  value={cvv}
                  onChange={handleCvvChange}
                  onFocus={() => setFocusedField('cvv')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={t("mainBlock.cardForm.cvvPlaceholder", "123")}
                  className="w-full bg-transparent text-[17px] font-bold leading-[23px] tracking-[-0.02em] text-gray-light dark:text-gray-dark outline-none placeholder:text-[rgba(128,128,128,0.55)]"
                  maxLength={4}
                />
              </div>
              {errors.cvv && (
                <p className="text-red text-[13px] px-1">{errors.cvv}</p>
              )}
            </div>
          </div>

          {/* Имя держателя */}
          <div className="space-y-2">
            <label className="block text-[13px] font-semibold text-gray2-light dark:text-gray2-dark">
              {t("mainBlock.cardForm.holder", "Имя держателя карты")} 
              <span className="text-[13px] font-normal text-gray2-light dark:text-gray2-dark">
                {" "}({t("mainBlock.cardForm.optional", "необязательно")})
              </span>
            </label>
            <div 
              className={`box-border flex items-center px-4 md:px-5 w-full h-[52px] md:h-[55px] bg-white dark:bg-base-dark border rounded-[12px] md:rounded-[14px] shadow-[0_2px_8px_rgba(0,0,0,0.08)] md:shadow-[0_4px_20px_rgba(0,0,0,0.1)] transition-all ${
                focusedField === 'holder' 
                  ? 'border-accent shadow-[0_0_0_3px_rgba(0,122,255,0.1)]' 
                  : 'border-whiteDefault dark:border-darkBorder'
              }`}
            >
              <input
                type="text"
                value={holder}
                onChange={(e) => setHolder(e.target.value)}
                onFocus={() => setFocusedField('holder')}
                onBlur={() => setFocusedField(null)}
                placeholder={t("mainBlock.cardForm.holderPlaceholder", "IVAN IVANOV")}
                className="w-full bg-transparent text-[17px] font-bold leading-[23px] tracking-[-0.02em] text-gray-light dark:text-gray-dark outline-none placeholder:text-[rgba(128,128,128,0.55)]"
              />
            </div>
          </div>

          {/* Кнопка оплаты */}
          <div className="pt-2">
            <Button
              type="submit"
              fullWidth
              size="lg"
              variant="primaryBlue"
              disabled={loading}
              className="h-[52px] md:h-[55px]"
            >
              {loading
                ? t("mainBlock.Loading", "Загрузка...")
                : t("mainBlock.buttons.pay", "Оплатить")}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default CardForm;
