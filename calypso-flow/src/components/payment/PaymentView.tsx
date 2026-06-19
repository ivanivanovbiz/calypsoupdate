import { useState, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import PaymentContainer from "./PaymentContainer";
import PaymentHeader from "./PaymentHeader";
import AmountDisplay from "./AmountDisplay";
import PaymentMethodBadge from "./PaymentMethodBadge";
import QRCodeDisplay from "./QRCodeDisplay";
import TimerChip from "./TimerChip";
import InstructionsList from "./InstructionsList";
import ReceiptUploadCard from "./ReceiptUploadCard";
import PaymentActions from "./PaymentActions";
import PaymentInfo from "./PaymentInfo";
import PaymentStatusView from "./PaymentStatusView";
import CancelPopup from "../CancelPopup/CancelPopup";
import DeepLinkButton from "../DeepLinkButton/DeepLinkButton";
import { PaymentViewThemeProvider, type PaymentViewAccentTheme } from "./PaymentViewThemeContext";

export type PaymentViewState = "active" | "pending" | "success" | "failed" | "expired" | "canceled";
export type PaymentViewLayoutBlock =
  | "amount"
  | "methodBadge"
  | "timer"
  | "qr"
  | "warning"
  | "info"
  | "deeplink"
  | "actions"
  | "instructions";
export type PaymentViewLayout = PaymentViewLayoutBlock[];

export interface PaymentInfoRow {
  label: string;
  value: string;
  accent?: boolean;
  copyable?: boolean;
  emphasis?: boolean;
  logoUrl?: string;
  logoAlt?: string;
}

export interface PaymentViewProps {
  /** Заголовок (например "Оплата") */
  title?: string;
  /** Подзаголовок (например "Безопасный перевод") */
  subtitle?: string;
  /** Сумма к оплате (отображаемое число) */
  amount: string;
  /** Валюта (например "₽") */
  currency?: string;
  /** Текст метода оплаты (например "Банковский перевод") */
  paymentMethod?: string;
  /** Показывать бейдж метода оплаты */
  showMethodBadge?: boolean;
  /** URL или строка для QR-кода */
  qrValue?: string;
  /** Показывать QR */
  showQr?: boolean;
  /** Время до истечения в секундах */
  expiresInSeconds?: number;
  /** Серверное время истечения (например orderData.expired_at). Если задано — таймер считается от него и переживает refresh. */
  expiresAt?: string | null;
  /** Строки информации (ID платежа, сумма и т.д.) */
  infoRows: PaymentInfoRow[];
  /** Шаги инструкции по оплате */
  instructions?: string[];
  /** Показывать инструкцию */
  showInstructions?: boolean;
  /** Показывать блок загрузки чека */
  showReceiptUpload?: boolean;
  /** Предупреждение под инструкцией */
  warning?: string;
  /** Текст для экрана ожидания */
  pendingDescription?: string;
  /** Обернуть в мобильный фрейм (карточка с notch). false = только контент для встраивания в свою страницу */
  withFrame?: boolean;
  /** Начальное состояние (для управляемого режима передавайте state + onStateChange) */
  initialState?: PaymentViewState;
  /** Управляемое состояние */
  state?: PaymentViewState;
  /** Колбэк при смене состояния (pending, success, failed, expired) */
  onStateChange?: (state: PaymentViewState) => void;
  /** Колбэк при нажатии "Я оплатил" */
  onConfirmPaid?: () => void;
  /** Колбэк при нажатии «Отменить платёж» (открывает диалог) */
  onCancel?: () => void;
  /** Колбэк при подтверждении отмены в диалоге («Отменить транзакцию») — отправка статуса canceled, refetch, экран итогового статуса */
  onCancelConfirm?: () => void;
  /** Колбэк при истечении времени */
  onExpire?: () => void;
  /** Колбэк при нажатии кнопки «Назад» в шапке */
  onBack?: () => void;
  /** Колбэк для кнопки возврата на сайт в success/failed/canceled */
  onReturn?: () => void;
  /** Тема акцента: синий (Сбербанк) или красный (Альфа-Банк) */
  accentTheme?: PaymentViewAccentTheme;
  /** Конфигурация диплинка */
  deeplink?: {
    bank?: string;
    amount?: string | number;
    phone?: string;
    senderBank?: string;
    method?: string;
    methodCode?: string;
    orderBankCode?: string;
    senderBankMemberId?: string;
    label?: string;
    url?: string;
  };
  /** Порядок блоков в активном состоянии */
  layout?: PaymentViewLayout;
  /** Текстовые переопределения */
  textOverrides?: {
    amountLabel?: string;
    timerLabel?: string;
    instructionsTitle?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    deeplinkLabel?: string;
    warningText?: string;
  };
}

/**
 * Единый блок экрана оплаты для встраивания в другой проект.
 * Содержит только UI: сумма, метод, QR, таймер, инструкция, реквизиты, кнопки.
 */
const PaymentView = ({
  title: titleProp,
  subtitle: subtitleProp,
  amount,
  currency = "₽",
  paymentMethod: paymentMethodProp,
  showMethodBadge = true,
  qrValue,
  showQr = true,
  expiresInSeconds = 600,
  expiresAt = null,
  infoRows,
  instructions: instructionsProp,
  showInstructions = true,
  showReceiptUpload = true,
  warning,
  pendingDescription,
  withFrame = true,
  initialState = "active",
  state: controlledState,
  onStateChange,
  onConfirmPaid,
  onCancel,
  onCancelConfirm,
  onExpire,
  onBack,
  onReturn,
  accentTheme = "blue",
  deeplink,
  layout,
  textOverrides,
}: PaymentViewProps) => {
  const { t } = useTranslation();
  const [innerState, setInnerState] = useState<PaymentViewState>(initialState);
  const isControlled = controlledState !== undefined;
  const state = controlledState ?? innerState;
  const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);

  const title = titleProp ?? t("paymentView.defaults.title", "Оплата");
  const subtitle = subtitleProp ?? t("paymentView.defaults.subtitle", "Безопасный перевод");
  const paymentMethod = paymentMethodProp ?? t("paymentView.methods.bankTransfer", "Банковский перевод");
  const instructions = instructionsProp ?? [];
  const deeplinkBank = deeplink?.bank;
  const explicitDeeplink = (deeplink?.url ?? "").trim();
  const hasExplicitDeeplink = Boolean(explicitDeeplink);
  const deeplinkEnabled = hasExplicitDeeplink || Boolean(deeplinkBank && deeplinkBank !== "none");
  const deeplinkSenderBank =
    deeplinkBank === "auto" ? deeplink?.senderBank : deeplinkBank;
  const deeplinkPhone = (deeplink?.phone ?? "").trim();
  const deeplinkAmountRaw = deeplink?.amount ?? amount;
  const deeplinkAmountValue = String(deeplinkAmountRaw ?? "").replace(/\s/g, "");

  const setStateAndNotify = useCallback(
    (s: PaymentViewState) => {
      if (!isControlled) {
        setInnerState(s);
      }
      onStateChange?.(s);
    },
    [isControlled, onStateChange]
  );

  const handleExpire = useCallback(() => {
    setStateAndNotify("expired");
    onExpire?.();
  }, [setStateAndNotify, onExpire]);

  const handleConfirmPaid = useCallback(() => {
    setStateAndNotify("pending");
    onConfirmPaid?.();
  }, [setStateAndNotify, onConfirmPaid]);

  const handleCancel = useCallback(() => {
    setIsCancelConfirmOpen(true);
    onCancel?.();
  }, [onCancel]);

  const initialRemainingSeconds = useMemo(() => {
    if (!expiresAt) return expiresInSeconds;
    const ms = Date.parse(expiresAt);
    if (Number.isNaN(ms)) return expiresInSeconds;
    return Math.max(0, Math.floor((ms - Date.now()) / 1000));
  }, [expiresAt, expiresInSeconds]);

  const paymentIdFromRows = useMemo(() => {
    const idRow = infoRows.find((row) => /id/i.test(row.label));
    return idRow?.value ?? "";
  }, [infoRows]);

  const normalizeOverride = (value?: string) => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  };
  const normalizedOverrides = textOverrides
    ? {
        amountLabel: normalizeOverride(textOverrides.amountLabel),
        timerLabel: normalizeOverride(textOverrides.timerLabel),
        instructionsTitle: normalizeOverride(textOverrides.instructionsTitle),
        confirmLabel: normalizeOverride(textOverrides.confirmLabel),
        cancelLabel: normalizeOverride(textOverrides.cancelLabel),
        deeplinkLabel: normalizeOverride(textOverrides.deeplinkLabel),
        warningText: normalizeOverride(textOverrides.warningText),
      }
    : {};

  const warningText = normalizedOverrides.warningText ?? warning;

  const blockMap = {
    amount: (
      <AmountDisplay
        cryptoAmount={amount}
        cryptoCurrency={currency}
        fiatAmount={amount}
        fiatCurrency=""
        label={normalizedOverrides.amountLabel}
      />
    ),
    methodBadge: showMethodBadge ? (
      <PaymentMethodBadge method={paymentMethod} />
    ) : null,
    timer: (
      <TimerChip
        expiresInSeconds={expiresInSeconds}
        initialRemainingSeconds={initialRemainingSeconds}
        onExpire={handleExpire}
        asRow
        label={normalizedOverrides.timerLabel}
      />
    ),
    qr: showQr && qrValue ? <QRCodeDisplay value={qrValue} /> : null,
    warning: warningText ? (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6, duration: 0.4 }}
        className="px-5"
      >
        <div className="mt-2 p-3 md:p-4 rounded-xl bg-red/10 dark:bg-red-darkDefault/10 border border-red/20 dark:border-red-darkDefault/20 flex items-start gap-2">
          <span className="w-4 h-4 md:w-5 md:h-5 rounded-full bg-red/20 dark:bg-red-darkDefault/20 flex items-center justify-center text-[10px] md:text-xs text-red dark:text-red-darkDefault font-bold">
            !
          </span>
          <p className="text-xs md:text-sm text-red dark:text-red-darkDefault leading-relaxed font-medium">
            {warningText}
          </p>
        </div>
      </motion.div>
    ) : null,
    info: <PaymentInfo rows={infoRows} />,
    deeplink:
      deeplinkEnabled && (hasExplicitDeeplink || (deeplinkPhone && deeplinkAmountValue)) ? (
        <div className="px-5 mt-4">
          <DeepLinkButton
            senderBank={deeplinkSenderBank}
            amount={deeplinkAmountValue}
            phone={deeplinkPhone}
            method={deeplink?.method}
            methodCode={deeplink?.methodCode}
            orderBankCode={deeplink?.orderBankCode}
            senderBankMemberId={deeplink?.senderBankMemberId}
            explicitLink={explicitDeeplink || undefined}
            label={
              normalizedOverrides.deeplinkLabel ??
              deeplink?.label ??
              t("paymentView.buttons.openInApp", "Открыть в приложении")
            }
          />
        </div>
      ) : null,
    actions: (
      <PaymentActions
        onConfirmPaid={handleConfirmPaid}
        onCancel={handleCancel}
        confirmLabel={normalizedOverrides.confirmLabel}
        cancelLabel={normalizedOverrides.cancelLabel}
      />
    ),
    instructions:
      showReceiptUpload || (showInstructions && instructions.length > 0) ? (
        <>
          {showReceiptUpload && <ReceiptUploadCard />}
          {showInstructions && instructions.length > 0 && (
            <InstructionsList
              instructions={instructions}
              title={normalizedOverrides.instructionsTitle}
            />
          )}
        </>
      ) : null,
  } as const;

  const defaultLayout: PaymentViewLayout = [
    "amount",
    "methodBadge",
    "timer",
    "qr",
    "warning",
    "info",
    "deeplink",
    "actions",
    "instructions",
  ];
  const layoutToRender: PaymentViewLayout = layout && layout.length > 0 ? layout : defaultLayout;
  const activeBlocks = layoutToRender.map((blockId) => (
    <div key={blockId}>{blockMap[blockId] ?? null}</div>
  ));

  const content = (
    <PaymentViewThemeProvider value={accentTheme}>
      <PaymentHeader title={title} subtitle={subtitle} onBack={onBack} />

      <AnimatePresence mode="wait">
        {state === "active" && (
          <motion.div
            key="active"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, x: -30 }}
            transition={{ duration: 0.35 }}
            className="flex-1 pb-4"
          >
            {activeBlocks}
          </motion.div>
        )}
        {state === "pending" && (
          <PaymentStatusView
            variant="pending"
            amount={amount}
            currency={currency}
            paymentId={paymentIdFromRows}
            descriptionOverride={pendingDescription}
          />
        )}
        {state === "success" && (
          <PaymentStatusView
            variant="success"
            amount={amount}
            currency={currency}
            paymentId={paymentIdFromRows}
            onReturn={onReturn}
          />
        )}
        {state === "failed" && (
          <PaymentStatusView
            variant="failed"
            amount={amount}
            currency={currency}
            paymentId={paymentIdFromRows}
            onReturn={onReturn}
          />
        )}
        {state === "canceled" && (
          <PaymentStatusView
            variant="canceled"
            amount={amount}
            currency={currency}
            paymentId={paymentIdFromRows}
            onReturn={onReturn}
          />
        )}
        {state === "expired" && (
          <PaymentStatusView
            variant="expired"
            amount={amount}
            currency={currency}
            paymentId={paymentIdFromRows}
            onReturn={onReturn}
          />
        )}
      </AnimatePresence>
      <CancelPopup
        isOpen={isCancelConfirmOpen}
        onClose={() => setIsCancelConfirmOpen(false)}
        onCancelConfirm={() => {
          onCancelConfirm?.();
          setStateAndNotify("canceled");
          setIsCancelConfirmOpen(false);
        }}
      />
    </PaymentViewThemeProvider>
  );

  if (withFrame) {
    return <PaymentContainer>{content}</PaymentContainer>;
  }
  return (
    <div className="flex flex-col min-h-[500px] md:min-h-[560px] w-full max-w-[430px] md:max-w-[560px] lg:max-w-[620px] mx-auto bg-lightBackground dark:bg-base-dark rounded-2xl md:rounded-3xl border border-whiteDefault dark:border-darkBorder overflow-hidden">
      {content}
    </div>
  );
};

export default PaymentView;
