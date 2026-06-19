import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useTransaction } from "../hooks/useTransaction";
import { useCheckoutConfig, matchMethodConfig } from "../hooks/useCheckoutConfig";
import { shouldUseCardTransferDesign, shouldUseC2cCardPaymentView, shouldUseSbpPaymentView, isPhoneNumberLike, formatPhoneNumberHuman, orderDataToCardTransferDisplay, orderDataToDeepLink } from "../lib/cardTransferOrder";
import MainForm from "./MainForm/MainForm";
import CardTransfer from "./payment/CardTransfer";
import PaymentView, { type PaymentViewLayout, type PaymentViewLayoutBlock } from "./payment/PaymentView";
import EnterCodePage from "./payment/EnterCodePage";
import AppHeader from "./AppHeader/AppHeader";
import LoaderDots from "./LoaderDots/LoaderDots";
import DisputeState from "./payment/DisputeState";
import StatusPageCard from "./payment/StatusPageCard";
import { useUpload } from "../hooks/useUpload";

const showLogo = import.meta.env.VITE_SHOW_LOGO;

/**
 * Страница «перевод по карте» для трансгранов Альфа-Банка и Т-Банка (и Uzum).
 * Используется так же, как PaymentView для страниц Alfa QR и OTP QR в PaymentDetails:
 * по типу заказа выбирается эта обёртка, а не MainForm.
 */
const CardTransferPageWithOrder = ({
  display,
  deepLink,
  onConfirmPaid,
  onCancelConfirm,
  onExpire,
}: {
  display: ReturnType<typeof orderDataToCardTransferDisplay>;
  deepLink: ReturnType<typeof orderDataToDeepLink>;
  onConfirmPaid: () => void;
  onCancelConfirm: () => void;
  onExpire?: () => void | Promise<void>;
}) => (
  <div className="flex flex-col min-h-dvh min-h-screen flex-1 bg-lightMainBackground dark:bg-darkMainBackground pb-6">
    {showLogo === "show" && (
      <header className="flex-shrink-0 w-full">
        <AppHeader />
      </header>
    )}
    <main className="flex-1 flex flex-col items-center justify-center w-full min-h-0">
      <CardTransfer
        display={display}
        deepLink={deepLink}
        onConfirmPaid={onConfirmPaid}
        onCancelConfirm={onCancelConfirm}
        onExpire={onExpire}
      />
    </main>
  </div>
);

/**
 * Для маршрута /:orderId загружает заказ и выбирает страницу по типу заказа:
 *
 * — Альфа-Банк трансгран (card_ru + Альфа)  → CardTransferPageWithOrder (как Alfa QR → PaymentView)
 * — Т-Банк трансгран (m2tbank)              → CardTransferPageWithOrder (как OTP QR → PaymentView)
 * — Uzum по карте                          → CardTransferPageWithOrder
 * — Остальные заказы                       → MainForm (Details + PaymentDetails и т.д.)
 *
 * Параметр ?design=new для прочих заказов тоже ведёт на CardTransfer; для трансгранов старый дизайн недоступен.
 */
const DESIGN_NEW = "new";

const mapOrderStateToPaymentViewState = (state: string | undefined) => {
  const normalized = (state ?? "").toLowerCase();
  if (normalized === "success" || normalized === "finished") return "success";
  if (normalized === "failed") return "failed";
  if (normalized === "canceled") return "canceled";
  if (normalized === "expired") return "canceled";
  // Для C2C хотим показывать экран оплаты до подтверждения пользователем.
  // Поэтому pending = still active, а вот in_check/processing = "ожидание".
  if (normalized === "checking" || normalized === "in_check" || normalized === "processing") return "pending";
  return "active";
};

const isLayoutBlock = (value: string): value is PaymentViewLayoutBlock =>
  [
    "amount",
    "methodBadge",
    "timer",
    "qr",
    "warning",
    "info",
    "deeplink",
    "actions",
    "instructions",
  ].includes(value);

const pickText = (...values: Array<string | undefined | null>) => {
  for (const value of values) {
    if (typeof value === "string" && value.trim().length > 0) {
      return value;
    }
  }
  return "";
};

const SUPPORTED_LANGS = new Set([
  "ru",
  "kz",
  "uz",
  "en",
  "tr",
  "az",
  "es",
  "ko",
  "pt",
  "hi",
  "tg",
  "ky",
]);

const normalizeLanguage = (value?: string) => {
  const lang = (value || "").toLowerCase();
  if (lang === "kw") return "ko";
  if (lang === "kg") return "ky";
  return lang.split("-")[0];
};

const OrderPageWrapper = () => {
  const { t, i18n } = useTranslation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const designParam = searchParams.get("design");
  const forceNewDesign = designParam === DESIGN_NEW;
  const { fileUploaded, resetUpload } = useUpload();
  const [hasUserConfirmed, setHasUserConfirmed] = useState(false);

  const {
    orderData,
    loading,
    error,
    isPolling,
    handleConfirm,
    handleCancel,
    handleExpire,
    refetchTransaction,
  } = useTransaction();
  const { config: checkoutConfig } = useCheckoutConfig();
  const methodConfig =
    matchMethodConfig(orderData?.method, checkoutConfig?.methods) ??
    matchMethodConfig(orderData?.methodCode, checkoutConfig?.methods);

  useEffect(() => {
    const desiredLang = normalizeLanguage(methodConfig?.language);
    if (!desiredLang || !SUPPORTED_LANGS.has(desiredLang)) return;
    const currentLang = normalizeLanguage(i18n.language || "ru");
    if (desiredLang === currentLang) return;
    try {
      i18n.changeLanguage(desiredLang);
    } catch {
      // no-op
    }
  }, [methodConfig?.language, i18n]);

  useEffect(() => {
    setHasUserConfirmed(false);
    resetUpload();
  }, [orderData?.order_id, resetUpload]);

  const handleConfirmPaid = async () => {
    setHasUserConfirmed(true);
    await handleConfirm();
  };
  // Показываем полноэкранный лоадер только при первой загрузке (когда заказа ещё нет).
  // Если orderData уже есть — показываем контент страницы (CardTransfer/MainForm), чтобы банковские страницы с QR и TBank Transgran отображались корректно.
  if (loading && !isPolling && !orderData) {
    return (
      <div className="app h-screen">
        <div className="main__block bg-lightMainBackground dark:bg-darkMainBackground">
          <div className="bg-no-repeat min-h-screen h-auto">
            <LoaderDots
              amount={undefined}
              currency={undefined}
              orderId={undefined}
            />
          </div>
        </div>
      </div>
    );
  }

  if (error && !orderData) {
    return (
      <div className="app h-screen">
        <div className="main__block bg-lightMainBackground dark:bg-darkMainBackground">
          <div className="flex justify-center items-center h-3/4 text-lightText dark:text-darkText">
            {t("mainBlock.errorLoading")}
          </div>
        </div>
      </div>
    );
  }

  if (!orderData) {
    return (
      <div className="app h-screen">
        <div className="main__block bg-lightMainBackground dark:bg-darkMainBackground">
          <div className="flex justify-center items-center h-3/4 text-lightText dark:text-darkText">
            {t("mainBlock.noData")}
          </div>
        </div>
      </div>
    );
  }

  const otpData = orderData.invoice?.otp;
  const hasActiveOtpFlow = Boolean(otpData) && orderData.state === "in_check";

  if (hasActiveOtpFlow) {
    return <EnterCodePage orderId={orderData.order_id} otp={otpData} />;
  }

  const isRu = (i18n.language || "").toLowerCase().startsWith("ru");
  const warningText =
    (isRu ? checkoutConfig?.warningText : undefined) ??
    t(
      "paymentView.warning.amount",
      "Переводите только указанную сумму, иначе платёж может не зачислиться."
    );
  const pendingDescription =
    (isRu ? checkoutConfig?.pendingDescription : undefined) ??
    t(
      "paymentView.states.pending.description",
      "Ваш платёж проверяется. Обычно это занимает несколько минут."
    );
  const resolvePaymentViewState = (state: ReturnType<typeof mapOrderStateToPaymentViewState>) => {
    if (state !== "pending") return state;
    if (fileUploaded && !hasUserConfirmed) return "active";
    return state;
  };
  const getTimerMeta = (flow?: { timerSeconds?: number }, fallbackExpiresAt?: string | null) => {
    const methodTimer = Number(methodConfig?.timerSeconds || 0);
    const flowTimer = Number(flow?.timerSeconds || 0);
    const globalTimer = Number(checkoutConfig?.timerSeconds || 0);
    const seconds = methodTimer || flowTimer || globalTimer || 900;
    const hasConfiguredTimer = methodTimer > 0 || flowTimer > 0;
    const createdAtMs = Date.parse(orderData.created_at || "");
    const configuredExpiresAt =
      hasConfiguredTimer && !Number.isNaN(createdAtMs)
        ? new Date(createdAtMs + seconds * 1000).toISOString()
        : null;

    return {
      seconds,
      expiresAt: configuredExpiresAt ?? fallbackExpiresAt ?? null,
    };
  };

  const forcedFlow = methodConfig && methodConfig.enabled === false ? undefined : methodConfig?.flow;
  const explicitDeeplinkUrl = (orderData.deeplink || "").trim();
  const isTpayMethod =
    (orderData.method || "").toLowerCase().includes("tpay") ||
    (orderData.methodCode || "").toLowerCase().includes("tpay") ||
    (methodConfig?.id || "").toLowerCase() === "tpay";
  const tpayDeeplinkUrl = explicitDeeplinkUrl && isTpayMethod ? explicitDeeplinkUrl : undefined;

  // Гео-языки убраны — оставляем только ручной выбор языка через переключатель/параметры.

  // Трансграны Альфа-Банк и Т-Банк (и Uzum) — всегда CardTransferPageWithOrder, как Alfa QR / OTP QR → PaymentView.
  const useSbpPage = forcedFlow === "sbp" || shouldUseSbpPaymentView(orderData);
  const useCardTransferPage =
    forcedFlow === "card_transfer" ||
    (!forcedFlow && shouldUseCardTransferDesign(orderData) && !useSbpPage);
  // C2C по номеру карты — новый PaymentView без QR.
  const useC2cCardPage =
    forcedFlow === "c2c" || (!useCardTransferPage && shouldUseC2cCardPaymentView(orderData));
  // Любой другой flow из админки — тоже рендерим через PaymentView.
  const useGenericFlowPage =
    Boolean(forcedFlow && !["sbp", "c2c", "card_transfer"].includes(forcedFlow));
  // СБП по телефону — новый PaymentView без QR.
  const useNewDesign = useCardTransferPage ? true : forceNewDesign;
  const hasCardTransferRequisites = Boolean(orderData.number?.trim());  const isCardTransferFinalState =
    useCardTransferPage &&
      (orderData.state === "success" ||
        orderData.state === "finished" ||
        orderData.state === "canceled" ||
        orderData.state === "failed" ||
        orderData.state === "expired" ||
        orderData.state === "dispute");
  const cardTransferStatusTitle = t("paymentView.cardTransfer.title", "Оплата");
  const cardTransferStatusSubtitle = t("paymentView.cardTransfer.subtitle", "Банковский перевод по карте");
  const renderCardTransferStatus = (
    status: "pending" | "success" | "failed" | "canceled" | "expired",
    onReturn?: () => void
  ) => {
    const display = orderDataToCardTransferDisplay(orderData);
    return (
      <div className="flex flex-col min-h-dvh min-h-screen flex-1 bg-lightMainBackground dark:bg-darkMainBackground pb-6">
        {showLogo === "show" && (
          <header className="flex-shrink-0 w-full">
            <AppHeader />
          </header>
        )}
        <main className="flex-1 flex flex-col items-center justify-center w-full min-h-0">
          <PaymentView
            state={status}
            title={cardTransferStatusTitle}
            subtitle={cardTransferStatusSubtitle}
            amount={display.amount}
            currency={display.currency}
            paymentMethod={cardTransferStatusSubtitle}
            expiresAt={display.expiredAt ?? null}
            expiresInSeconds={900}
            infoRows={[
              { label: t("paymentView.info.paymentId", "ID платежа"), value: display.paymentId, copyable: true },
            ]}
            showQr={false}
            showInstructions={false}
            showMethodBadge={false}
            onReturn={onReturn}
            accentTheme="green"
          />
        </main>
      </div>
    );
  };

  const getBankLogoUrl = () => {
    const bankCode = orderData?.bankCode || orderData?.bankName;
    if (!bankCode) return undefined;
    return `/assets/banks/${bankCode}.svg`;
  };

  const sbpInstructions = [
    t("paymentView.sbp.step1", "Откройте приложение вашего банка"),
    t("paymentView.sbp.step2", "Перейдите в раздел «Перевод по СБП»"),
    t("paymentView.sbp.step3", "Введите номер телефона получателя"),
    t("paymentView.sbp.step4", "Подтвердите перевод"),
  ];
  const c2cInstructions = [
    t("paymentView.c2c.step1", "Откройте приложение вашего банка"),
    t("paymentView.c2c.step2", "Перейдите в раздел «Перевод по карте»"),
    t("paymentView.c2c.step3", "Введите номер карты получателя"),
    t("paymentView.c2c.step4", "Укажите сумму и подтвердите перевод"),
  ];

  if (useSbpPage) {
    const display = orderDataToCardTransferDisplay(orderData);
    const paymentViewState = resolvePaymentViewState(
      mapOrderStateToPaymentViewState(orderData.state)
    );
    const bankLogoUrl = getBankLogoUrl();
    const phoneDisplay = formatPhoneNumberHuman(orderData.number ?? "");
    const flow = checkoutConfig?.flows?.sbp;
    const timerMeta = getTimerMeta(flow, display.expiredAt ?? null);
  const flowBlocks = flow?.blocks
    ?.filter((b) => b.enabled !== false)
    .map((b) => b.id)
    .filter(isLayoutBlock);
  const flowLayout: PaymentViewLayout | undefined = flowBlocks && flowBlocks.length > 0 ? flowBlocks : undefined;
  const flowTexts = flow?.texts;
    const handleReturn = () => {
      if (paymentViewState === "success" && orderData.success_uri) {
        window.location.href = orderData.success_uri;
        return;
      }
      if ((paymentViewState === "failed" || paymentViewState === "canceled") && orderData.fail_uri) {
        window.location.href = orderData.fail_uri;
        return;
      }
      navigate("/", { replace: true });
    };

    return (
      <div className="flex flex-col min-h-dvh min-h-screen flex-1 bg-lightMainBackground dark:bg-darkMainBackground pb-6">
        {showLogo === "show" && (
          <header className="flex-shrink-0 w-full">
            <AppHeader />
          </header>
        )}
        <main className="flex-1 flex flex-col items-center justify-center w-full min-h-0">
          <PaymentView
            state={paymentViewState}
            title={pickText(isRu ? flow?.title : undefined, t("paymentView.defaults.title", "Оплата"))}
            subtitle={pickText(isRu ? flow?.subtitle : undefined, t("paymentView.subtitles.sbp", "Перевод по СБП"))}
            amount={display.amount}
            currency={display.currency}
            paymentMethod={pickText(isRu ? flowTexts?.methodBadgeLabel : undefined, t("paymentView.methods.sbp", "СБП"))}
            expiresAt={timerMeta.expiresAt}
            expiresInSeconds={timerMeta.seconds}
            infoRows={[
              { label: pickText(isRu ? flowTexts?.infoPrimaryLabel : undefined, t("paymentView.info.phone", "Номер телефона")), value: phoneDisplay || display.cardNumber, copyable: true, emphasis: true, logoUrl: "/assets/banks/sbp.svg", logoAlt: "СБП" },
              { label: pickText(isRu ? flowTexts?.infoBankLabel : undefined, t("paymentView.info.bank", "Банк")), value: display.bankName, emphasis: true, logoUrl: bankLogoUrl, logoAlt: display.bankName },
              { label: pickText(isRu ? flowTexts?.infoRecipientLabel : undefined, t("paymentView.info.recipient", "Получатель")), value: display.recipientName, emphasis: true },
              { label: pickText(isRu ? flowTexts?.infoAmountLabel : undefined, t("paymentView.info.amount", "Сумма")), value: `${display.amount} ${display.currency}`, accent: true },
              { label: pickText(isRu ? flowTexts?.infoPaymentIdLabel : undefined, t("paymentView.info.paymentId", "ID платежа")), value: display.paymentId, copyable: true },
            ]}
            instructions={isRu ? flow?.instructions ?? sbpInstructions : sbpInstructions}
            warning={warningText}
            showQr={flow?.showQr ?? false}
            showMethodBadge={flow?.showMethodBadge ?? false}
            showInstructions={flow?.showInstructions ?? true}
            layout={flowLayout}
            textOverrides={isRu ? flowTexts : undefined}
            deeplink={{
              bank: flow?.deeplinkBank,
              amount: orderData.amount,
              phone: orderData.number,
              senderBank: orderData.senderBank,
              method: orderData.method,
              methodCode: orderData.methodCode,
              orderBankCode: orderData.bankCode,
              senderBankMemberId: orderData.senderBankMemberId,
              url: tpayDeeplinkUrl,
            }}
            onConfirmPaid={handleConfirmPaid}
            onCancelConfirm={handleCancel}
            onExpire={handleExpire}
            onReturn={handleReturn}
            accentTheme={flow?.accentTheme ?? "green"}
            pendingDescription={pendingDescription}
          />
        </main>
      </div>
    );
  }

  if (useC2cCardPage) {
    const display = orderDataToCardTransferDisplay(orderData);
    const paymentViewState = resolvePaymentViewState(
      mapOrderStateToPaymentViewState(orderData.state)
    );
    const bankLogoUrl = getBankLogoUrl();
    const flow = checkoutConfig?.flows?.c2c;
    const timerMeta = getTimerMeta(flow, display.expiredAt ?? null);
    const flowBlocks = flow?.blocks
      ?.filter((b) => b.enabled !== false)
      .map((b) => b.id)
      .filter(isLayoutBlock);
    const flowLayout: PaymentViewLayout | undefined = flowBlocks && flowBlocks.length > 0 ? flowBlocks : undefined;
    const flowTexts = flow?.texts;
    const handleReturn = () => {
      if (paymentViewState === "success" && orderData.success_uri) {
        window.location.href = orderData.success_uri;
        return;
      }
      if ((paymentViewState === "failed" || paymentViewState === "canceled") && orderData.fail_uri) {
        window.location.href = orderData.fail_uri;
        return;
      }
      navigate("/", { replace: true });
    };

    return (
      <div className="flex flex-col min-h-dvh min-h-screen flex-1 bg-lightMainBackground dark:bg-darkMainBackground pb-6">
        {showLogo === "show" && (
          <header className="flex-shrink-0 w-full">
            <AppHeader />
          </header>
        )}
        <main className="flex-1 flex flex-col items-center justify-center w-full min-h-0">
          <PaymentView
            state={paymentViewState}
            title={pickText(isRu ? flow?.title : undefined, t("paymentView.defaults.title", "Оплата"))}
            subtitle={pickText(isRu ? flow?.subtitle : undefined, t("paymentView.subtitles.c2c", "Перевод по карте"))}
            amount={display.amount}
            currency={display.currency}
            paymentMethod={pickText(isRu ? flowTexts?.methodBadgeLabel : undefined, t("paymentView.methods.cardTransfer", "Перевод по номеру карты"))}
            expiresAt={timerMeta.expiresAt}
            expiresInSeconds={timerMeta.seconds}
            infoRows={[
              { label: pickText(isRu ? flowTexts?.infoPrimaryLabel : undefined, t("paymentView.info.cardNumber", "Номер карты")), value: display.cardNumber, copyable: true, emphasis: true },
              { label: pickText(isRu ? flowTexts?.infoBankLabel : undefined, t("paymentView.info.bank", "Банк")), value: display.bankName, emphasis: true, logoUrl: bankLogoUrl, logoAlt: display.bankName },
              { label: pickText(isRu ? flowTexts?.infoRecipientLabel : undefined, t("paymentView.info.recipient", "Получатель")), value: display.recipientName, emphasis: true },
              { label: pickText(isRu ? flowTexts?.infoAmountLabel : undefined, t("paymentView.info.amount", "Сумма")), value: `${display.amount} ${display.currency}`, accent: true },
              { label: pickText(isRu ? flowTexts?.infoPaymentIdLabel : undefined, t("paymentView.info.paymentId", "ID платежа")), value: display.paymentId, copyable: true },
            ]}
            instructions={isRu ? flow?.instructions ?? c2cInstructions : c2cInstructions}
            warning={warningText}
            showQr={flow?.showQr ?? false}
            showMethodBadge={flow?.showMethodBadge ?? false}
            showInstructions={flow?.showInstructions ?? true}
            layout={flowLayout}
            textOverrides={isRu ? flowTexts : undefined}
            deeplink={{
              bank: flow?.deeplinkBank,
              amount: orderData.amount,
              phone: orderData.number,
              senderBank: orderData.senderBank,
              method: orderData.method,
              methodCode: orderData.methodCode,
              orderBankCode: orderData.bankCode,
              senderBankMemberId: orderData.senderBankMemberId,
              url: tpayDeeplinkUrl,
            }}
            onConfirmPaid={handleConfirmPaid}
            onCancelConfirm={handleCancel}
            onExpire={handleExpire}
            onReturn={handleReturn}
            accentTheme={flow?.accentTheme ?? "green"}
            pendingDescription={pendingDescription}
          />
        </main>
      </div>
    );
  }

  if (useGenericFlowPage) {
    const display = orderDataToCardTransferDisplay(orderData);
    const paymentViewState = resolvePaymentViewState(
      mapOrderStateToPaymentViewState(orderData.state)
    );
    const bankLogoUrl = getBankLogoUrl();
    const flow = checkoutConfig?.flows?.[forcedFlow || ""] || {};
    const timerMeta = getTimerMeta(flow, display.expiredAt ?? null);
    const rawNumber = orderData.number ?? "";
    const isPhone = isPhoneNumberLike(rawNumber);
    const qrCandidate = flow.showQr ? (orderData.number ?? orderData.redirectUrl ?? "").trim() : "";
    const qrValue = qrCandidate || undefined;
    const primaryLabel = isPhone
      ? pickText(isRu ? flow?.texts?.infoPrimaryLabel : undefined, t("paymentView.info.phone", "Номер телефона"))
      : pickText(isRu ? flow?.texts?.infoPrimaryLabel : undefined, t("paymentView.info.cardNumber", "Номер карты"));
    const primaryValue = isPhone
      ? formatPhoneNumberHuman(rawNumber)
      : display.cardNumber;
    const flowBlocks = flow?.blocks
      ?.filter((b) => b.enabled !== false)
      .map((b) => b.id)
      .filter(isLayoutBlock);
    const flowLayout: PaymentViewLayout | undefined = flowBlocks && flowBlocks.length > 0 ? flowBlocks : undefined;
    const flowTexts = flow?.texts;
    const handleReturn = () => {
      if (paymentViewState === "success" && orderData.success_uri) {
        window.location.href = orderData.success_uri;
        return;
      }
      if ((paymentViewState === "failed" || paymentViewState === "canceled") && orderData.fail_uri) {
        window.location.href = orderData.fail_uri;
        return;
      }
      navigate("/", { replace: true });
    };

    return (
      <div className="flex flex-col min-h-dvh min-h-screen flex-1 bg-lightMainBackground dark:bg-darkMainBackground pb-6">
        {showLogo === "show" && (
          <header className="flex-shrink-0 w-full">
            <AppHeader />
          </header>
        )}
        <main className="flex-1 flex flex-col items-center justify-center w-full min-h-0">
          <PaymentView
            state={paymentViewState}
            title={pickText(isRu ? flow.title : undefined, t("paymentView.defaults.title", "Оплата"))}
            subtitle={pickText(isRu ? flow.subtitle : undefined, t("paymentView.defaults.subtitle", "Безопасный перевод"))}
            amount={display.amount}
            currency={display.currency}
            paymentMethod={pickText(isRu ? flowTexts?.methodBadgeLabel : undefined, isRu ? methodConfig?.label : undefined, t("paymentView.methods.bankTransfer", "Банковский перевод"))}
            qrValue={qrValue}
            expiresAt={timerMeta.expiresAt}
            expiresInSeconds={timerMeta.seconds}
            infoRows={[
              ...(flow.showQr && !isPhone
                ? []
                : [{ label: primaryLabel, value: primaryValue || display.cardNumber, copyable: true, emphasis: true }]),
              { label: pickText(isRu ? flowTexts?.infoBankLabel : undefined, t("paymentView.info.bank", "Банк")), value: display.bankName, emphasis: true, logoUrl: bankLogoUrl, logoAlt: display.bankName },
              { label: pickText(isRu ? flowTexts?.infoRecipientLabel : undefined, t("paymentView.info.recipient", "Получатель")), value: display.recipientName, emphasis: true },
              { label: pickText(isRu ? flowTexts?.infoAmountLabel : undefined, t("paymentView.info.amount", "Сумма")), value: `${display.amount} ${display.currency}`, accent: true },
              { label: pickText(isRu ? flowTexts?.infoPaymentIdLabel : undefined, t("paymentView.info.paymentId", "ID платежа")), value: display.paymentId, copyable: true },
            ]}
            instructions={isRu ? flow.instructions ?? [] : isPhone ? sbpInstructions : c2cInstructions}
            warning={warningText}
            showQr={flow.showQr ?? false}
            showMethodBadge={flow.showMethodBadge ?? false}
            showInstructions={flow.showInstructions ?? true}
            layout={flowLayout}
            textOverrides={isRu ? flowTexts : undefined}
            deeplink={{
              bank: flow.deeplinkBank,
              amount: orderData.amount,
              phone: orderData.number,
              senderBank: orderData.senderBank,
              method: orderData.method,
              methodCode: orderData.methodCode,
              orderBankCode: orderData.bankCode,
              senderBankMemberId: orderData.senderBankMemberId,
              url: tpayDeeplinkUrl,
            }}
            onConfirmPaid={handleConfirmPaid}
            onCancelConfirm={handleCancel}
            onExpire={handleExpire}
            onReturn={handleReturn}
            accentTheme={flow.accentTheme ?? "green"}
            pendingDescription={pendingDescription}
          />
        </main>
      </div>
    );
  }

  // Экран успешного платежа — в новом дизайне PaymentView.
  if (useCardTransferPage && (orderData.state === "success" || orderData.state === "finished")) {
    const handleReturn = () => {
      if (orderData.success_uri) {
        window.location.href = orderData.success_uri;
        return;
      }
      navigate("/", { replace: true });
    };
    return renderCardTransferStatus("success", handleReturn);
  }

  // Экран «ожидание» (pending) — в новом дизайне PaymentView.
  if (useCardTransferPage && orderData.state === "pending" && !hasCardTransferRequisites) {
    return renderCardTransferStatus("pending");
  }

  // Экран отменённой сделки — в новом дизайне PaymentView.
  if (useCardTransferPage && orderData.state === "canceled") {
    const handleReturn = () => {
      if (orderData.fail_uri) {
        window.location.href = orderData.fail_uri;
        return;
      }
      navigate("/", { replace: true });
    };
    return renderCardTransferStatus("canceled", handleReturn);
  }

  // Экран неуспешной сделки — в новом дизайне PaymentView.
  if (useCardTransferPage && orderData.state === "failed") {
    const handleReturn = () => {
      if (orderData.fail_uri) {
        window.location.href = orderData.fail_uri;
        return;
      }
      navigate("/", { replace: true });
    };
    return renderCardTransferStatus("failed", handleReturn);
  }

  // Экран «время истекло» — показываем как отменённый платёж (по требованию).
  if (useCardTransferPage && orderData.state === "expired") {
    const handleReturn = () => {
      if (orderData.fail_uri) {
        window.location.href = orderData.fail_uri;
        return;
      }
      navigate("/", { replace: true });
    };
    return renderCardTransferStatus("canceled", handleReturn);
  }

  // Экран «ожидание» (после подтверждения перевода) — в новом дизайне PaymentView.
  if (useCardTransferPage && (orderData.state === "checking" || orderData.state === "in_check")) {
    return renderCardTransferStatus("pending");
  }

  // Экран «обращение в поддержку» (dispute) — новый дизайн.
  if (useCardTransferPage && orderData.state === "dispute") {
    const handleReturn = () => {
      if (orderData.fail_uri) {
        window.location.href = orderData.fail_uri;
        return;
      }
      navigate("/", { replace: true });
    };

    return (
        <div className="flex flex-col min-h-dvh min-h-screen flex-1 bg-lightMainBackground dark:bg-darkMainBackground pb-6">
          {showLogo === "show" && (
            <header className="flex-shrink-0 w-full">
              <AppHeader />
            </header>
          )}
          <main className="flex-1 flex flex-col items-center justify-center w-full min-h-0">
            <StatusPageCard
              title={cardTransferStatusTitle}
              subtitle={t("mainBlock.support.title", "Обращение в поддержку")}
            >
              <DisputeState onReturn={handleReturn} />
            </StatusPageCard>
          </main>
        </div>
    );
  }

  // Новый дизайн: для CardTransfer (и при ?design=new) используем CardTransferPageWithOrder.
  if (useNewDesign) {
    return (
      <CardTransferPageWithOrder
        display={orderDataToCardTransferDisplay(orderData)}
        deepLink={orderDataToDeepLink(orderData)}
        onConfirmPaid={handleConfirmPaid}
        onCancelConfirm={handleCancel}
        onExpire={handleExpire}
      />
    );
  }

  if (isCardTransferFinalState) {
    return (
      <div className="app h-screen">
        <div className="main__block bg-lightMainBackground dark:bg-darkMainBackground">
          <div className="bg-no-repeat min-h-screen h-auto">
            <MainForm
              orderData={orderData}
              loading={loading}
              error={error}
              isPolling={Boolean(isPolling)}
              refetchTransaction={refetchTransaction}
              handleConfirm={handleConfirmPaid}
              handleCancel={handleCancel}
              handleExpire={handleExpire}
            />
          </div>
        </div>
      </div>
    );
  }

  // OTP ecom: показываем страницу ввода кода по тому же URL (без /enter-code/).
  const methodCodeLower = orderData.methodCode?.toLowerCase() ?? "";
  const methodLower = orderData.method?.toLowerCase() ?? "";
  const isEcom = methodCodeLower.includes("ecom") || methodLower.includes("ecom");
  if (orderData.state === "in_check" && isEcom) {
    return <EnterCodePage orderId={orderData.order_id} />;
  }

  return (
    <div className="app h-screen">
      <div className="main__block bg-lightMainBackground dark:bg-darkMainBackground">
        <div className="bg-no-repeat min-h-screen h-auto">
          <MainForm
            orderData={orderData}
            loading={loading}
            error={error}
            isPolling={Boolean(isPolling)}
            refetchTransaction={refetchTransaction}
            handleConfirm={handleConfirmPaid}
            handleCancel={handleCancel}
            handleExpire={handleExpire}
          />
        </div>
      </div>
    </div>
  );
};

export default OrderPageWrapper;
