import React from "react";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import { useAccentClasses } from "./PaymentViewThemeContext";
import LanguageSwitcher from "../LanguageSwitcher/LanguageSwitcher";

interface PaymentHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  variant?: "default" | "light";
  showLanguageSwitcher?: boolean;
}

const PaymentHeader: React.FC<PaymentHeaderProps> = ({
  title,
  subtitle,
  onBack,
  showLanguageSwitcher = true,
}) => {
  const { textAmount, textAmountDark } = useAccentClasses();
  return (
    <motion.header
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.1 }}
      className="sticky top-0 z-40 flex items-center justify-between px-4 md:px-6 pt-4 md:pt-6 pb-2 md:pb-3 bg-lightBackground/95 dark:bg-base-dark/95 backdrop-blur-sm border-b border-whiteDefault/30 dark:border-darkBorder/30 border-t-0 border-x-0"
    >
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 md:w-11 md:h-11 rounded-full flex items-center justify-center bg-lightBackgroundBlocks dark:bg-gray3-dark hover:bg-whiteDefault dark:hover:bg-darkBorder transition-colors"
        >
          <ArrowLeftIcon className="w-5 h-5 md:w-6 md:h-6 text-lightText dark:text-darkText" />
        </button>
      ) : (
        <div className="w-10 h-10 md:w-11 md:h-11" />
      )}

      <div className="text-center flex-1 min-w-0 flex flex-col items-center justify-center">
        <h1 className="text-base md:text-lg font-semibold text-lightText dark:text-darkText truncate max-w-full">
          {title}
        </h1>
        {subtitle && (
          <span className={`text-xs md:text-sm font-medium ${textAmount} ${textAmountDark} block mt-0.5`}>
            {subtitle}
          </span>
        )}
      </div>

      <div className="w-10 h-10 md:w-11 md:h-11 flex items-center justify-end flex-shrink-0">
        {showLanguageSwitcher ? <LanguageSwitcher /> : null}
      </div>
    </motion.header>
  );
};

export default PaymentHeader;
