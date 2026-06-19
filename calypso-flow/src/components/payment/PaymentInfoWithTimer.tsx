import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { ClipboardDocumentIcon, CheckIcon } from "@heroicons/react/24/outline";
import { useAccentClasses } from "./PaymentViewThemeContext";
import type { PaymentInfoRow } from "./PaymentInfo";

interface PaymentInfoWithTimerProps {
  rows: PaymentInfoRow[];
  expiresInSeconds: number;
  onExpire?: () => void;
}

const PaymentInfoWithTimer = ({ rows, expiresInSeconds, onExpire }: PaymentInfoWithTimerProps) => {
  const { t } = useTranslation();
  const { text, textDark } = useAccentClasses();
  const [remaining, setRemaining] = useState(expiresInSeconds);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onExpire?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [expiresInSeconds, onExpire]);

  const handleCopy = (value: string, index: number) => {
    void navigator.clipboard.writeText(value);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const isLow = remaining < 60;
  const timeStr = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.5, duration: 0.4 }}
      className="px-4 py-2"
    >
      <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-800/50 divide-y divide-blue-100 dark:divide-blue-800/50 overflow-hidden">
        {rows.map((row, i) => (
          <div key={i} className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="text-xs text-gray-500 dark:text-gray-400">{row.label}</span>
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`text-xs font-semibold truncate max-w-[200px] ${
                  row.accent ? `${text} ${textDark}` : "text-gray-900 dark:text-gray-100"
                }`}
              >
                {row.value}
              </span>
              {row.copyable && (
                <button
                  type="button"
                  onClick={() => handleCopy(row.value, i)}
                  className="flex-shrink-0 transition-colors p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                >
                  {copiedIndex === i ? (
                    <CheckIcon className={`w-3.5 h-3.5 ${text} ${textDark}`} />
                  ) : (
                    <ClipboardDocumentIcon className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>
        ))}
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {t("paymentView.timerLabel", "Время до оплаты")}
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
};

export default PaymentInfoWithTimer;
