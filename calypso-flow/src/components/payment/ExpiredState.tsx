import { motion } from "framer-motion";
import { ClockIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";

interface ExpiredStateProps {
  onReturn?: () => void;
}

const ExpiredState = ({ onReturn }: ExpiredStateProps) => {
  const { t } = useTranslation();

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.5 }}
      className="flex-1 flex flex-col items-center justify-center px-8 py-16 text-center"
    >
      <div className="relative w-20 h-20 mb-8">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, duration: 0.5, type: "spring" }}
          className="w-20 h-20 rounded-full bg-red-500/10 border-2 border-red-500/40 flex items-center justify-center"
        >
          <ClockIcon className="w-8 h-8 text-red-500" />
        </motion.div>
      </div>

      <h2 className="text-lg font-semibold text-lightText dark:text-darkText mb-2">
        {t("paymentView.states.expired.title", "Срок оплаты истёк")}
      </h2>
      <p className="text-sm text-gray2-light dark:text-gray2-dark max-w-[240px] mb-6">
        {t("paymentView.states.expired.description", "Время на оплату вышло.")}
      </p>

      {onReturn && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="w-full max-w-[280px] mt-2"
        >
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={onReturn}
            className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-colors"
          >
            {t("mainBlock.finalStatus.back", "Вернуться на сайт")}
          </motion.button>
        </motion.div>
      )}
    </motion.div>
  );
};

export default ExpiredState;
