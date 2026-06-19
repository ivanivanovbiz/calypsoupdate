import { createContext, useContext } from "react";

export type PaymentViewAccentTheme = "blue" | "red" | "green" | "yellow";

const PaymentViewThemeContext = createContext<PaymentViewAccentTheme>("blue");

export const PaymentViewThemeProvider = PaymentViewThemeContext.Provider;

export function usePaymentViewTheme(): PaymentViewAccentTheme {
  return useContext(PaymentViewThemeContext);
}

/** Цвета в rgba для инлайн-стилей (QR и т.д.) */
const ACCENT_RGBA = {
  blue: { main: "0, 122, 255", light: "0, 122, 255" },
  red: { main: "255, 59, 48", light: "239, 49, 36" },
  green: { main: "99, 219, 55", light: "129, 232, 96" },
  yellow: { main: "246, 196, 83", light: "255, 210, 98" },
} as const;

/** Классы для акцентного цвета в зависимости от темы (синий / красный Альфа-Банк) */
export function useAccentClasses(): {
  bg: string;
  bgDark: string;
  bgTint: string;
  bgTintDark: string;
  border: string;
  borderDark: string;
  text: string;
  textDark: string;
  shadow: string;
  shadowDark: string;
  /** Для подзаголовка и суммы (blue-600 / red-600) */
  textAmount: string;
  textAmountDark: string;
  /** Для notice-блока (фон /5, граница /10) */
  noticeBg: string;
  noticeBorder: string;
  /** rgba для инлайн-стилей: { main, light } */
  rgba: { main: string; light: string };
} {
  const theme = usePaymentViewTheme();
  if (theme === "red") {
    return {
      bg: "bg-red",
      bgDark: "dark:bg-red-darkDefault",
      bgTint: "bg-red/10",
      bgTintDark: "dark:bg-red-darkDefault/10",
      border: "border-red/20",
      borderDark: "dark:border-red-darkDefault/20",
      text: "text-red",
      textDark: "dark:text-red-darkDefault",
      shadow: "shadow-red/20",
      shadowDark: "dark:shadow-red-darkDefault/20",
      textAmount: "text-red-600",
      textAmountDark: "dark:text-red-400",
      noticeBg: "bg-red/5 dark:bg-red-darkDefault/5",
      noticeBorder: "border-red/10 dark:border-red-darkDefault/10",
      rgba: ACCENT_RGBA.red,
    };
  }

  if (theme === "green") {
    return {
      bg: "bg-[#63db37]",
      bgDark: "dark:bg-[#63db37]",
      bgTint: "bg-[#63db37]/10",
      bgTintDark: "dark:bg-[#63db37]/10",
      border: "border-[#63db37]/20",
      borderDark: "dark:border-[#63db37]/20",
      text: "text-[#63db37]",
      textDark: "dark:text-[#63db37]",
      shadow: "shadow-[#63db37]/20",
      shadowDark: "dark:shadow-[#63db37]/20",
      textAmount: "text-[#63db37]",
      textAmountDark: "dark:text-[#63db37]",
      noticeBg: "bg-[#63db37]/5 dark:bg-[#63db37]/5",
      noticeBorder: "border-[#63db37]/10 dark:border-[#63db37]/10",
      rgba: ACCENT_RGBA.green,
    };
  }

  if (theme === "yellow") {
    return {
      bg: "bg-[#f6c453]",
      bgDark: "dark:bg-[#f6c453]",
      bgTint: "bg-[#f6c453]/10",
      bgTintDark: "dark:bg-[#f6c453]/10",
      border: "border-[#f6c453]/20",
      borderDark: "dark:border-[#f6c453]/20",
      text: "text-[#f6c453]",
      textDark: "dark:text-[#f6c453]",
      shadow: "shadow-[#f6c453]/20",
      shadowDark: "dark:shadow-[#f6c453]/20",
      textAmount: "text-[#f6c453]",
      textAmountDark: "dark:text-[#f6c453]",
      noticeBg: "bg-[#f6c453]/5 dark:bg-[#f6c453]/5",
      noticeBorder: "border-[#f6c453]/10 dark:border-[#f6c453]/10",
      rgba: ACCENT_RGBA.yellow,
    };
  }

  return {
    bg: "bg-accent",
    bgDark: "dark:bg-accent-darkDefault",
    bgTint: "bg-accent/10",
    bgTintDark: "dark:bg-accent-darkDefault/10",
    border: "border-accent/20",
    borderDark: "dark:border-accent-darkDefault/20",
    text: "text-accent",
    textDark: "dark:text-accent-darkDefault",
    shadow: "shadow-accent/20",
    shadowDark: "dark:shadow-accent-darkDefault/20",
    textAmount: "text-blue-600",
    textAmountDark: "dark:text-blue-400",
    noticeBg: "bg-accent/5 dark:bg-accent-darkDefault/5",
    noticeBorder: "border-accent/10 dark:border-accent-darkDefault/10",
    rgba: ACCENT_RGBA.blue,
  };
}
