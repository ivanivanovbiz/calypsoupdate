import React from "react";
import { motion } from "framer-motion";
import { BuildingOffice2Icon } from "@heroicons/react/24/outline";
import { useAccentClasses } from "./PaymentViewThemeContext";

interface PaymentMethodBadgeProps {
  method: string;
}

const PaymentMethodBadge: React.FC<PaymentMethodBadgeProps> = ({ method }) => {
  const { bgTint, bgTintDark, border, borderDark, text, textDark } = useAccentClasses();
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: 0.4, duration: 0.4 }}
      className="flex items-center justify-center gap-2 px-5 md:px-6"
    >
      <div className={`inline-flex items-center gap-2 px-4 md:px-5 py-2 md:py-2.5 rounded-full ${bgTint} ${bgTintDark} border ${border} ${borderDark}`}>
        <BuildingOffice2Icon className={`w-3.5 h-3.5 md:w-4 md:h-4 ${text} ${textDark}`} />
        <span className={`text-xs md:text-sm font-semibold ${text} ${textDark} uppercase tracking-wider`}>
          {method}
        </span>
      </div>
    </motion.div>
  );
};

export default PaymentMethodBadge;
