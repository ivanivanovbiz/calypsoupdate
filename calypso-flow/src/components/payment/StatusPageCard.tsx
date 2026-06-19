import type { PropsWithChildren } from "react";

import PaymentContainer from "./PaymentContainer";
import PaymentHeader from "./PaymentHeader";

type StatusPageCardProps = PropsWithChildren<{
  title: string;
  subtitle: string;
  containerVariant?: "default" | "light" | "transparent";
}>;

const StatusPageCard = ({ title, subtitle, children, containerVariant = "light" }: StatusPageCardProps) => {
  return (
    <PaymentContainer variant={containerVariant}>
      <PaymentHeader title={title} subtitle={subtitle} variant="light" />
      {children}
    </PaymentContainer>
  );
};

export default StatusPageCard;

