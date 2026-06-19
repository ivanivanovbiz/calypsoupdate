// Details.tsx
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppSelector } from "../../store/hooks";
import CheckIcon from "../../assets/icons/checkIcon.svg";
import CopyIcon from "../../assets/icons/CopyIcon";
import ImageUploader from "../ImageUploader/ImageUploader";
import Line from "../../ui/Line/Line";
import PaymentInstruction from "../PaymentInstruction/PaymentInstruction";
import { useNumberFormat } from "../../hooks/useNumberFormat";
import { getCurrencySymbol } from "../../utils/currency";
import "./Details.css";

interface DetailsProps {
  number: string;
  amount: string;
  name: string;
  bankName: string;
  currency: string;
  onLogoError: () => void;
  onFileUploaded: (uploaded: boolean) => void;
  onUploadError: (error: string) => void;
  onUploadStatusChange: (uploading: boolean) => void;
  selectedFile: File | null;
  setSelectedFile: (file: File | null) => void;
  onCopyNumber?: () => void;
}

const Details: React.FC<DetailsProps> = ({
  number,
  amount,
  name,
  bankName,
  currency,
  onLogoError,
  onFileUploaded,
  onUploadError,
  onUploadStatusChange,
  selectedFile,
  setSelectedFile,
  onCopyNumber,
}) => {
  const { t } = useTranslation();
  const { orderData } = useAppSelector((state) => state.transaction);

  const showRecipient = import.meta.env.VITE_SHOW_RECIPIENT;
  const showCheck = import.meta.env.VITE_SHOW_CHECK;

  const { formatNumber } = useNumberFormat();
  const [hideLogo, setHideLogo] = useState(false);

  const getBankIconPath = () => {
    const bankCode = orderData?.bankCode || orderData?.bankName;
    if (!bankCode) return null;
    return `/assets/banks/${bankCode}.svg`;
  };

  // Get bankName label based on method
  const getBankNameText = (): string => {
    if (!orderData?.method) {
      return t("mainBlock.details.bankName");
    }
    
    const normalizedMethod = orderData.method.toLowerCase();
    const methodKey = `mainBlock.details.bankNameMethods.${normalizedMethod}`;
    
    // Try to get translation for specific method, fallback to default
    const translation = t(methodKey, '');
    
    // If translation is empty or same as key, use default
    if (!translation || translation === methodKey) {
      return t("mainBlock.details.bankNameMethods.default");
    }
    
    return translation;
  };
  const [copyStatus, setCopyStatus] = useState<{
    number: "idle" | "success" | "error" | "loading";
    amount: "idle" | "success" | "error" | "loading";
    name: "idle" | "success" | "error" | "loading";
  }>({
    number: "idle",
    amount: "idle",
    name: "idle",
  });

  const [fadeOut, setFadeOut] = useState<{
    number: boolean;
    amount: boolean;
    name: boolean;
  }>({
    number: false,
    amount: false,
    name: false,
  });
  const [showCopyIcon, setShowCopyIcon] = useState<{
    number: boolean;
    amount: boolean;
    name: boolean;
  }>({
    number: true,
    amount: true,
    name: true,
  });

  const copyToClipboard = (type: "number" | "amount" | "name", text: string) => {
    setCopyStatus((prev) => ({ ...prev, [type]: "loading" }));
    navigator.clipboard
      .writeText(text)
      .then(() => {
        if (type === "number" && onCopyNumber) {
          onCopyNumber();
        }
        setCopyStatus((prev) => ({ ...prev, [type]: "success" }));
        setTimeout(() => {
          setFadeOut((prev) => ({ ...prev, [type]: true }));
          setTimeout(() => {
            setCopyStatus((prev) => ({ ...prev, [type]: "idle" }));
            setFadeOut((prev) => ({ ...prev, [type]: false }));
            setShowCopyIcon((prev) => ({ ...prev, [type]: true }));
          }, 300);
        }, 1700);
      })
      .catch(() => {
        setCopyStatus((prev) => ({ ...prev, [type]: "error" }));
        setTimeout(
          () => setCopyStatus((prev) => ({ ...prev, [type]: "idle" })),
          2000,
        );
      });
  };

  const handleUploadSuccess = () => {
    onFileUploaded(true);
  };

  const handleUploadError = (error: string) => {
    onFileUploaded(false);
    onUploadError(error);
  };

  if (!orderData) {
    return null;
  }

  const isUpi =
    orderData.method?.toLowerCase() === "upi" ||
    orderData.methodCode?.toLowerCase() === "upi";

  return (
    <div className="details-block flex pl-4 py-4 flex-col text-lightText dark:text-darkText justify-between bg-lightBackground dark:bg-base-dark dark:border-darkBorder rounded-2xl border border-whiteDefault my-4 gap-3 w-full">
      <div className="flex justify-between items-end">
        <div className="flex flex-col w-full">
          {!isUpi && orderData?.method ? (
            <PaymentInstruction method={orderData.method} />
          ) : !orderData?.method ? (
            <p className="!text-[13px] font-semibold text-gray2-light dark:text-gray2-dark ">
              {t("mainBlock.details.detailsTransaction")}
            </p>
          ) : null}

          {isUpi && (
            <p className="!text-[13px] font-semibold text-gray2-light dark:text-gray2-dark mt-1">
              {t(
                "mainBlock.details.methodUpi",
                "UPI ID you transfer to"
              )}
            </p>
          )}

          <div className="flex items-center mt-2 justify-between">
            <p className="!text-[17px] font-bold text-gray-light dark:text-gray-dark details-value">
              {formatNumber(number)}
            </p>
            <div
              onClick={() => copyToClipboard("number", number)}
              className="cursor-pointer pr-4 w-fit h-5 relative group"
            >
              {copyStatus.number === "loading" ? (
                <></>
              ) : copyStatus.number === "success" ? (
                <img
                  src={CheckIcon}
                  alt="checkIcon"
                  className="h-5 w-5"
                  style={{
                    animation: fadeOut.number
                      ? "fadeOut 0.3s ease-in forwards"
                      : "fadeIn 0.5s ease-out forwards",
                  }}
                />
              ) : (
                <CopyIcon
                  className="w-5 h-5 transition-all duration-150 ease-in-out"
                  color="rgba(128, 128, 128, 0.55)"
                  hoverColor="#0A66EB"
                  style={{
                    animation: showCopyIcon.number
                      ? "fadeIn 0.3s ease-out forwards"
                      : "none",
                  }}
                />
              )}
            </div>
          </div>
        </div>
      </div>
      <Line />
      <div className="flex justify-between items-end">
        <div className="flex flex-col gap-1">
          <p className="!text-[13px] font-semibold text-gray2-light dark:text-gray2-dark ">
            {getBankNameText()}
          </p>
          <div className="flex items-center mt-1">
            {getBankIconPath() && !hideLogo && (
              <img
                src={getBankIconPath() as string}
                onError={() => {
                  setHideLogo(true);
                  onLogoError();
                }}
                alt="Bank logo"
                className="h-6 w-6"
              />
            )}
            <p className="ml-2 text-[17px] font-bold text-gray-light dark:text-gray-dark details-value">
              {bankName}
            </p>
          </div>
        </div>
      </div>
      {showRecipient === 'show' && name && name.trim() !== '' && <Line />}
      {showRecipient === 'show' && name && name.trim() !== '' && (
        <div className="flex justify-between items-end">
          <div className="flex flex-col gap-1 w-full">
            <p className="!text-[13px] font-semibold text-gray2-light dark:text-gray2-dark">
              {t("mainBlock.details.name")}
            </p>
            <div className="flex items-center justify-between w-full">
              <p className="text-[17px] font-bold text-gray-light dark:text-gray-dark details-value">
                {name}
              </p>
              <div
                onClick={() => copyToClipboard("name", name)}
                className="cursor-pointer pr-4 w-fit h-fit ml-auto relative group"
              >
                {copyStatus.name === "success" ? (
                  <img
                    src={CheckIcon}
                    alt="checkIcon"
                    className="h-5 w-5"
                    style={{
                      animation: fadeOut.name
                        ? "fadeOut 0.3s ease-in forwards"
                        : "fadeIn 0.5s ease-out forwards",
                    }}
                  />
                ) : (
                  <CopyIcon
                    className="w-5 h-5 transition-all duration-150 ease-in-out"
                    color="rgba(128, 128, 128, 0.55)"
                    hoverColor="#0A66EB"
                    style={{
                      animation: showCopyIcon.name
                        ? "fadeIn 0.3s ease-out forwards"
                        : "none",
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      <Line />
      <div className="flex justify-between items-end">
        <div className="flex flex-col gap-1 w-full">
          <p className="!text-[13px] font-semibold text-gray2-light dark:text-gray2-dark">
            {t("mainBlock.details.sumName.partOne")}{" "}
            <span className="font-extrabold !text-[13px] text-gray2-light dark:text-gray2-dark">
              {t("mainBlock.details.sumName.partTwo")}
            </span>{" "}
            {t("mainBlock.details.sumName.others")}
          </p>
          <div className="flex items-center justify-between w-full">
            <p className="!text-[17px] font-bold text-gray-light dark:text-gray-dark details-amount">
              {amount}
              <span className="ml-2 text-gray2-light dark:text-gray2-dark">
                {getCurrencySymbol(currency)}
              </span>
            </p>
            <div
              onClick={() => copyToClipboard("amount", amount)}
              className="cursor-pointer pr-4 w-fit h-fit ml-auto relative group"
            >
              {copyStatus.amount === "success" ? (
                <img
                  src={CheckIcon}
                  alt="checkIcon"
                  className="h-5 w-5"
                  style={{
                    animation: fadeOut.amount
                      ? "fadeOut 0.3s ease-in forwards"
                      : "fadeIn 0.5s ease-out forwards",
                  }}
                />
              ) : (
                <CopyIcon
                  className="w-5 h-5 transition-all duration-150 ease-in-out"
                  color="rgba(128, 128, 128, 0.55)"
                  hoverColor="#0A66EB"
                  style={{
                    animation: showCopyIcon.amount
                      ? "fadeIn 0.3s ease-out forwards"
                      : "none",
                  }}
                />
              )}
            </div>
          </div>
        </div>
      </div>
      {showCheck === 'show' && <Line />}

      <ImageUploader
        onUploadSuccess={handleUploadSuccess}
        onError={handleUploadError}
        onUploadStatusChange={onUploadStatusChange}
        selectedFile={selectedFile}
        setSelectedFile={setSelectedFile}
      />

      <style
        dangerouslySetInnerHTML={{
          __html: `
          @keyframes fadeIn {
            0% {
              opacity: 0;
            }
            100% {
              opacity: 1;
            }
          }
          
          @keyframes fadeOut {
            0% {
              opacity: 1;
            }
            100% {
              opacity: 0;
            }
          }
        `,
        }}
      />
    </div>
  );
};

export default Details;
