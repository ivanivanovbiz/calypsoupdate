import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "../Button/Button.tsx";
import { apiService } from "../../services/api";
import LoaderDots from "../LoaderDots/LoaderDots.tsx";

interface OtpFormProps {
  orderId: string;
  amount?: string;
  currency?: string;
  onOtpSubmitted: () => void;
}

const OtpForm: React.FC<OtpFormProps> = ({
  orderId,
  amount,
  currency,
  onOtpSubmitted,
}) => {
  const { t } = useTranslation();
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp.trim() || otp.length < 4) {
      setError(t("mainBlock.otpForm.invalidOtp", "Введите корректный OTP код"));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await apiService.submitOtp(orderId, otp.trim());
      onOtpSubmitted();
    } catch (e: any) {
      setError(e.message || t("mainBlock.otpForm.submitError", "Ошибка отправки OTP кода"));
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 6);
    setOtp(value);
    if (error) {
      setError(null);
    }
  };

  if (loading) {
    return (
      <LoaderDots
        amount={amount}
        currency={currency}
        orderId={orderId}
      />
    );
  }

  return (
    <div className="flex flex-col items-center justify-center w-full px-4">
      <form onSubmit={handleSubmit} className="w-full max-w-md space-y-4">
        <div className="space-y-2">
          <label className="text-[17px] font-bold text-gray2-light dark:text-gray2-dark text-center block">
            {t("mainBlock.otpForm.title", "Введите OTP код")}
          </label>
          <div className="box-border flex items-center px-4 w-full h-[55px] bg-white dark:bg-base-dark border border-[rgba(120,120,128,0.2)] rounded-[14px] shadow-[0_4px_20px_rgba(0,0,0,0.1)]">
            <input
              type="text"
              value={otp}
              onChange={handleOtpChange}
              placeholder={t("mainBlock.otpForm.placeholder", "000000")}
              className="w-full bg-transparent text-[17px] font-semibold leading-[23px] tracking-[-0.02em] text-gray2-light dark:text-gray2-dark outline-none placeholder:text-[rgba(128,128,128,0.55)] text-center"
              maxLength={6}
              autoFocus
            />
          </div>
          {error && (
            <p className="text-red text-sm text-center">{error}</p>
          )}
        </div>

        <div className="pt-4">
          <Button
            type="submit"
            fullWidth
            size="lg"
            variant="primaryBlue"
            disabled={!otp.trim() || otp.length < 4}
          >
            {t("mainBlock.buttons.submitOtp", "Отправить")}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default OtpForm;
