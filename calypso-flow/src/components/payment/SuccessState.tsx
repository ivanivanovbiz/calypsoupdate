import { motion } from "framer-motion";
import { CheckIcon, ClipboardDocumentIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { useState } from "react";

interface SuccessStateProps {
  amount: string;
  currency: string;
  paymentId: string;
  onReturn?: () => void;
}

const SuccessState = ({ amount, currency, paymentId, onReturn }: SuccessStateProps) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const truncatePaymentId = (id: string, visibleChars = 3, tailChars = 6) => {
    if (!id) return "";
    if (id.length <= visibleChars + tailChars) return id;
    return `${id.slice(0, visibleChars)}...${id.slice(-tailChars)}`;
  };

  const handleCopy = () => {
    if (!paymentId) return;
    void navigator.clipboard.writeText(paymentId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.5 }}
      className="flex-1 flex flex-col items-center justify-center px-8 py-16 text-center"
    >
      <div className="relative w-20 h-20 mb-4">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200 }}
          className="w-20 h-20 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-500 dark:border-emerald-400 flex items-center justify-center shadow-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.5, duration: 0.3 }}
          >
            <CheckIcon className="w-7 h-7 text-emerald-500" strokeWidth={2} />
          </motion.div>
        </motion.div>
      </div>

      <motion.h2
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="text-lg font-semibold text-lightText dark:text-darkText mb-2"
      >
        {t("paymentView.states.success.title", "Платёж подтверждён")}
      </motion.h2>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.8 }}
        className="space-y-3 w-full max-w-[280px]"
      >
        <p className="text-sm text-gray2-light dark:text-gray2-dark">
          {t("paymentView.states.success.description", "Ваш платёж успешно обработан.")}
        </p>

        <div className="w-full max-w-[280px] rounded-2xl bg-lightBackgroundBlocks/60 dark:bg-gray3-dark/60 border border-whiteDefault/40 dark:border-darkBorder/40 divide-y divide-whiteDefault/30 dark:divide-darkBorder/30 overflow-hidden mb-8">
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-xs text-gray2-light dark:text-gray2-dark">{t("paymentView.info.amount", "Сумма")}</span>
            <span className="text-xs font-semibold text-lightText dark:text-darkText">
              {amount} {currency}
            </span>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-xs text-gray2-light dark:text-gray2-dark">{t("paymentView.info.paymentId", "ID платежа")}</span>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-lightText dark:text-darkText" title={paymentId}>
                {truncatePaymentId(paymentId)}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="text-gray2-light dark:text-gray2-dark hover:text-lightText dark:hover:text-darkText transition-colors"
                disabled={!paymentId}
                aria-label={t("paymentView.info.copyPaymentId", "Скопировать ID платежа")}
                title={
                  copied
                    ? t("paymentView.info.copied", "Скопировано")
                    : t("paymentView.info.copy", "Копировать")
                }
              >
                {copied ? (
                  <CheckIcon className="w-3.5 h-3.5 text-primary" />
                ) : (
                  <ClipboardDocumentIcon className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {typeof onReturn === "function" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.9 }}
            className="w-full max-w-[280px]"
          >
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={onReturn}
              className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-colors"
            >
              {t("mainBlock.buttons.backToSite", "Вернуться на сайт")}
            </motion.button>
          </motion.div>
        )}
      </motion.div>
    </motion.div>
  );
};

export default SuccessState;
