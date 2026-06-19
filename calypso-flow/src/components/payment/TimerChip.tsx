import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ClockIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { usePaymentViewTheme } from "./PaymentViewThemeContext";

interface TimerChipProps {
  expiresInSeconds: number;
  /** Если задано — таймер стартует с этого значения (например, рассчитанного от expiresAt). */
  initialRemainingSeconds?: number;
  onExpire?: () => void;
  asRow?: boolean;
  label?: string;
}

const TimerChip: React.FC<TimerChipProps> = ({
  expiresInSeconds,
  initialRemainingSeconds,
  onExpire,
  asRow = false,
  label,
}) => {
  const [remaining, setRemaining] = useState(initialRemainingSeconds ?? expiresInSeconds);
  const { t } = useTranslation();
  const theme = usePaymentViewTheme();
  const onExpireRef = useRef(onExpire);
  const timerLabel = label ?? t("paymentView.timerLabel", "Время до оплаты");

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    const start = initialRemainingSeconds ?? expiresInSeconds;
    setRemaining(start);

    // Если уже истекло — сразу уведомляем и не запускаем интервал
    if (start <= 0) {
      onExpireRef.current?.();
      return;
    }

    const interval = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onExpireRef.current?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [expiresInSeconds, initialRemainingSeconds]);

  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const isLow = remaining < 60;
  const pct = (remaining / expiresInSeconds) * 100;
  const timeStr = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  if (asRow) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
        className="px-4 py-2"
      >
        <div className="rounded-2xl bg-white dark:bg-gray-800/50 border border-gray-100 dark:border-gray-700/50 overflow-hidden shadow-sm">
          <div className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="text-xs text-gray-500 dark:text-gray-400">
              {timerLabel}
            </span>
            <span
              className={`text-xs font-semibold tabular-nums ${
                isLow ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-gray-100"
              }`}
            >
              {timeStr}
            </span>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.5 }}
      className="flex justify-center px-5"
    >
      <div
        className={`inline-flex items-center gap-2.5 px-4 md:px-5 py-2.5 md:py-3 rounded-full border transition-colors duration-500 ${
          isLow
            ? "bg-red/10 dark:bg-red-darkDefault/10 border-red/30 dark:border-red-darkDefault/30 text-red dark:text-red-darkDefault"
            : "bg-lightBackgroundBlocks dark:bg-gray3-dark border-whiteDefault dark:border-darkBorder text-gray2-light dark:text-gray2-dark"
        }`}
      >
        <ClockIcon className="w-4 h-4 md:w-5 md:h-5 flex-shrink-0" />
        <span className="text-xs md:text-sm font-medium">
          {timerLabel}{" "}
          {timeStr}
        </span>
        <div className="rounded-full overflow-hidden w-12 md:w-16 h-1 bg-whiteDefault dark:bg-darkBorder">
          <motion.div
            className={`h-full rounded-full ${
              isLow
                ? "bg-red dark:bg-red-darkDefault"
                : theme === "red"
                  ? "bg-red dark:bg-red-darkDefault"
                  : theme === "green"
                    ? "bg-[#63db37] dark:bg-[#63db37]"
                    : "bg-accent dark:bg-accent-darkDefault"
            }`}
            style={{ width: `${pct}%` }}
            transition={{ duration: 0.5 }}
          />
        </div>
      </div>
    </motion.div>
  );
};

export default TimerChip;
