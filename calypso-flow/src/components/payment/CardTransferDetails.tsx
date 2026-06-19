import { useState } from "react";
import { motion } from "framer-motion";
import { ClipboardDocumentIcon, CheckIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";

interface CardTransferDetailsProps {
  cardNumber: string;
  bankName: string;
  recipientName: string;
  amount: string;
  currency: string;
}

const CardTransferDetails = ({ cardNumber, bankName, recipientName, amount, currency }: CardTransferDetailsProps) => {
  const { t } = useTranslation();
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const handleCopy = (value: string, field: string) => {
    void navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const fields = [
    {
      id: "card",
      label: t("paymentView.cardTransfer.cardLabel", "Детали перевода"),
      value: cardNumber,
      copyValue: cardNumber.replace(/\s/g, ""),
      copyable: true,
      mono: true,
    },
    {
      id: "bank",
      label: t("paymentView.cardTransfer.bankLabel", "Выберите банк получателя"),
      value: bankName,
      copyable: false,
    },
    {
      id: "recipient",
      label: t("paymentView.cardTransfer.recipientLabel", "Укажите имя получателя"),
      value: recipientName,
      copyValue: recipientName,
      copyable: true,
    },
    {
      id: "amount",
      label: t("paymentView.cardTransfer.amountLabel", "Переведите ровно следующую сумму:"),
      value: `${amount} ${currency}`,
      copyValue: amount.replace(/\s/g, ""),
      copyable: true,
      accent: true,
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
      className="px-4 py-2"
    >
      <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-800/50 divide-y divide-blue-100 dark:divide-blue-800/50 overflow-hidden shadow-sm">
        {fields.map((field, i) => (
          <motion.div
            key={field.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 + i * 0.05, duration: 0.35 }}
            className="px-3 py-2"
          >
            <span className="text-[11px] text-gray-500 dark:text-gray-400 leading-tight block">
              {field.label}
            </span>
            <div className="flex items-center justify-between mt-0.5 gap-2">
              <span
                className={`text-sm font-semibold text-gray-900 dark:text-gray-100 ${
                  field.accent ? "text-blue-600 dark:text-blue-400" : ""
                } ${field.mono ? "font-mono tracking-wide" : ""}`}
              >
                {field.value}
              </span>
              {field.copyable && (
                <button
                  type="button"
                  onClick={() => handleCopy(field.copyValue ?? field.value, field.id)}
                  className="w-8 h-8 rounded-lg bg-sky-100 dark:bg-sky-900/30 flex items-center justify-center hover:bg-sky-200 dark:hover:bg-sky-800/40 transition-colors flex-shrink-0"
                >
                  {copiedField === field.id ? (
                    <CheckIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  ) : (
                    <ClipboardDocumentIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  )}
                </button>
              )}
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
};

export default CardTransferDetails;
