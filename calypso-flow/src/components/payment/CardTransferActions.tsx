import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { CheckCircleIcon, XCircleIcon } from "@heroicons/react/24/outline";

export interface CardTransferDeepLinkProps {
  senderBank?: string;
  amount?: string;
  phone?: string;
  method?: string;
  methodCode?: string;
  orderBankCode?: string;
  senderBankMemberId?: string;
}

interface CardTransferActionsProps {
  onConfirmPaid?: () => void;
  onCancel?: () => void;
  /** Пропсы для кнопки «Оплатить» из components/DeepLinkButton (открытие приложения банка) */
  deepLink?: CardTransferDeepLinkProps;
}

const CardTransferActions = ({ onConfirmPaid, onCancel }: CardTransferActionsProps) => {
  const { t } = useTranslation();
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.7, duration: 0.4 }}
      className="px-4 py-4 space-y-2"
    >
      <div className="space-y-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onConfirmPaid}
          className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2"
        >
          <CheckCircleIcon className="w-5 h-5 text-white" />
          {t("paymentView.actions.confirmTransfer", "Подтверждаю перевод")}
        </motion.button>
      </div>

      <motion.button
        type="button"
        whileTap={{ scale: 0.95 }}
        onClick={onCancel}
        className="w-full py-3 rounded-xl text-gray2-light dark:text-gray2-dark font-medium text-sm hover:text-red dark:hover:text-red-darkDefault transition-colors flex items-center justify-center gap-2"
      >
        <XCircleIcon className="w-4 h-4" />
        {t("paymentView.actions.cancel", "Отменить платёж")}
      </motion.button>
    </motion.div>
  );
};

export default CardTransferActions;
