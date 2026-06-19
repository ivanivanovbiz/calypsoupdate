import React from "react";
import { motion } from "framer-motion";
import { CheckCircleIcon, XCircleIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { useAccentClasses } from "./PaymentViewThemeContext";

interface PaymentActionsProps {
  onConfirmPaid?: () => void;
  onCancel?: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
}

const PaymentActions: React.FC<PaymentActionsProps> = ({
  onConfirmPaid,
  onCancel,
  confirmLabel,
  cancelLabel,
}) => {
  const { t } = useTranslation();
  const { bg, bgDark, shadow, shadowDark } = useAccentClasses();
  const confirmText = confirmLabel ?? t("paymentView.actions.iHavePaid", "Я оплатил");
  const cancelText = cancelLabel ?? t("paymentView.actions.cancel", "Отменить платёж");

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.7, duration: 0.4 }}
      className="px-5 py-3 md:py-4 space-y-2"
    >
      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        onClick={onConfirmPaid}
        className={`w-full py-4 md:py-5 rounded-2xl ${bg} ${bgDark} text-white font-semibold text-sm md:text-base shadow-lg ${shadow} ${shadowDark} hover:brightness-110 transition-all duration-200 flex items-center justify-center gap-2`}
      >
        <CheckCircleIcon className="w-4 h-4 md:w-5 md:h-5" />
        {confirmText}
      </motion.button>

      <motion.button
        type="button"
        whileTap={{ scale: 0.95 }}
        onClick={onCancel}
        className="w-full py-3 md:py-3.5 rounded-xl text-gray2-light dark:text-gray2-dark font-medium text-sm md:text-base hover:text-red dark:hover:text-red-darkDefault transition-colors flex items-center justify-center gap-2"
      >
        <XCircleIcon className="w-4 h-4 md:w-5 md:h-5" />
        {cancelText}
      </motion.button>
    </motion.div>
  );
};

export default PaymentActions;
