import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { useTheme } from "../../providers/ThemeProvider";
import { useAccentClasses, usePaymentViewTheme } from "./PaymentViewThemeContext";

interface QRCodeDisplayProps {
  value: string;
  size?: number;
}

const QRCodeDisplay: React.FC<QRCodeDisplayProps> = ({ value, size }) => {
  const { isDarkMode } = useTheme();
  const theme = usePaymentViewTheme();
  const { bgTint, bgTintDark, border, borderDark } = useAccentClasses();
  const qrFgColor = isDarkMode ? "#ffffff" : "hsl(220, 25%, 12%)";
  const [responsiveSize, setResponsiveSize] = useState(200);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 768px)");
    const updateSize = () => {
      setResponsiveSize(mediaQuery.matches ? 240 : 200);
    };
    updateSize();
    mediaQuery.addEventListener("change", updateSize);
    return () => mediaQuery.removeEventListener("change", updateSize);
  }, []);

  const rgb =
    theme === "red"
      ? "255, 59, 48"
      : theme === "green"
      ? "99, 219, 55"
      : "0, 122, 255";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.3 }}
      className="flex justify-center px-5 py-5"
    >
      <div className="relative">
        {/* Rotating gradient ring behind QR */}
        <motion.div
          className="absolute -inset-4 rounded-3xl opacity-40"
          style={{
            background: `conic-gradient(from 0deg, rgba(${rgb}, 0.2), rgba(${rgb}, 0.05), rgba(${rgb}, 0.2), rgba(${rgb}, 0.05))`,
          }}
          animate={{ rotate: 360 }}
          transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
        />

        {/* Soft outer glow */}
        <motion.div
          className={`absolute -inset-3 rounded-3xl ${bgTint} ${bgTintDark} blur-xl pointer-events-none`}
          animate={{ opacity: [0.4, 0.8, 0.4] }}
          transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* QR container with breathing animation */}
        <motion.div
          className={`relative p-5 rounded-3xl bg-lightBackground dark:bg-base-dark border ${border} ${borderDark} shadow-lg`}
          style={{ boxShadow: `0 8px 32px rgba(${rgb}, 0.08)` }}
          animate={{
            boxShadow: [
              `0 8px 32px rgba(${rgb}, 0.08)`,
              `0 12px 48px rgba(${rgb}, 0.16)`,
              `0 8px 32px rgba(${rgb}, 0.08)`,
            ],
          }}
          transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
        >
          {/* Animated corner accents */}
          {[
            "top-0 left-0 border-t-2 border-l-2 rounded-tl-3xl",
            "top-0 right-0 border-t-2 border-r-2 rounded-tr-3xl",
            "bottom-0 left-0 border-b-2 border-l-2 rounded-bl-3xl",
            "bottom-0 right-0 border-b-2 border-r-2 rounded-br-3xl",
          ].map((pos, i) => (
            <motion.div
              key={i}
              className={`absolute w-7 h-7 ${border.replace('/20', '')} ${borderDark.replace('/20', '')} ${pos}`}
              animate={{ opacity: [0.5, 1, 0.5] }}
              transition={{
                duration: 2.5,
                repeat: Infinity,
                ease: "easeInOut",
                delay: i * 0.3,
              }}
            />
          ))}

          {/* Inner subtle ring */}
          <div className={`absolute inset-2 rounded-2xl border ${border.replace('/20', '/5')} ${borderDark.replace('/20', '/5')} pointer-events-none`} />

          <QRCodeSVG
            value={value}
            size={size ?? responsiveSize}
            bgColor="transparent"
            fgColor={qrFgColor}
            level="M"
            className="rounded-lg relative z-10"
          />

        </motion.div>

        {/* Scan line effect */}
        <motion.div
          className="absolute left-4 right-4 h-0.5 rounded-full z-30 pointer-events-none"
          style={{
            background: `linear-gradient(to right, transparent, rgba(${rgb}, 0.3), transparent)`,
          }}
          animate={{ top: ["15%", "85%", "15%"] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>
    </motion.div>
  );
};

export default QRCodeDisplay;
