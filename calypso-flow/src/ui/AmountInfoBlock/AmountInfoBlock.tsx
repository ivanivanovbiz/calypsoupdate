import React from "react";
import { useTranslation } from "react-i18next";
import FormattedId from "../../components/FormattedId/FormattedId.tsx";
import { getCurrencySymbol } from "../../utils/currency";
import "./AmountInfoBlock.css";

interface AmountInfoBlockProps {
  amount?: string;
  currency?: string;
  orderId?: string;
}

const AmountInfoBlock: React.FC<AmountInfoBlockProps> = ({
  amount,
  currency,
  orderId,
}) => {
  const { t } = useTranslation();

  if (!amount || !currency || !orderId) return null;

  return (
    <div className="mb-16">
      <div className="bg-base-light amount-block dark:bg-base-dark  p-4 rounded-2xl w-[275px]  mx-auto">
        <div className="flex items-center justify-between border-b border-whiteDefault pb-1 mb-2 dark:border-darkBorder">
          <p className="text-[13px] text-gray2-light dark:text-gray2-dark mb-2 font-semibold">
            {t("mainBlock.finalStatus.amount")}
          </p>
          <p className="text-[13px] text-gray2-light dark:text-gray2-dark font-semibold">
            {amount}
            <span className="ml-2 text-gray2-light dark:text-gray2-dark font-semibold">
              {getCurrencySymbol(currency)}
            </span>
          </p>
        </div>
        <div className="flex items-center font-semibold justify-between text-[13px] text-gray2-light dark:text-gray2-dark">
          <p className="text-[13px] text-gray2-light dark:text-gray2-dark font-semibold">
            {t("mainBlock.finalStatus.transactionId")}
          </p>
          <FormattedId id={orderId} />
        </div>
      </div>
    </div>
  );
};

export default AmountInfoBlock;
