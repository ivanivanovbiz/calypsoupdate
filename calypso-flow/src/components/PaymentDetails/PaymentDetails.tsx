import React from "react";
import { useTranslation } from "react-i18next";
import { OrderData } from "../../types";
import { isImageUrl, isSenderBankSupported, resolvePreferredVariantWithRecipient, resolveVariantForQrFormat, detectRequisiteType } from "../../lib/deeplinks";
import { parseAndAddSum } from "../../lib/deeplinks/banks/alfabank";
import Details from "../Details/Details";
import DeepLinkButton from "../DeepLinkButton/DeepLinkButton";
import { formatAmount } from "../PaymentMethodSelector/InvoiceAmount";
import { getCurrencySymbol } from "../../utils/currency";
import Line from "../../ui/Line/Line";
import ImageUploader from "../ImageUploader/ImageUploader";
import { PaymentView } from "../payment";
import "../DeepLinkButton/DeepLinkButton.css";

interface PaymentDetailsProps {
  orderData: OrderData;
  onFileUploaded: (uploaded: boolean) => void;
  onUploadError: (error: string) => void;
  onUploadStatusChange: (uploading: boolean) => void;
  selectedFile: File | null;
  setSelectedFile: (file: File | null) => void;
  onCopyNumber?: () => void;
  hasCopiedNumber?: boolean;
  onConfirmPaid?: () => void;
  onCancelConfirm?: () => void;
  onExpire?: () => void;
}

/**
 * Компонент отображения картинки вместо QR/реквизитов
 */
const ImagePayment: React.FC<{
  src: string;
  orderData: OrderData;
  onFileUploaded: (uploaded: boolean) => void;
  onUploadError: (error: string) => void;
  onUploadStatusChange: (uploading: boolean) => void;
  selectedFile: File | null;
  setSelectedFile: (file: File | null) => void;
}> = ({
  src,
  orderData,
  onFileUploaded,
  onUploadError,
  onUploadStatusChange,
  selectedFile,
  setSelectedFile,
}) => {
  const { t } = useTranslation();

  // Функция для скачивания QR-кода
  const downloadQr = React.useCallback(() => {
    const link = document.createElement('a');
    link.href = src;
    link.download = 'payment-qr.png';
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [src]);

  return (
    <div className="flex flex-col gap-4">
      <div
        className="flex flex-col gap-6 p-5 bg-lightBackground dark:bg-base-dark rounded-2xl border border-whiteDefault dark:border-darkBorder shadow-[0_0_20px_0_rgba(0,0,0,0.1)]"
      >
        <div className="flex flex-col items-center gap-4">
          <div className="p-4 bg-white rounded-xl shadow-[0_4px_20px_rgba(0,0,0,0.08)]">
            <img
              src={src}
              alt={t("mainBlock.details.paymentQr", "QR для оплаты")}
              className="w-[180px] h-[180px] object-contain"
            />
          </div>

          <div className="flex flex-col gap-2 w-full">
            {/* Кнопка скачать QR-код */}
            <button
              type="button"
              onClick={downloadQr}
              className="deep-link-button deep-link-button--secondary"
            >
              <span className="deep-link-button__text">
                {t("mainBlock.details.alfa.downloadQr", "Скачать QR-код")}
              </span>
            </button>
          </div>

          <div className="w-full max-w-[320px] space-y-3">
            <p className="text-[15px] font-semibold text-lightText dark:text-darkText">
              {t("mainBlock.details.alfa.emvQrInstruction.title", "Инструкция по совершению платежа:")}
            </p>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-[#1C1C1E] border border-whiteDefault dark:border-darkBorder shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
              <span className="flex-shrink-0 w-8 h-8 rounded-full bg-green flex items-center justify-center text-white font-bold text-sm">1</span>
              <p className="text-[14px] font-medium text-lightText dark:text-darkText">{t("mainBlock.details.alfa.emvQrInstruction.step1", "Откройте приложение Сбербанка")}</p>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-[#1C1C1E] border border-whiteDefault dark:border-darkBorder shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
              <span className="flex-shrink-0 w-8 h-8 rounded-full bg-green flex items-center justify-center text-white font-bold text-sm">2</span>
              <p className="text-[14px] font-medium text-lightText dark:text-darkText">{t("mainBlock.details.alfa.emvQrInstruction.step2", "Выберите в платежах сканировать QR")}</p>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-[#1C1C1E] border border-whiteDefault dark:border-darkBorder shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
              <span className="flex-shrink-0 w-8 h-8 rounded-full bg-green flex items-center justify-center text-white font-bold text-sm">3</span>
              <p className="text-[14px] font-medium text-lightText dark:text-darkText">{t("mainBlock.details.alfa.emvQrInstruction.step3", "Отсканируйте или выберите «файл» и откройте скриншот с QR из медиатеки")}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="details-block flex pl-4 py-4 flex-col text-lightText dark:text-darkText justify-between bg-lightBackground dark:bg-base-dark dark:border-darkBorder rounded-2xl border border-whiteDefault gap-3 w-full">
        <div className="flex flex-col gap-1">
          <p className="!text-[13px] font-semibold text-gray2-light dark:text-gray2-dark">
            {t("mainBlock.details.sumName.partOne")}{" "}
            <span className="font-extrabold !text-[13px] text-gray2-light dark:text-gray2-dark">
              {t("mainBlock.details.sumName.partTwo")}
            </span>{" "}
            {t("mainBlock.details.sumName.others")}
          </p>
          <p className="!text-[17px] font-bold text-gray-light dark:text-gray-dark">
            {formatAmount(orderData.amount)}
            <span className="ml-2 text-gray2-light dark:text-gray2-dark">
              {getCurrencySymbol(orderData.currency)}
            </span>
          </p>
        </div>
        <Line />
        <ImageUploader
          onUploadSuccess={() => onFileUploaded(true)}
          onError={onUploadError}
          onUploadStatusChange={onUploadStatusChange}
          selectedFile={selectedFile}
          setSelectedFile={setSelectedFile}
        />
      </div>
    </div>
  );
};

/**
 * Унифицированный компонент для отображения деталей платежа
 * Выбирает правильный способ отображения в зависимости от типа платежа
 */
const PaymentDetails: React.FC<PaymentDetailsProps> = ({
  orderData,
  onFileUploaded,
  onUploadError,
  onUploadStatusChange,
  selectedFile,
  setSelectedFile,
  onCopyNumber,
  hasCopiedNumber = false,
  onConfirmPaid,
  onCancelConfirm,
  onExpire,
}) => {
  const { t } = useTranslation();

  const address = orderData.number;
  const normalizedAddress = address?.trim() ?? "";
  const upperAddress = normalizedAddress.toUpperCase();
  const { bankName, senderBank, method, methodCode, ps } = orderData;

  // Определяем банк с учётом приоритета: senderBank > method > bankName (получатель)
  const resolvedVariant = resolvePreferredVariantWithRecipient(senderBank, method, methodCode, bankName);

  // 1. URL картинки → показать изображение
  if (isImageUrl(address)) {
    return (
      <ImagePayment
        src={address}
        orderData={orderData}
        onFileUploaded={onFileUploaded}
        onUploadError={onUploadError}
        onUploadStatusChange={onUploadStatusChange}
        selectedFile={selectedFile}
        setSelectedFile={setSelectedFile}
      />
    );
  }

  // 2b. ST0001 или 000201 → всегда обновлённая QR-страница (Альфа, Сбер, ОТП).
  // Используем resolveVariantForQrFormat для надёжного определения банка по method, ps, methodCode и др.
  const isQrFormat = upperAddress.startsWith("000201") || upperAddress.startsWith("ST0001");
  const qrVariant = resolveVariantForQrFormat(
      normalizedAddress,
      method,
      methodCode,
      ps,
      senderBank,
      bankName,
      orderData.bankCode
  );
  if (isQrFormat && qrVariant) {
    const infoRows = [
      { label: t("paymentView.info.orderId", "ID заказа"), value: orderData.order_id, copyable: true },
      { label: t("paymentView.info.amount", "Сумма"), value: `${formatAmount(orderData.amount)} ${getCurrencySymbol(orderData.currency)}`, accent: true },
    ];
    const isEmv = upperAddress.startsWith("000201");
    const qrValue = isEmv ? normalizedAddress : parseAndAddSum(normalizedAddress, orderData.amount);

    if (qrVariant === 'sber') {
      return (
          <PaymentView
              title={t("mainBlock.details.paymentQr", "Оплата")}
              subtitle={t("paymentView.defaults.subtitle", "Безопасный перевод")}
              amount={formatAmount(orderData.amount)}
              currency={getCurrencySymbol(orderData.currency) || "₽"}
              paymentMethod={t("paymentView.methods.sberbank", "Сбербанк")}
              qrValue={qrValue}
              expiresInSeconds={600}
              expiresAt={orderData.expired_at ?? null}
              infoRows={infoRows}
              instructions={[
                t("mainBlock.details.alfa.emvQrInstruction.step1", "Откройте приложение Сбербанка"),
                t("mainBlock.details.alfa.emvQrInstruction.step2", "Выберите в платежах сканировать QR"),
                t("mainBlock.details.alfa.emvQrInstruction.step3", "Отсканируйте или выберите «файл» и откройте скриншот с QR из медиатеки"),
              ]}
              withFrame={false}
              onConfirmPaid={onConfirmPaid}
              onCancelConfirm={onCancelConfirm}
              onExpire={onExpire}
          />
      );
    }
    if (qrVariant === 'otp') {
      return (
        <PaymentView
          title={t("mainBlock.details.paymentQr", "Оплата")}
          subtitle={t("paymentView.defaults.subtitle", "Безопасный перевод")}
          amount={formatAmount(orderData.amount)}
          currency={getCurrencySymbol(orderData.currency) || "₽"}
          paymentMethod={t("paymentView.methods.otpbank", "ОТП Банк")}
          qrValue={qrValue}
          expiresInSeconds={600}
          expiresAt={orderData.expired_at ?? null}
          infoRows={infoRows}
          instructions={[
            t("mainBlock.details.otp.qrInstruction.step1", "Откройте приложение ОТП Банка"),
            t("mainBlock.details.otp.qrInstruction.step2", "Выберите «Сканировать QR» в разделе «Платежи»"),
            t("mainBlock.details.otp.qrInstruction.step3", "Отсканируйте или выберите «Файл» и откройте скриншот с QR-кодом из медиатеки"),
          ]}
          withFrame={false}
          accentTheme="green"
          onConfirmPaid={onConfirmPaid}
          onCancelConfirm={onCancelConfirm}
          onExpire={onExpire}
        />
      );
    }
    if (qrVariant === 'alfa') {
      return (
        <PaymentView
          title={t("mainBlock.details.paymentQr", "Оплата")}
          subtitle={t("paymentView.defaults.subtitle", "Безопасный перевод")}
          amount={formatAmount(orderData.amount)}
          currency={getCurrencySymbol(orderData.currency) || "₽"}
          paymentMethod={t("paymentView.methods.alfabank", "Альфа-Банк")}
          qrValue={qrValue}
          expiresInSeconds={600}
          expiresAt={orderData.expired_at ?? null}
          infoRows={infoRows}
          instructions={[
            t("mainBlock.details.alfa.qrInstruction.step1", "Откройте приложение Альфа-Банка"),
            t("mainBlock.details.alfa.qrInstruction.step2", "Выберите «Сканировать QR» в разделе «Платежи»"),
            t("mainBlock.details.alfa.qrInstruction.step3", "Отсканируйте или выберите «Файл» и откройте скриншот с QR-кодом из медиатеки"),
          ]}
          withFrame={false}
          accentTheme="red"
          onConfirmPaid={onConfirmPaid}
          onCancelConfirm={onCancelConfirm}
          onExpire={onExpire}
        />
      );
    }
  }

  // Определяем senderBank для передачи в DeepLinkButton
  const effectiveSenderBank = senderBank || (resolvedVariant ? resolvedVariant : undefined);

  // 3. Все остальные случаи → Details + DeepLinkButton (номер карты/телефона, счёт и т.д.).
  // Трансграны Альфа-Банка и Т-Банка сюда не попадают: в OrderPageWrapper они идут в CardTransferPageWithOrder (как Alfa QR / OTP QR → PaymentView выше).
  const showDeepLink = isSenderBankSupported(effectiveSenderBank, method, methodCode);
  // Для карты (card_ru) кнопку «Оплатить» показываем сразу, без требования предварительного копирования
  const isCardRequisite = address ? detectRequisiteType(address) === 'card_ru' : false;
  const showDeepLinkButton = showDeepLink && (hasCopiedNumber || isCardRequisite);

  return (
    <>
      <Details
        number={address}
        amount={formatAmount(orderData.amount)}
        name={orderData.name}
        bankName={orderData.bankName}
        currency={orderData.currency}
        onLogoError={() => {}}
        onFileUploaded={onFileUploaded}
        onUploadError={onUploadError}
        onUploadStatusChange={onUploadStatusChange}
        selectedFile={selectedFile}
        setSelectedFile={setSelectedFile}
        onCopyNumber={onCopyNumber}
      />
      {showDeepLinkButton && (
        <div className="px-medium mt-4">
          <DeepLinkButton
            senderBank={effectiveSenderBank}
            amount={orderData.amount}
            phone={address}
            method={method}
            methodCode={methodCode}
            orderBankCode={orderData.bankCode}
            senderBankMemberId={orderData.senderBankMemberId}
          />
        </div>
      )}
    </>
  );
};

export default PaymentDetails;
