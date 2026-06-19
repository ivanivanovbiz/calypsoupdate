// src/components/MainForm/MainForm.tsx
import React, { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useUI } from "../../hooks/useUI";
import { useAnalytics } from "../../hooks/useAnalytics";
import type { OrderData } from "../../types";
import AppHeader from "../AppHeader/AppHeader";
import PaymentForm from "../PaymentForm/PaymentForm";
import SupportSection from "../SupportSection/SupportSection";
import CancelPopup from "../CancelPopup/CancelPopup";
import TroubleComponent from "../TroubleComponent/TroubleComponent";
import LoaderDots from "../LoaderDots/LoaderDots";
import Button from "../Button/Button.tsx";
import CancelIcon from "../../assets/icons/cancelIcon.svg";
import Footer from "../Footer/Footer.tsx";
import PaymentMethodSelector from "../PaymentMethodSelector/PaymentMethodSelector.tsx";
import { getCurrencySymbol } from "../../utils/currency";
import LanguageSwitcher from "../LanguageSwitcher/LanguageSwitcher";
import { apiService } from "../../services/api";
import { formatAmount } from "../PaymentMethodSelector/InvoiceAmount";
import { getPayerData } from "../../utils/payer";
import PendingState from "../payment/PendingState";
import EnterCode from "../payment/EnterCode";
import SuccessState from "../payment/SuccessState";
import CancelledState from "../payment/CancelledState";
import FailedState from "../payment/FailedState.tsx";
import ExpiredState from "../payment/ExpiredState";
import DisputeState from "../payment/DisputeState";
import StatusPageCard from "../payment/StatusPageCard";

type MainFormProps = {
  orderData: OrderData | null;
  loading: boolean;
  error: string | null;
  isPolling: boolean;
  refetchTransaction: (isBackground?: boolean) => Promise<void>;
  handleConfirm: () => Promise<void>;
  handleCancel: () => Promise<void>;
  handleExpire: () => Promise<void>;
};

const MainForm: React.FC<MainFormProps> = ({
  orderData,
  loading,
  error,
  isPolling,
  refetchTransaction,
  handleConfirm,
  handleCancel,
  handleExpire,
 }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    showSupport,
    isCancelPopupOpen,
    isCancelling,
    showSupportSection,
    hideSupportSection,
    openCancelPopup,
    closeCancelPopup,
    setCancelling,
  } = useUI();
  const [methods, setMethods] = React.useState<any[]>([]);
  const [methodsLoading, setMethodsLoading] = React.useState(false);
  const [methodsError, setMethodsError] = React.useState<string | null>(null);
  const [invoiceCreated, setInvoiceCreated] = React.useState(false);
  const [cardFormLoading, setCardFormLoading] = React.useState(false);

  const showLogo = import.meta.env.VITE_SHOW_LOGO;
  const showTroubleComponent = import.meta.env.VITE_SHOW_TROUBLE_COMPONENT;
  const showVideoInstruction = import.meta.env.VITE_SHOW_VIDEO_INSTRUCTION;


  // Initialize analytics
  useAnalytics(orderData);

  const METHOD_FORMS: Array<{
    method: string;
    forms: Array<'card'>;
    currencies: string[];
  }> = [
    { method: 'q_ecom', forms: ['card'], currencies: ['AZN'] },
  ];

  const currencyCode = orderData?.currency?.toUpperCase();
  const cardFormConfig = METHOD_FORMS.find(
    (entry) => entry.forms.includes('card') && entry.currencies.includes(currencyCode ?? ''),
  );
  const requiresCardForm = Boolean(cardFormConfig);
  const cardFormMethod = cardFormConfig?.method ?? 'q_ecom';

  const effectiveMethod = orderData?.method || orderData?.ps;


  // Запоминаем первый redirectUrl при загрузке (это может быть наш же flow URL)
  const initialRedirectUrlRef = React.useRef<string | undefined>(undefined);
  useEffect(() => {
    if (orderData?.redirectUrl && initialRedirectUrlRef.current === undefined) {
      initialRedirectUrlRef.current = orderData.redirectUrl;
    }
  }, [orderData?.redirectUrl]);

  // Проверяем, совпадает ли redirectUrl с текущей страницей (наш flow)
  const isSamePageUrl = (url: string): boolean => {
    try {
      const target = new URL(url);
      const current = new URL(window.location.href);
      // Сравниваем origin + pathname (без query/hash)
      return target.origin + target.pathname === current.origin + current.pathname;
    } catch {
      return false;
    }
  };

  // Ожидание нового адреса: redirectUrl есть, но это наш же flow URL
  const isWaitingForNewAddress = Boolean(
    orderData?.redirectUrl && isSamePageUrl(orderData.redirectUrl)
  );

  // Редирект на внешний URL (NSPK QR, get_qr и другие)
  // Только если redirectUrl отличается от текущей страницы
  useEffect(() => {
    if (!orderData?.order_id) return;
    if (requiresCardForm) return;
    if (!orderData.redirectUrl) return;
    if (isSamePageUrl(orderData.redirectUrl)) return; // Это наш flow — ждём новый URL
    const isNspk =
      (orderData.method || '').toLowerCase().includes('nspk') ||
      (orderData.ps || '').toLowerCase().includes('nspk') ||
      orderData.redirectUrl.includes('qr.nspk.ru');
    if (isNspk) return;

    window.location.href = orderData.redirectUrl;
  }, [orderData?.order_id, orderData?.redirectUrl, requiresCardForm]);

  // PS (предвыбранный метод) — автоматическое создание инвойса
  // Если метод/ps уже есть, state === 'created', но нет number — создаём инвойс автоматически
  const psAutoCreateRef = React.useRef(false);
  useEffect(() => {
    const autoCreateForPS = async () => {
      if (psAutoCreateRef.current) return;
      if (!orderData?.order_id) return;
      if (requiresCardForm) return; // Для форм (например AZN) ждём ввод
      const methodToCreate = orderData?.method || orderData?.ps;
      if (!methodToCreate) return; // Нет метода - не PS
      if (orderData.state !== 'created') return;
      if (orderData.number) return; // Уже есть реквизиты - инвойс создан
      if (invoiceCreated) return;

      psAutoCreateRef.current = true;
      setMethodsLoading(true);

      try {
        // Получаем payer данные (fingerprint и IP) при создании инвойса
        const payerData = await getPayerData();
        await apiService.createInvoice(orderData.order_id, methodToCreate, undefined, payerData);
        // Для NSPK мы не редиректим автоматически — показываем QR внутри нашего флоу.

        setInvoiceCreated(true);
        // После создания инвойса обновляем заказ
        await refetchTransaction();
      } catch (e: any) {
        setMethodsError(e.message || "Ошибка создания инвойса");
        psAutoCreateRef.current = false; // Разрешаем повторную попытку
      } finally {
        setMethodsLoading(false);
      }
    };

    autoCreateForPS();
  }, [orderData?.order_id, orderData?.method, orderData?.ps, orderData?.state, orderData?.number, invoiceCreated, requiresCardForm, refetchTransaction]);

  // Загрузка методов оплаты (пропускаем для AZN - сразу показываем форму карты)
  useEffect(() => {
    const fetchMethods = async () => {
      if (!orderData?.order_id || !orderData?.currency || orderData.method || orderData.ps)
        return;

      // Для AZN не загружаем методы - сразу показываем форму карты
      const isAZN = orderData.currency?.toUpperCase() === 'AZN';
      if (isAZN) {
        setMethods([]);
        setMethodsLoading(false);
        return;
      }

      setMethodsLoading(true);
      setMethodsError(null);
      try {
        const result = await apiService.getOrderMethods(
          orderData.order_id,
          orderData.currency,
        );
        const adapted = result.map((m: any) => ({
          id: m.name || "unknown",
          title: m.name || "unknown",
          description: "",
          icon: m.name,
        }));
        setMethods(adapted);
      } catch (e: any) {
        setMethodsError(e.message || "Ошибка загрузки методов оплаты");
      } finally {
        setMethodsLoading(false);
      }
    };
    if (orderData && !orderData.method && !orderData.ps) {
      fetchMethods();
    }
  }, [orderData]);

  // Обработчик выбора метода
  const handleSelectMethod = async (method: string) => {
    if (!orderData?.order_id) return;
    setMethodsLoading(true);
    setMethodsError(null);
    try {
      // Получаем payer данные (fingerprint и IP) при создании инвойса
      const payerData = await getPayerData();
      await apiService.createInvoice(orderData.order_id, method, undefined, payerData);

      setInvoiceCreated(true);
      // После создания инвойса обновляем заказ
      if (typeof window !== "undefined") {
        window.location.reload();
      }
    } catch (e: any) {
      setMethodsError(e.message || "Ошибка создания инвойса");
    } finally {
      setMethodsLoading(false);
    }
  };

  // Обработчик отправки формы карты
  const handleCardSubmit = async (cardData: {
    card_number: string;
    expiry_date: string;
    cvv: string;
    holder?: string;
  }) => {
    if (!orderData?.order_id) return;
    setCardFormLoading(true);
    setMethodsError(null);
    try {
      // Получаем payer данные (fingerprint и IP) при создании инвойса
      const payerData = await getPayerData();
      await apiService.createInvoice(orderData.order_id, cardFormMethod, cardData, payerData);
      setInvoiceCreated(true);
      // После создания инвойса обновляем заказ
      await refetchTransaction();
    } catch (e: any) {
      setMethodsError(e.message || "Ошибка создания инвойса");
    } finally {
      setCardFormLoading(false);
    }
  };

  const handleCancelClick = () => {
    openCancelPopup();
  };

  const confirmCancel = async () => {
    setCancelling(true);
    try {
      await handleCancel();
    } finally {
      setCancelling(false);
      closeCancelPopup();
    }
  };

  const handleContactSupport = () => {
    showSupportSection();
  };

  const handleBackFromSupport = () => {
    hideSupportSection();
  };

  const handleDisputeSubmitted = async () => {
    // Обновляем данные заказа после отправки dispute
    try {
      await refetchTransaction();
    } catch {
      // Ошибки фонового обновления после dispute игнорируем в продакшене
    }
  };

  if (loading && !isPolling) {
    return (
      <LoaderDots
        amount={orderData?.amount}
        currency={orderData?.currency}
        orderId={orderData?.order_id}
        number={orderData?.number}
      />
    );
  }

  if (error) {
    return (
      <div className="flex justify-center items-center h-3/4 text-lightText dark:text-darkText">
        {t("mainBlock.errorLoading")}
      </div>
    );
  }

  if (!orderData) {
    return <div>{t("mainBlock.noData")}</div>;
  }

  const renderContent = () => {
    if (showSupport) {
      return (
        <SupportSection
          number={orderData.number}
          amount={`${formatAmount(orderData.amount)} ${orderData.currency}`}
          paymentId={orderData.order_id}
          onBack={handleBackFromSupport}
          onDisputeSubmitted={handleDisputeSubmitted}
        />
      );
    }

    const otpData = orderData.invoice?.otp;
    const hasActiveOtpFlow = Boolean(otpData) && orderData.state === "in_check";

    if (hasActiveOtpFlow) {
      return <EnterCode orderId={orderData.order_id} otp={otpData} />;
    }

    // Ожидаем новый адрес (address = наш flow URL, ждём QR от get_qr сервиса)
    if (isWaitingForNewAddress) {
      return (
        <LoaderDots
          amount={orderData?.amount}
          currency={orderData?.currency}
          orderId={orderData?.order_id}
          state="created"
        />
      );
    }

    // Если нет метода и статус created - PaymentMethodSelector показывается выше, здесь ничего не возвращаем
    if (!orderData.method && orderData.state === "created" && (!orderData.ps || requiresCardForm)) {
      return null;
    }

    const qrNumber = (orderData.number ?? "").trim();
    const upperQrNumber = qrNumber.toUpperCase();
    const isQrFormatPayment = upperQrNumber.startsWith("000201") || upperQrNumber.startsWith("ST0001");

    // Проверяем, является ли метод ecom (q_ecom и подобные) или nspk
    const isEcomMethod = orderData.methodCode?.toLowerCase().includes('ecom') ||
      effectiveMethod?.toLowerCase().includes('ecom');
    const isNspkMethodLocal = orderData.methodCode?.toLowerCase().includes('nspk') ||
      effectiveMethod?.toLowerCase().includes('nspk');

    const currencySymbol = getCurrencySymbol(orderData.currency) || orderData.currency;

    const statusTitle = t("paymentView.cardTransfer.title", "Оплата");
    const statusSubtitle = t("paymentView.cardTransfer.subtitle", "Банковский перевод по карте");

    const handleReturn = (redirectUri?: string) => {
      if (redirectUri) {
        window.location.href = redirectUri;
        return;
      }
      navigate("/", { replace: true });
    };

    if (orderData.state === "created") {
      const hasNumber = Boolean(orderData.number?.trim());

      // Нет реквизитов (address ещё не пришёл) или ecom/nspk → лоадер
      if (!hasNumber || isEcomMethod || isNspkMethodLocal) {
        return (
          <LoaderDots
            amount={orderData?.amount}
            currency={orderData?.currency}
            orderId={orderData?.order_id}
            number={orderData?.number}
            state={orderData?.state}
          />
        );
      }

      // Есть реквизиты — показываем форму
      return (
        <PaymentForm
          orderData={orderData}
          onConfirm={handleConfirm}
          onCancelConfirm={confirmCancel}
          onExpire={handleExpire}
          refetchTransaction={refetchTransaction}
          isUploading={false}
        />
      );
    }

    if (orderData.state === "pending") {
      const hasRequisites = Boolean(orderData.number?.trim());
      if (hasRequisites) {
        return (
            <PaymentForm
                orderData={orderData}
                onConfirm={handleConfirm}
                onCancelConfirm={confirmCancel}
                onExpire={handleExpire}
                refetchTransaction={refetchTransaction}
                isUploading={false}
            />
        );
      }
      if (isQrFormatPayment) {
        return (
          <StatusPageCard title={statusTitle} subtitle={statusSubtitle}>
            <PendingState />
          </StatusPageCard>
        );
      }
      return <PendingState />;
    }

    if (orderData.state === "checking" || orderData.state === "in_check") {
      // OTP/ecom: ввод кода на том же URL (без смены адреса страницы)
      if (orderData.state === "in_check" && isEcomMethod) return <EnterCode orderId={orderData.order_id} />;
      return <PendingState />;
    }

    if (orderData.state === "finished" || orderData.state === "success") {
      if (isQrFormatPayment) {
        return (
          <StatusPageCard title={statusTitle} subtitle={statusSubtitle}>
            <SuccessState
              amount={formatAmount(orderData.amount)}
              currency={currencySymbol}
              paymentId={orderData.order_id}
              onReturn={() => handleReturn(orderData.success_uri)}
            />
          </StatusPageCard>
        );
      }
      return (
        <SuccessState
          amount={formatAmount(orderData.amount)}
          currency={currencySymbol}
          paymentId={orderData.order_id}
          onReturn={() => handleReturn(orderData.success_uri)}
        />
      );
    }

    if (orderData.state === "canceled") {
      if (isQrFormatPayment) {
        return (
          <StatusPageCard title={statusTitle} subtitle={statusSubtitle}>
            <CancelledState
              amount={formatAmount(orderData.amount)}
              currency={currencySymbol}
              paymentId={orderData.order_id}
              onReturn={() => handleReturn(orderData.fail_uri)}
            />
          </StatusPageCard>
        );
      }

      return (
          <CancelledState
            amount={formatAmount(orderData.amount)}
            currency={currencySymbol}
            paymentId={orderData.order_id}
            onReturn={() => handleReturn(orderData.fail_uri)}
          />
      );
    }

    if (orderData.state === "failed") {
      if (isQrFormatPayment) {
        return (
          <StatusPageCard title={statusTitle} subtitle={statusSubtitle}>
            <FailedState
              amount={formatAmount(orderData.amount)}
              currency={currencySymbol}
              paymentId={orderData.order_id}
              onReturn={() => handleReturn(orderData.fail_uri)}
            />
          </StatusPageCard>
        );
      }
      return (
        <FailedState
          amount={formatAmount(orderData.amount)}
          currency={currencySymbol}
          paymentId={orderData.order_id}
          onReturn={() => handleReturn(orderData.fail_uri)}
        />
      );
    }

    if (orderData.state === "expired") {
      if (isQrFormatPayment) {
        return (
          <StatusPageCard title={statusTitle} subtitle={statusSubtitle}>
            <ExpiredState onReturn={() => handleReturn(orderData.fail_uri)} />
          </StatusPageCard>
        );
      }

      return <ExpiredState onReturn={() => handleReturn(orderData.fail_uri)} />;
    }

    if (orderData.state === "dispute") {
      if (isQrFormatPayment) {
        return (
          <StatusPageCard title={statusTitle} subtitle={statusSubtitle}>
            <DisputeState onReturn={() => handleReturn(orderData.fail_uri)} />
          </StatusPageCard>
        );
      }
      return <DisputeState onReturn={() => handleReturn(orderData.fail_uri)} />;
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      <header className="w-full">
        {showLogo === 'show' && <AppHeader />}
      </header>
      <main className="flex-1 flex flex-col items-center justify-center w-full">
        <div className="md:max-w-[440px] w-full mx-auto">
          <div className="container-md mx-auto ">
            {/* Переключатель языка когда нет логотипа и это не PaymentMethodSelector (он сам показывает переключатель) */}
            {showLogo !== 'show' && !(!orderData.method && orderData.state === "created" && (!orderData.ps || requiresCardForm)) && (
              <div className="flex justify-end px-large mb-4">
                <LanguageSwitcher />
              </div>
            )}
            <div className={`${showSupport ? "px-0" : "px-large"}`}>
              {!orderData.method && orderData.state === "created" && (!orderData.ps || requiresCardForm) && (
                <PaymentMethodSelector
                  methods={methods}
                  loading={methodsLoading}
                  error={methodsError}
                  onSelectMethod={handleSelectMethod}
                  onCardSubmit={handleCardSubmit}
                  invoiceCreated={invoiceCreated}
                  orderData={orderData}
                  cardFormLoading={cardFormLoading}
                  showLanguageSwitcher={showLogo !== 'show'}
                />
              )}
            </div>
            {!showSupport && orderData.state === "created" && (() => {
              // Для q_ecom и nspk не показываем attentionDesc, так как показывается лоадер
              const isAzEcom = orderData.methodCode?.toLowerCase() === 'q_ecom' ||
                effectiveMethod?.toLowerCase() === 'q_ecom';
              const isNspkLocal = orderData.methodCode?.toLowerCase().includes('nspk') ||
                effectiveMethod?.toLowerCase().includes('nspk');

              // Для формы карты (AZN без метода) не показываем attentionDesc
              const isCardForm = !orderData.method && requiresCardForm;

              if (isAzEcom || isNspkLocal || isCardForm) {
                return null;
              }

                  return (
                <div className="px-10 mt-4 mb-5">
                  <div className="font-bold text-gray2-light dark:text-gray2-dark text-[17px]">
                    {t(
                      effectiveMethod?.toLowerCase() === "upi"
                        ? "mainBlock.attentionDescUpi"
                        : "mainBlock.attentionDesc"
                    )}
                  </div>
                </div>
              );
            })()}
            <div>{renderContent()}</div>
          </div>
        </div>
        {!showSupport && (() => {
          const TROUBLE_HIDDEN_STATES: Array<typeof orderData.state> = [
            "pending",
            "checking",
            "in_check",
            "finished",
            "success",
            "canceled",
            "expired",
            "dispute",
            "failed",
          ];

          if (TROUBLE_HIDDEN_STATES.includes(orderData.state)) {
            return null;
          }
          // Для q_ecom и nspk не показываем кнопку отмены, так как идет процесс оплаты
          const isAzEcom = orderData.methodCode?.toLowerCase() === 'q_ecom' ||
            effectiveMethod?.toLowerCase() === 'q_ecom';
          const isNspkLocal = orderData.methodCode?.toLowerCase().includes('nspk') ||
            effectiveMethod?.toLowerCase().includes('nspk');

          // Для формы карты (AZN без метода) не показываем TroubleComponent и кнопку отмены
          const isCardForm = !orderData.method && requiresCardForm;

          if (isAzEcom || isNspkLocal || isCardForm) {
            return null;
          }

          // QR-форматы 000201 и ST0001 → всегда обновлённая страница (Альфа, Сбер, ОТП).
          // Без блока «Возникли трудности с оплатой?» и без отдельной кнопки отмены.
          const number = (orderData.number ?? '').trim();
          const upperNumber = number.toUpperCase();
          const isQrFormatPayment =
              upperNumber.startsWith('000201') || upperNumber.startsWith('ST0001');
          return (
            <>
              {showTroubleComponent === 'show' && !isQrFormatPayment && (
                <TroubleComponent
                  isOpen={isCancelPopupOpen}
                  openPopup={openCancelPopup}
                  onCancelConfirm={confirmCancel}
                  onClose={closeCancelPopup}
                  loading={isCancelling}
                  onContactSupport={handleContactSupport}
                  showVideoInstruction={showVideoInstruction === 'show'}
                />
              )}
              {!isQrFormatPayment && (
                <Button
                  icon={CancelIcon}
                  variant="tertiaryRed"
                  className="mt-10 w-full mx-auto"
                  onClick={handleCancelClick}
                >
                  {t("mainBlock.buttons.cancel")}
                </Button>
              )}
              <CancelPopup
                isOpen={isCancelPopupOpen}
                onCancelConfirm={confirmCancel}
                onClose={closeCancelPopup}
              />
            </>
          );
        })()}
      </main>
      <footer className="w-full mt-auto">
        <Footer hideLogo={!orderData.method && requiresCardForm} />
      </footer>
    </div>
  );
};

export default MainForm;
