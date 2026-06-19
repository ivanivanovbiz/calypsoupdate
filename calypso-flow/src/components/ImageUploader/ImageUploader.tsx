// ImageUploader.tsx
import React, { useRef } from "react";
import { t } from "i18next";
import UploadImage from "../../assets/icons/uploadImage.svg?react";
import sucessUpload from "../../assets/icons/SuccessUpload.svg";
import Button from "../Button/Button.tsx";
import ReloadIcon from "../../assets/icons/ReloadIcon";
import { useUpload } from "../../hooks/useUpload";
import { useAppSelector } from "../../store/hooks";

interface ImageUploaderProps {
  onUploadSuccess: () => void;
  onError?: (message: string) => void;
  onUploadStatusChange: (isUploading: boolean) => void;
  selectedFile: File | null;
  setSelectedFile: (file: File | null) => void;
  isVisible?: boolean;
}

const showCheck = import.meta.env.VITE_SHOW_CHECK;

const ImageUploader: React.FC<ImageUploaderProps> = ({
  onUploadSuccess,
  onError,
  onUploadStatusChange,
  selectedFile,
  setSelectedFile,
  isVisible = showCheck === "show",
}) => {
  const { isUploading, uploadError } = useUpload();
  const orderData = useAppSelector((state) => state.transaction.orderData);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isEnvConfiguredToShowCheck = showCheck === "show";
  const checkRequired = orderData?.check_required ?? false;
  const shouldShowOptionalNotice =
    isVisible && (!isEnvConfiguredToShowCheck || !checkRequired);

  const handleButtonClick = () => {
    fileInputRef.current?.click();
  };

  const handleResetClick = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const isValidFile = (file: File): boolean => {
    const validTypes = [
      "image/jpeg",
      "image/png",
      "image/gif",
      "image/heic",
      "image/heif",
      "application/pdf",
    ];
    const maxSize = 5 * 1024 * 1024;
    if (!validTypes.includes(file.type)) {
      onError?.(t("errors.invalidFileType"));
      return false;
    }
    if (file.size > maxSize) {
      onError?.(t("errors.fileTooLarge"));
      return false;
    }
    return true;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isValidFile(file)) return;
    setSelectedFile(file);
    onUploadStatusChange(true);
    onUploadSuccess();
    onUploadStatusChange(false);
  };

  const selectedFileName = selectedFile ? selectedFile.name : null;

  return (
    <div className={isVisible ? "block" : "hidden"}>
      <div className="font-semibold text-[13px] mb-2 text-gray2-light dark:text-gray2-dark none">
        {t("mainBlock.imageUploader.saveCheck")}
        {shouldShowOptionalNotice
          ? ` (${t("mainBlock.imageUploader.optionalNotice")})`
          : ""}
      </div>

      <div className="flex items-center justify-between">
        {selectedFileName ? (
          <div className="flex items-center text-green">
            <img src={sucessUpload} alt="Success" className="mr-2" />
            <span>{t("mainBlock.buttons.uploadCheckSuccess")}</span>
          </div>
        ) : (
          <Button
            size="md"
            NewIcon={UploadImage}
            onClick={handleButtonClick}
            type="button"
            className={`text-accent !px-0 !py-0 !p-0 `}
          >
            {t("mainBlock.buttons.uploadCheck")}
          </Button>
        )}
        {selectedFileName && (
          <div onClick={handleResetClick} className="px-4 cursor-pointer">
            <ReloadIcon
              className="w-5 h-5 hover:rotate-90 active:rotate-[180deg] transition-all duration-150 ease-in-out"
              clickColor="#1B59BE"
            />
          </div>
        )}
        {uploadError && !selectedFileName && (
          <div className="px-4 text-red text-sm">
            {t("mainBlock.buttons.uploadCheckError", "Ошибка загрузки")}
          </div>
        )}
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.gif,.heic,.heif,.pdf"
        className="hidden"
        onChange={handleFileChange}
        disabled={isUploading}
      />
    </div>
  );
};

export default ImageUploader;
