import React, { useState } from "react";
import { motion } from "framer-motion";
import { ClipboardDocumentIcon, CheckIcon } from "@heroicons/react/24/outline";
import { useAccentClasses } from "./PaymentViewThemeContext";

export interface PaymentInfoRow {
  label: string;
  value: string;
  accent?: boolean;
  copyable?: boolean;
  emphasis?: boolean;
  logoUrl?: string;
  logoAlt?: string;
}

interface PaymentInfoProps {
  rows: PaymentInfoRow[];
  notice?: string;
}

const PaymentInfo: React.FC<PaymentInfoProps> = ({ rows, notice }) => {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const { text, textDark, noticeBg, noticeBorder } = useAccentClasses();

  const handleCopy = (value: string, index: number) => {
    void navigator.clipboard.writeText(value);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.8, duration: 0.4 }}
      className="px-5 py-2"
    >
      <div className="rounded-2xl bg-lightBackgroundBlocks/50 dark:bg-gray3-dark/50 border border-whiteDefault/50 dark:border-darkBorder/50 divide-y divide-whiteDefault/30 dark:divide-darkBorder/30 overflow-hidden">
        {rows.map((row, i) => (
          <div key={i} className="flex items-center justify-between px-4 md:px-5 py-3 md:py-4">
            <span
              className={`${
                row.emphasis ? "text-xs md:text-sm font-medium" : "text-xs md:text-sm"
              } text-gray2-light dark:text-gray2-dark`}
            >
              {row.label}
            </span>
            <div className="flex items-center gap-2">
              {row.logoUrl && (
                <img
                  src={row.logoUrl}
                  alt={row.logoAlt ?? row.label}
                  className="w-5 h-5 rounded-sm"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              )}
              <span
                className={`text-right break-words max-w-[280px] md:max-w-[360px] ${
                  row.emphasis ? "text-sm md:text-base font-bold" : "text-xs md:text-sm font-semibold"
                } ${row.accent ? `${text} ${textDark}` : "text-lightText dark:text-darkText"}`}
              >
                {row.value}
              </span>
              {row.copyable && (
                <button
                  type="button"
                  onClick={() => handleCopy(row.value, i)}
                  className="text-gray2-light dark:text-gray2-dark hover:text-lightText dark:hover:text-darkText transition-colors p-0.5"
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
      </div>

      {notice && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1, duration: 0.4 }}
          className={`mt-3 p-3 rounded-xl ${noticeBg} ${noticeBorder} border`}
        >
          <p className="text-xs md:text-sm text-gray2-light dark:text-gray2-dark leading-relaxed">
            {notice}
          </p>
        </motion.div>
      )}
    </motion.div>
  );
};

export default PaymentInfo;
