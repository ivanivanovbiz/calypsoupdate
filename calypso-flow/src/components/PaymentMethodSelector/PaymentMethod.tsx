import Card from "../../assets/icons/MethodCard.svg";
import Crypto from "../../assets/icons/MethodCrypto.svg";
import Sber from "../../assets/icons/MethodSberPay.svg";
import SBP from "../../assets/icons/MethodSBP.svg";

interface PaymentMethodProps {
  title: string;
  description: string;
  iconType?: "sbp" | "sberpay" | "card" | "crypto" | string;
  onClick?: () => void;
}

export function PaymentMethod({
  title,
  description,
  iconType,
  onClick,
}: PaymentMethodProps) {
  const renderIcon = () => {
    switch (iconType) {
      case "sbp":
        return <img src={SBP} />;
      case "sberpay":
        return <img src={Sber} />;
      case "card":
        return <img src={Card} />;
      case "crypto":
        return <img src={Crypto} />;
      default:
        return null;
    }
  };

  return (
    <article
      className="group flex relative gap-4 items-center self-stretch hover:cursor-pointer  transition-transform"
      onClick={onClick}
    >
      <div className=" rounded-button group-hover:bg-accent-hover transition-all group-hover:bg-opacity-25 group-active:bg-accent-active group-active:bg-opacity-45">
        {renderIcon()}
      </div>
      <div className="flex relative flex-col gap-1 justify-center items-start flex-[1_0_0]">
        <h3 className="relative self-stretch text-lg font-bold tracking-tight dark:text-gray-dark text-gray-light group-hover:text-accent-hover group-active:text-accent-active">
          {title}
        </h3>
        <p className="relative self-stretch text-sm font-semibold tracking-normal dark:text-gray2-dark text-gray2-light group-hover:text-accent-hover group-active:text-accent-active">
          {description}
        </p>
      </div>
    </article>
  );
}
