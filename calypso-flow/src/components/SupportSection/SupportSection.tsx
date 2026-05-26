import React, { useState, useContext } from "react";
import Button from "../Button/Button";
import ImageUploader from "../ImageUploader/ImageUploader";
import { ThemeContext } from "../../providers/ThemeProvider";
import FormattedId from "../FormattedId/FormattedId.tsx";
import { useTranslation } from "react-i18next";
import Line from "../../ui/Line/Line.tsx";
import { useNumberFormat } from "../../hooks/useNumberFormat.ts";
import { apiService } from "../../services/api";

interface SupportSectionProps {
  number: string;
  amount: string;
  paymentId: string;
  onBack: () => void;
  onDisputeSubmitted?: () => void;
}

const SupportSection: React.FC<SupportSectionProps> = ({
  number,
  amount,
  paymentId,
  onBack,
  onDisputeSubmitted,
}) => {
  const themeContext = useContext(ThemeContext);
  const [comment, setComment] = useState("");
  const [checkError, setCheckError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { t } = useTranslation();

  const { formatNumber } = useNumberFormat();

  if (!themeContext) {
    throw new Error("SupportSection must be used within a ThemeProvider");
  }

  const handleCheckUpload = () => {
    setCheckError(null);
  };

  const handleCheckRemove = () => {
    setCheckError(null); // Убираем ошибку при удалении файла
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null); // Очищаем предыдущие ошибки

    setSubmitting(true);

    try {
      // Отправляем dispute сообщение через API
      await apiService.sendDisputeMessage(
        paymentId,
        comment || "Обращение в поддержку",
        "", // пустой email
        selectedFile || undefined,
      );

      // Вызываем callback для обновления UI
      if (onDisputeSubmitted) {
        onDisputeSubmitted();
      }

      onBack();
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Произошла ошибка при отправке обращения",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[440px] mx-auto text-lightText dark:text-darkText flex flex-col min-h-screen justify-between">
      <div>
        <div className="mb-6 mt-3 px-9">
          <h2 className="text-[22px] text-gray-light dark:text-gray-dark font-bold mb-6 leading-none">
            {t("mainBlock.support.title")}
          </h2>
        </div>
        <div className="px-6">
          <Line />
        </div>
        <form className="" onSubmit={handleSubmit}>
          <div className="rounded-2xl py-6 mb-6">
            <div className="mb-4 px-9">
              <div className="text-gray2-light dark:text-gray2-dark text-[17px] mb-3 font-bold">
                {t("mainBlock.support.detailsOrderName")}
              </div>
              <div className="grid grid-cols-2 gap-y-2 text-base">
                <div className="text-gray2-light pb-2 border-b border-whiteDefault dark:border-darkBorder dark:text-gray2-dark text-[13px] font-semibold">
                  {t("mainBlock.support.method")}
                </div>
                <div className="text-right font-semibold border-b border-whiteDefault dark:border-darkBorder text-gray2-light dark:text-gray2-dark text-[13px] ">
                  Перевод на карту
                </div>
                <div className="text-gray2-light border-b border-whiteDefault dark:border-darkBorder pb-2 dark:text-gray2-dark text-[13px] font-semibold">
                  {t("mainBlock.support.details")}
                </div>
                <div className="text-right font-semibold border-b border-whiteDefault dark:border-darkBorder text-gray2-light dark:text-gray2-dark text-[13px]">
                  {formatNumber(number)}
                </div>
                <div className="text-gray2-light dark:text-gray2-dark pb-2 border-b border-whiteDefault dark:border-darkBorder text-[13px] font-semibold">
                  {t("mainBlock.support.sum")}
                </div>
                <div className="text-right font-semibold border-b border-whiteDefault dark:border-darkBorder text-gray2-light dark:text-gray2-dark text-[13px]">
                  {amount}
                </div>
                <div className="text-gray2-light dark:text-gray2-dark text-[13px] font-semibold">
                  {t("mainBlock.support.idOrderName")}
                </div>
                <div className="flex justify-end text-right font-semibold text-gray2-light dark:text-gray2-dark text-[13px]">
                  <FormattedId id={paymentId} />
                </div>
              </div>
            </div>
            <div className="mx-6 dark:border-darkBorder bg-base-light dark:bg-base-dark rounded-xl px-4 pt-3 pb-2 border border-[#E3E6ED] mb-2">
              <ImageUploader
                onUploadSuccess={handleCheckUpload}
                onError={handleCheckRemove}
                onUploadStatusChange={() => {}}
                selectedFile={selectedFile}
                setSelectedFile={setSelectedFile}
              />
              {checkError && (
                <div className="text-red-500 text-xs mt-2">{checkError}</div>
              )}
            </div>

            <div className="px-6">
              {submitError && (
                <div className="text-red-500 text-sm mb-4 p-3 bg-red-50 dark:bg-red-900/20 rounded-lg">
                  {submitError}
                </div>
              )}

              <textarea
                className="w-full mb-2 px-4 py-3 rounded-xl border placeholder-[#80808055] font-semibold dark:border-darkBorder bg-base-light dark:bg-base-dark text-base focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Комментарий, если есть"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
              />
            </div>
            <div className="px-6">
              <Button
                variant="primaryBlue"
                fullWidth
                size="lg"
                className="mt-2 mb-4 text-base font-semibold"
                type="submit"
                disabled={submitting || !selectedFile}
              >
                {submitting
                  ? "Отправка..."
                  : t("mainBlock.support.sendSupport")}
              </Button>
              <Button
                variant="tertiaryRed"
                fullWidth
                className="mb-4 text-base font-semibold"
                onClick={onBack}
              >
                {t("mainBlock.support.back")}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SupportSection;
