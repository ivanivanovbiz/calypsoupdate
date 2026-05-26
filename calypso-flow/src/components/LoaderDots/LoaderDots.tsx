import React from "react";
import { t } from "i18next";
import AmountInfoBlock from "../../ui/AmountInfoBlock/AmountInfoBlock.tsx";

interface LoaderDotsProps {
  amount?: string;
  currency?: string;
  orderId?: string;
  number?: string;
  state?: string;
}

const LoaderDots: React.FC<LoaderDotsProps> = ({
  amount,
  currency,
  orderId,
  state,
}) => {
  const isCreating = state === 'created';

  return (
    <div className="flex flex-col items-center justify-center  h-[70vh] text-center">
      <div className="relative w-12 h-12">
        {[...Array(8)].map((_, i) => (
          <span
            key={i}
            className={`absolute w-2 h-2 bg-gray-500 rounded-full`}
            style={{
              top: "50%",
              left: "50%",
              transform: `rotate(${i * 45}deg) translate(20px)`,
              animation: "pulse 1.6s ease-in-out infinite",
              animationDelay: `${i * 0.2}s`,
              opacity: 0.6,
            }}
          />
        ))}
      </div>

      <div className="mt-12 mb-8">
        <p className="text-lg font-medium text-gray-800 dark:text-gray-100">
          {isCreating
            ? t("mainBlock.loaderStatus.creating")
            : t("mainBlock.loaderStatus.payment")}
        </p>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {t("mainBlock.loaderStatus.wait")}
        </p>
      </div>

      <AmountInfoBlock amount={amount} currency={currency} orderId={orderId} />

      <style>
        {`
          @keyframes pulse {
            0%, 100% { opacity: 0.6; }
            50% { opacity: 0; }
          }
        `}
      </style>
    </div>
  );
};

export default LoaderDots;
