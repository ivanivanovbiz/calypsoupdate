import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useUpload } from "../../hooks/useUpload";
import { useAccentClasses } from "./PaymentViewThemeContext";

const VALID_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/heic",
  "image/heif",
  "application/pdf",
];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

const ReceiptUploadCard = () => {
  const { t } = useTranslation();
  const {
    isUploading,
    uploadError,
    handleFileUpload,
    clearUploadError,
    fileUploaded,
  } = useUpload();
  const { bgTint, bgTintDark, text, textDark, border, borderDark } = useAccentClasses();
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);

  const handleButtonClick = () => {
    inputRef.current?.click();
  };

  const validateFile = (file: File) => {
    if (!VALID_TYPES.includes(file.type)) {
      return false;
    }
    if (file.size > MAX_SIZE_BYTES) {
      return false;
    }
    return true;
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!validateFile(file)) {
      setSelectedFileName(null);
      return;
    }
    clearUploadError();
    setSelectedFileName(file.name);
    await handleFileUpload(file);
  };

  return (
    <div className="px-5 py-2 md:py-3">
      <div className="rounded-2xl bg-lightBackgroundBlocks/50 dark:bg-gray3-dark/50 border border-whiteDefault/50 dark:border-darkBorder/50 p-4 md:p-5 space-y-3">
        <p className="text-xs md:text-sm font-semibold text-lightText dark:text-darkText leading-relaxed">
          {t(
            "paymentView.receiptUpload.title",
            "Вы можете загрузить чек, так ваш платеж будет зачислен быстрее (Необязательно)"
          )}
        </p>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={handleButtonClick}
            disabled={isUploading}
            className={`inline-flex items-center justify-center px-4 py-2 rounded-xl text-xs md:text-sm font-semibold transition-colors ${bgTint} ${bgTintDark} ${text} ${textDark} ${border} ${borderDark} border`}
          >
            {isUploading
              ? t("paymentView.receiptUpload.uploading", "Загрузка...")
              : t("paymentView.receiptUpload.button", "Прикрепить файл")}
          </button>

          {selectedFileName && (
            <span className="text-xs md:text-sm text-gray2-light dark:text-gray2-dark">
              {selectedFileName}
            </span>
          )}

          {fileUploaded && (
            <span className="text-xs md:text-sm text-green">
              {t("mainBlock.buttons.uploadCheckSuccess", "Чек загружен")}
            </span>
          )}
        </div>

        {uploadError && !fileUploaded && (
          <p className="text-xs md:text-sm text-red">
            {t("mainBlock.buttons.uploadCheckError", "Ошибка загрузки")}
          </p>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.gif,.heic,.heif,.pdf"
        className="hidden"
        onChange={handleFileChange}
        disabled={isUploading}
      />
    </div>
  );
};

export default ReceiptUploadCard;
