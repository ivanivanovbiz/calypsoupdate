import React, { ReactNode } from "react";
import { useTranslation } from "react-i18next";

interface TransactionInfoProps {
  order_id: ReactNode;
  amount: string;
  currency: string;
}

const TransactionId: React.FC<TransactionInfoProps> = ({ order_id }) => {
  const { t } = useTranslation();

  return (
    <div className="transaction-info flex py-1.5 px-2.5 items-center text-lightText rounded-lg mb-5 gap-2 w-full">
      <div className="flex items-center justify-between w-full">
        <div>
          <p className="text-[13px] font-semibold text-gray2-light dark:text-gray2-dark">
            {t("mainBlock.idTransaction")}
          </p>
        </div>
        <div className="flex gap-2 items-center">
          <h6 className="text-[13px] font-semibold text-gray2-light dark:text-gray2-dark">
            {order_id}
          </h6>
        </div>
      </div>
    </div>
  );
};

export default TransactionId;
