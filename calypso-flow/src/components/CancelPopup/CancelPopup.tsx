// components/CancelPopup/CancelPopup.tsx

import React, { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Button from "../Button/Button";
import { useTranslation } from "react-i18next";
import CancelIcon from "../../assets/icons/cancelIcon.svg";

interface CancelPopupProps {
  isOpen: boolean;
  onClose: () => void;
  onCancelConfirm: () => void;
}

const CancelPopup: React.FC<CancelPopupProps> = ({
  isOpen,
  onCancelConfirm,
  onClose,
}) => {
  const { t } = useTranslation();

  // Блокировка скролла при открытии попапа
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }

    // Очистка при размонтировании компонента
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  // Обработчик клика на фон
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-500/55"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleBackdropClick}
        >
          <motion.div
            className="bg-whiteDefault px-7 dark:bg-base-dark rounded-[32px] border-whiteDefault border dark:border-darkBorder py-8 px-6 w-[350px] text-center shadow-lg"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <p className="text-sm mb-8 dark:text-gray2-dark text-gray2-light">
              {t(
                "cancelPopup.desc",
                "Отменяйте сделку только в случае, если ещё не выполнили перевод",
              )}
            </p>
            <div className="space-y-4">
              <Button
                variant="secondaryRed"
                fullWidth
                size="lg"
                icon={CancelIcon}
                onClick={onCancelConfirm}
              >
                {t("cancelPopup.confirm", "Отменить сделку")}
              </Button>
              <Button
                size="lg"
                variant="secondaryBlue"
                fullWidth
                onClick={onClose}
              >
                {t("cancelPopup.back", "Вернуться к платежу")}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CancelPopup;
