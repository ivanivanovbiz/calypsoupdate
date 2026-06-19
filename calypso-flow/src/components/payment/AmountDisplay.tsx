import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { useAccentClasses } from "./PaymentViewThemeContext";

interface AmountDisplayProps {
  cryptoAmount: string;
  cryptoCurrency: string;
  fiatAmount: string;
  fiatCurrency: string;
  label?: string;
}

const AmountDisplay: React.FC<AmountDisplayProps> = ({
  cryptoAmount,
  cryptoCurrency,
  fiatAmount: _fiatAmount,
  fiatCurrency,
  label,
}) => {
  const [displayed, setDisplayed] = useState(false);
  const { t } = useTranslation();
  const { textAmount, textAmountDark } = useAccentClasses();
  const amountLabel = label ?? t("paymentView.amountLabel", "Сумма к оплате");

  useEffect(() => {
    const timeoutId = setTimeout(() => setDisplayed(true), 300);
    return () => clearTimeout(timeoutId);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
      className="text-center py-6 px-5"
    >
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3, duration: 0.4 }}
        className="text-sm text-gray2-light dark:text-gray2-dark mb-1"
      >
        {amountLabel}
      </motion.p>

      <motion.div
        className="inline-flex items-baseline gap-2"
        animate={displayed ? { opacity: 1 } : { opacity: 0 }}
        transition={{ duration: 0.5 }}
      >
        <span className="text-lg font-medium text-gray2-light dark:text-gray2-dark">
          {fiatCurrency}
        </span>
        <span className={`text-4xl md:text-5xl font-bold ${textAmount} ${textAmountDark} tracking-tight`}>
          {cryptoAmount}
        </span>
        <span className="text-lg font-semibold text-gray2-light dark:text-gray2-dark">
          {cryptoCurrency}
        </span>
      </motion.div>
    </motion.div>
  );
};

export default AmountDisplay;
