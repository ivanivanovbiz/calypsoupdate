import React from "react";

interface PaymentContainerProps {
  children: React.ReactNode;
  variant?: "default" | "light" | "transparent";
}

const containerVariants: Record<NonNullable<PaymentContainerProps["variant"]>, string> = {
  default:
    "bg-lightBackground dark:bg-base-dark border border-whiteDefault dark:border-darkBorder shadow-[0_0_20px_0_rgba(0,0,0,0.1)]",
  light:
    "bg-lightBackground dark:bg-base-dark border border-whiteDefault dark:border-darkBorder shadow-[0_0_20px_0_rgba(0,0,0,0.1)]",
  transparent: "bg-transparent border border-transparent shadow-none",
};

const PaymentContainer: React.FC<PaymentContainerProps> = ({ children, variant = "default" }) => (
  <div
    className={`flex flex-col min-h-[500px] md:min-h-[560px] w-full max-w-[430px] md:max-w-[560px] lg:max-w-[620px] mx-auto rounded-2xl md:rounded-3xl overflow-hidden ${containerVariants[variant]}`}
  >
    {children}
  </div>
);

export default PaymentContainer;
