import React from "react";
import { motion } from "framer-motion";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { useAccentClasses } from "./PaymentViewThemeContext";

interface InstructionsListProps {
  instructions: string[];
  warning?: string;
  title?: string;
}

const InstructionsList: React.FC<InstructionsListProps> = ({ instructions, warning, title }) => {
  const { t } = useTranslation();
  const { text, textDark } = useAccentClasses();
  const titleText = title ?? t("paymentView.instructionsTitle", "Инструкция по оплате");
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.55, duration: 0.4 }}
      className="px-5 py-2 md:py-3"
    >
      <div className="rounded-2xl bg-lightBackgroundBlocks/50 dark:bg-gray3-dark/50 border border-whiteDefault/50 dark:border-darkBorder/50 p-4 md:p-5 space-y-2 md:space-y-2.5">
        <p className="text-xs md:text-sm font-semibold text-lightText dark:text-darkText mb-2">
          {titleText}
        </p>
        <ul className="space-y-1.5 md:space-y-2">
          {instructions.map((item, i) => (
            <li
              key={i}
              className="flex items-start gap-2 text-xs md:text-sm text-gray2-light dark:text-gray2-dark leading-relaxed"
            >
              <span className={`${text} ${textDark} font-bold mt-px`}>•</span>
              {item}
            </li>
          ))}
        </ul>
      </div>

      {warning && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7, duration: 0.4 }}
          className="mt-2 p-3 md:p-4 rounded-xl bg-red/10 dark:bg-red-darkDefault/10 border border-red/20 dark:border-red-darkDefault/20 flex items-start gap-2"
        >
          <ExclamationTriangleIcon className="w-4 h-4 md:w-5 md:h-5 text-red dark:text-red-darkDefault shrink-0 mt-0.5" />
          <p className="text-xs md:text-sm text-red dark:text-red-darkDefault leading-relaxed font-medium">
            {warning}
          </p>
        </motion.div>
      )}
    </motion.div>
  );
};

export default InstructionsList;
