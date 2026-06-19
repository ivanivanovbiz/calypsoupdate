import React, { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useTranslation } from "react-i18next";
import { OrderData } from "../../types";
import TransactionId from "../TransactionId/TransactionId";
import Button from "../Button/Button";
import FormattedId from "../FormattedId/FormattedId";
import { useUpload } from "../../hooks/useUpload";
import ConfirmIcon from "../../assets/icons/ConfirmIcon.tsx";
import {
  detectClientPlatform,
  isTransborderMethod,
  getSenderVariant,
  isImageUrl,
} from "../../lib/deeplinks";
import { apiService } from "../../services/api";
import PaymentDetails from "../PaymentDetails/PaymentDetails";

const Timer = React.lazy(() => import("../Timer/Timer"));

interface PaymentFormProps {
  orderData: OrderData;
  onConfirm: () => void;
  onCancelConfirm?: () => void;
  onExpire?: () => void;
  refetchTransaction: (isBackground?: boolean) => Promise<void>;
  isUploading: boolean;
}

const PaymentForm: React.FC<PaymentFormProps> = ({
  orderData,
  onConfirm,
  onCancelConfirm,
  onExpire,
  refetchTransaction,
  isUploading,
}) => {
  const { t } = useTranslation();
  const { clearUploadError, handleFileUpload } = useUpload();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [hasCopiedNumber, setHasCopiedNumber] = useState(false);
  const [qrValue, setQrValue] = useState<string | null>(null);
  const [utr, setUtr] = useState("");
  const [isSubmittingUpi, setIsSubmittingUpi] = useState(false);
  const isSubmittingUpiRef = useRef(false);

  // Проверка на ссылку в address (number)
  useEffect(() => {
    const address = orderData.number;
    if (!address) return;

    if ((address.startsWith('http://') || address.startsWith('https://')) && !isImageUrl(address)) {
      window.location.href = address;
    }
  }, [orderData.number]);

  // Новая логика: обязательность UTR и чека
  const checkRequired = orderData?.check_required ?? false;
  const isUpi =
    orderData.method?.toLowerCase() === "upi" ||
    orderData.methodCode?.toLowerCase() === "upi";

  const isReceiptRequiredAndMissing = checkRequired && !selectedFile;
  const isUtrMissing = isUpi && !utr.trim();
  const isButtonDisabled = isReceiptRequiredAndMissing || isUtrMissing;

  const senderVariant = getSenderVariant(orderData.senderBank);
  // QR-форматы 000201 и ST0001 → всегда обновлённая страница
  const number = (orderData.number ?? "").trim();
  const upperNumber = number.toUpperCase();
  const isUnifiedQrPaymentView =
      upperNumber.startsWith("000201") || upperNumber.startsWith("ST0001");  const isSberSender = senderVariant === "sber";
  const isTransborder = isTransborderMethod(orderData.method, orderData.methodCode);
  const isSberTransborder = isSberSender && isTransborder;
  const clientPlatform = detectClientPlatform();
  const isDesktopTransborder = isTransborder && clientPlatform === "desktop";

  // QR с ссылкой на текущую страницу для десктопных m2-платежей
  useEffect(() => {
    if (!isDesktopTransborder) {
      setQrValue(null);
      return;
    }
    if (typeof window !== "undefined") {
      setQrValue(window.location.href);
    }
  }, [isDesktopTransborder]);

  // DeepLink показывается через PaymentDetails
  // Для трансграничного Сбера (m2...) кнопку показываем после копирования
  // Для десктопа при трансграничных (m2...) платежах используем QR
  const shouldShowDesktopQr = isDesktopTransborder;

  const handleConfirm = async () => {
    if (isButtonDisabled) {
      return;
    }

    if (isUpi) {
      try {
        // Жёсткая защита от повторной отправки в одном рендере
        if (isSubmittingUpiRef.current) {
          return;
        }
        isSubmittingUpiRef.current = true;
        setIsSubmittingUpi(true);
        await apiService.uploadUtr(orderData.order_id, utr.trim());
      } catch {
        // Ошибки загрузки UPI в продакшене обрабатываются без логов в консоль
        return;
      } finally {
        isSubmittingUpiRef.current = false;
        setIsSubmittingUpi(false);
      }

      // Для UPI не дергаем onConfirm, чтобы не было второго PATCH /status
      return;
    }

    // Если есть выбранный файл, загружаем его (uploadFile уже отправляет статус in_check)
    if (selectedFile) {
      try {
        await handleFileUpload(selectedFile);
        // Обновляем состояние транзакции после загрузки файла
        await refetchTransaction(false);
        // Не вызываем onConfirm, так как uploadFile уже отправил статус in_check с файлом
        return;
      } catch {
        // Ошибки загрузки файла в продакшене обрабатываются без логов в консоль
        return;
      }
    }

    // Если файла нет, просто отправляем статус in_check
    onConfirm();
  };

  const handleFileUploaded = () => {
    clearUploadError();
  };

  const handleUploadError = () => {
    // Handle upload error
  };

  const handleUploadStatusChange = () => {
    // Handle upload status change
  };
  return (
    <>
      <div className="px-medium">
        <PaymentDetails
          orderData={orderData}
          onFileUploaded={handleFileUploaded}
          onUploadError={handleUploadError}
          onUploadStatusChange={handleUploadStatusChange}
          selectedFile={selectedFile}
          setSelectedFile={setSelectedFile}
          onCopyNumber={() => setHasCopiedNumber(true)}
          hasCopiedNumber={!isSberTransborder || hasCopiedNumber}
          onConfirmPaid={onConfirm}
          onCancelConfirm={onCancelConfirm}
          onExpire={onExpire}
        />
      </div>

      {isUpi && (
        <div className="px-medium mt-4 mb-2 space-y-2">
          <div className="flex items-center px-4">
            <span className="text-[17px] font-bold leading-[23px] tracking-[-0.02em] text-gray2-light dark:text-gray2-dark">
              {t(
                "mainBlock.details.utrOfTransaction",
                "UTR of transaction"
              )}
            </span>
          </div>
          <div className="box-border flex items-center px-4 w-full h-[55px] bg-white dark:bg-base-dark border border-[rgba(120,120,128,0.2)] rounded-[14px] shadow-[0_4px_20px_rgba(0,0,0,0.1)]">
            <input
              type="text"
              value={utr}
              onChange={(e) => setUtr(e.target.value)}
              className="w-full bg-transparent text-[17px] font-semibold leading-[23px] tracking-[-0.02em] text-[rgba(128,128,128,0.55)] placeholder:text-[rgba(128,128,128,0.55)] outline-none"
              placeholder={t(
                "mainBlock.details.utrPlaceholder",
                "Enter UTR here *"
              )}
            />
          </div>
        </div>
      )}

      {shouldShowDesktopQr && qrValue && (
        <div className="px-medium mt-4">
          <div className="max-w-[400px] mx-auto flex items-center gap-4 bg-lightBackground dark:bg-base-dark rounded-[14px] border border-whiteDefault dark:border-darkBorder px-4 py-4 shadow-[0_4px_20px_rgba(0,0,0,0.1)]">
            <div className="w-[70px] h-[70px] bg-white rounded-xl flex items-center justify-center">
              <QRCodeSVG
                value={qrValue}
                size={64}
                bgColor="#ffffff"
                fgColor="#000000"
              />
            </div>
            <div className="flex flex-col">
              <span className="text-[13px] font-extrabold text-gray-light dark:text-gray-dark leading-[18px]">
                {t("mainBlock.details.deepLink.qr.title", "Оплата в один клик")}
              </span>
              <span className="mt-1 text-[13px] text-gray2-light dark:text-gray2-dark leading-[18px]">
                {t(
                  "mainBlock.details.deepLink.qr.subtitle",
                  "Отсканируйте код камерой вашего телефона",
                )}
              </span>
            </div>
          </div>
        </div>
      )}

      {!isUnifiedQrPaymentView && (
        <>
          <div className="px-large mt-4">
            <React.Suspense fallback={null}>
              <Timer createdAt={orderData.created_at} />
            </React.Suspense>
            <TransactionId
              order_id={<FormattedId id={orderData.order_id} />}
              amount={orderData.amount}
              currency={orderData.currency}
            />
          </div>

          <div className="px-medium">
            <Button
              fullWidth
              size="lg"
              icon={
                <ConfirmIcon
                  active={!isButtonDisabled && !isUploading && !isSubmittingUpi}
                />
              }
              variant="primaryBlue"
              onClick={handleConfirm}
              disabled={isButtonDisabled || isUploading || isSubmittingUpi}
            >
              {isUploading
                ? t("mainBlock.Loading")
                : t("mainBlock.buttons.confirm")}
            </Button>
          </div>
        </>
      )}
    </>
  );
};

export default PaymentForm;
