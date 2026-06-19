import React, { ReactNode } from "react";

type ButtonVariant =
  | "primaryBlue" // Синяя заливка (#007AFF)
  | "primaryRed" // Синяя заливка (#FF3B30)
  | "secondaryBlue" // Прозрачная с синей рамкой (#007AFF26)
  | "secondaryRed" // Красная заливка (#FF3B30)
  | "tertiaryBlue" // Без фона, синий текст (#007AFF)
  | "tertiaryRed" // Без фона, красный текст (#FF3B30)
  | "disabled"; // Состояние disabled (#7878801F)

type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  iconPosition?: "left" | "right";
  fullWidth?: boolean;
  NewIcon?: React.FunctionComponent<React.SVGProps<SVGSVGElement>>;
}

const Button: React.FC<ButtonProps> = ({
  variant = "primary",
  size = "md",
  icon,
  iconPosition = "left",
  fullWidth = false,
  className = "",
  NewIcon,
  children,
  disabled,
  ...props
}) => {
  const baseClasses = [
    "inline-flex items-center justify-center",
    "rounded-[14px]",
    "focus:outline-none",
    "transition-colors duration-200",
    "font-medium",
    "outline-none",
    "focus:outline-none",
    "focus:ring-0",
    "active:outline-none",
    fullWidth ? "w-full" : "",
    disabled ? "cursor-not-allowed bg-disabled bg-opacity-[12%]" : "",
  ].join(" ");

  // Классы размеров
  const sizeClasses = {
    sm: "px-3 py-1.5 text-sm text-[13px] font-semibold ",
    md: "px-4 py-2.5 text-[17px] font-bold ",
    lg: "px-6 py-3 text-[17px] font-bold ",
  }[size];

  // Классы вариантов
  const variantClasses = {
    primaryBlue: `bg-accent text-white ${!disabled && "hover:bg-accent-hover active:bg-accent-active"}`,
    primaryRed: `bg-red text-white ${!disabled && "hover:bg-red-hover active:bg-red-active"}`,
    secondaryBlue: `bg-accent-tinted text-accent ${!disabled && "hover:bg-accent-tinted-hover hover:text-accent active:bg-accent-tinted-active active:text-primaryBtnBlueActive dark:bg-accent-darkDefault dark:bg-opacity-[15%] dark:hover:text-accent-hover dark:active:text-accent-active dark:hover:bg-[rgba(0,112,235,0.20)]"}`,
    secondaryRed: `bg-red-tinted text-red ${!disabled && "hover:bg-red-tinted-hover hover:text-red-hover active:bg-red-tinted-active active:text-primaryBtnRedActive dark:bg-red-darkDefault dark:bg-opacity-[15%] dark:hover:text-red-hover dark:active:text-red-active dark:hover:bg-[rgba(235,48,38,0.20)]"}`,
    tertiaryBlue: `text-accent hover:text-accent-hover active:text-accent-active`,
    tertiaryRed: `hover:text-red-hover text-red active:text-red-active dark:text-red-darkDefault dark:hover:text-red-hover dark:active:text-red-active`,
    disabled:
      "bg-disabled text-disabledText bg-opacity-[12%] text-opacity-[55%] dark:bg-opacity-[22%]",
  }[disabled ? "disabled" : variant];

  // Классы иконок
  const iconClasses = `flex items-center `;

  // Определяем цвета для иконки
  const getIconColors = () => {
    switch (variant) {
      case "primaryBlue":
      case "secondaryBlue":
      case "tertiaryBlue":
        return { color: "#007AFF", hoverColor: "#0056b3" };
      case "primaryRed":
      case "secondaryRed":
      case "tertiaryRed":
        return { color: "#FF3B30", hoverColor: "#b91c1c" };
      default:
        return { color: "#808080", hoverColor: "#808080" };
    }
  };

  const { color, hoverColor } = getIconColors();

  const renderIcon = (icon: ReactNode) => {
    if (React.isValidElement(icon)) {
      // SVG-компонент с поддержкой color/hoverColor
      return React.cloneElement(icon as React.ReactElement, {
        color,
        hoverColor,
      });
    }
    // Строка (SVG-файл)
    return (
      <img
        src={icon as string}
        alt={typeof children === "string" ? children : "icon"}
      />
    );
  };

  return (
    <button
      className={`${baseClasses} gap-2 ${sizeClasses} ${variantClasses} ${className}`}
      disabled={disabled}
      {...props}
    >
      {icon && iconPosition === "left" && (
        <span className={iconClasses}>{renderIcon(icon)}</span>
      )}

      {NewIcon && iconPosition === "left" && (
        <NewIcon className="text-accent" />
      )}
      {children}
      {icon && iconPosition === "right" && (
        <span className={iconClasses}>{renderIcon(icon)}</span>
      )}
      {NewIcon && iconPosition === "right" && (
        <NewIcon className="text-accent" />
      )}
    </button>
  );
};

export default Button;
