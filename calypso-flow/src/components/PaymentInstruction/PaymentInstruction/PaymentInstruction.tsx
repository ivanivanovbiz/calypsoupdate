import React from "react";
import { useTranslation } from "react-i18next";

interface PaymentInstructionProps {
  method: string;
}

const PaymentInstruction: React.FC<PaymentInstructionProps> = ({ method }) => {
  const { t } = useTranslation();

  const isSBP = method.toLowerCase() === "sbp";

  // Get instruction based on method name
  const getInstructionText = (methodName: string): string => {
    const normalizedMethod = methodName.toLowerCase();
    const methodKey = `mainBlock.instruction.methods.${normalizedMethod}`;
    
    // Try to get translation for specific method, fallback to default
    const translation = t(methodKey, '');
    
    // If translation is empty or same as key, use default
    if (!translation || translation === methodKey) {
      return t("mainBlock.instruction.methods.default");
    }
    
    return translation;
  };

  const instructionText = getInstructionText(method);

  return (
    <div className="text-[13px] font-semibold grid grid-cols-1 gap-x-2">
      <span className="font-semibold text-gray2-light dark:text-gray2-dark">
        {instructionText}
      </span>
      <div className="flex">
        {isSBP && (
          <img src="/assets/methods/spb.svg" alt="SBP" className="w-1/12" />
        )}
        <div className="flex items-center ml-[-0.5rem]">
          {/* <strong
            className={`font-extrabold  text-gray2-light dark:text-gray2-dark ${!isSBP && "ml-2"}`}
          >
            {isSBP ? t("mainBlock.methodSpb") : t("mainBlock.methodCardNumber")}
          </strong> */}
          {/* <span className="ml-1 font-semibold text-gray2-light dark:text-gray2-dark">
            {t("mainBlock.instruction.instructionSuffix")}
          </span> */}
        </div>
      </div>
    </div>
  );
};

export default PaymentInstruction;
