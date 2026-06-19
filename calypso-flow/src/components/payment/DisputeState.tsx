import { motion } from "framer-motion";
import { CheckCircleIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { useMemo } from "react";

interface DisputeStateProps {
  onReturn?: () => void;
}

const DisputeState = ({ onReturn }: DisputeStateProps) => {
  const { t } = useTranslation();

  const returnLabel = useMemo(
    () => t("mainBlock.buttons.backToSite", "Вернуться на сайт"),
    [t]
  );

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.4 }}
      className="flex-1 flex flex-col items-center justify-center px-8 py-16 text-center"
    >
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.2, duration: 0.5, type: "spring" }}
        className="w-20 h-20 rounded-full bg-blue-50 border-2 border-blue-500 flex items-center justify-center mb-6"
      >
        <CheckCircleIcon className="w-10 h-10 text-blue-500" />
      </motion.div>

      <motion.h2
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="text-lg font-semibold text-foreground mb-1"
      >
        {t("paymentView.states.dispute.title", "Обращение в поддержку")}
      </motion.h2>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="text-sm text-muted-foreground text-center mb-6 max-w-[280px]"
      >
        {t(
          "paymentView.states.dispute.description",
          "Ваше обращение принято в обработку. Мы свяжемся с вами в ближайшее время."
        )}
      </motion.p>

      {onReturn && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="w-full max-w-[280px]"
        >
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={onReturn}
            className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-colors"
          >
            {returnLabel}
          </motion.button>
        </motion.div>
      )}
    </motion.div>
  );
};

export default DisputeState;

