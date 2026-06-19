import { motion } from "framer-motion";
import {
  CheckIcon,
  ExclamationTriangleIcon,
  NoSymbolIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import PaymentInfo, { type PaymentInfoRow } from "./PaymentInfo";
import { useAccentClasses } from "./PaymentViewThemeContext";

export type PaymentStatusVariant = "pending" | "success" | "failed" | "canceled" | "expired";

interface PaymentStatusViewProps {
  variant: PaymentStatusVariant;
  amount: string;
  currency: string;
  paymentId: string;
  onReturn?: () => void;
  descriptionOverride?: string;
}

const PaymentStatusView = ({
  variant,
  amount,
  currency,
  paymentId,
  onReturn,
  descriptionOverride,
}: PaymentStatusViewProps) => {
  const { t } = useTranslation();
  const { bg, bgDark, shadow, shadowDark } = useAccentClasses();

  const infoRows: PaymentInfoRow[] = [
    {
      label: t("paymentView.info.amount", "Сумма"),
      value: `${amount} ${currency}`,
      accent: true,
    },
    {
      label: t("paymentView.info.paymentId", "ID платежа"),
      value: paymentId,
      copyable: true,
    },
  ];

  const config = {
    pending: {
      title: t("paymentView.states.pending.title", "На проверке"),
      description:
        descriptionOverride ||
        t(
          "paymentView.states.pending.description",
          "Ваш платёж проверяется. Обычно это занимает несколько минут."
        ),
      icon: (
        <div className="relative w-16 h-16">
          <motion.div
            className="absolute inset-0 rounded-full border-2 border-blue-500/20"
            animate={{ scale: [1, 1.2, 1], opacity: [0.5, 0.2, 0.5] }}
            transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.div
            className="absolute inset-2 rounded-full border-2 border-blue-500/30"
            animate={{ scale: [1, 1.15, 1], opacity: [0.6, 0.3, 0.6] }}
            transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
          />
          <motion.div
            className="absolute inset-4 rounded-full border-2 border-transparent border-t-blue-600"
            animate={{ rotate: 360 }}
            transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}
          />
        </div>
      ),
    },
    success: {
      title: t("paymentView.states.success.title", "Платёж подтверждён"),
      description: t("paymentView.states.success.description", "Ваш платёж успешно обработан."),
      icon: (
        <div className="w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-500 dark:border-emerald-400 flex items-center justify-center">
          <CheckIcon className="w-7 h-7 text-emerald-500" strokeWidth={2} />
        </div>
      ),
    },
    failed: {
      title: t("paymentView.states.failed.title", "Платёж не удался"),
      description: t(
        "paymentView.states.failed.description",
        "Не удалось завершить оплату. Попробуйте ещё раз или обратитесь в поддержку."
      ),
      icon: (
        <div className="w-14 h-14 rounded-full bg-red-50 dark:bg-red-500/10 border border-red-500 dark:border-red-400 flex items-center justify-center">
          <ExclamationTriangleIcon className="w-7 h-7 text-red-500" />
        </div>
      ),
    },
    canceled: {
      title: t("paymentView.states.canceled.title", "Сделка отменена"),
      description: t("paymentView.states.canceled.description", "Вы отменили сделку"),
      icon: (
        <div className="w-14 h-14 rounded-full bg-red-50 dark:bg-red-500/10 border border-red-500 dark:border-red-400 flex items-center justify-center">
          <NoSymbolIcon className="w-7 h-7 text-red-500" />
        </div>
      ),
    },
    expired: {
      title: t("paymentView.states.expired.title", "Срок оплаты истёк"),
      description: t("paymentView.states.expired.description", "Время на оплату вышло."),
      icon: (
        <div className="w-14 h-14 rounded-full bg-red-50 dark:bg-red-500/10 border border-red-500 dark:border-red-400 flex items-center justify-center">
          <ClockIcon className="w-7 h-7 text-red-500" />
        </div>
      ),
    },
  } as const;

  const { title, description, icon } = config[variant];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.4 }}
      className="flex-1 flex flex-col items-center text-center px-6 py-10"
    >
      <div className="mb-4">{icon}</div>
      <h2 className="text-lg font-semibold text-lightText dark:text-darkText mb-2">{title}</h2>
      <p className="text-sm text-gray2-light dark:text-gray2-dark mb-4 max-w-[320px]">{description}</p>

      {variant !== "pending" && (
        <div className="w-full max-w-[360px]">
          <PaymentInfo rows={infoRows} />
        </div>
      )}

      {variant !== "pending" && typeof onReturn === "function" && (
        <div className="w-full max-w-[320px] mt-2">
          <button
            type="button"
            onClick={onReturn}
            className={`w-full py-4 rounded-2xl ${bg} ${bgDark} text-white font-semibold text-sm shadow-lg ${shadow} ${shadowDark} hover:brightness-110 transition-all duration-200`}
          >
            {t("mainBlock.buttons.backToSite", "Вернуться на сайт")}
          </button>
        </div>
      )}
    </motion.div>
  );
};

export default PaymentStatusView;
