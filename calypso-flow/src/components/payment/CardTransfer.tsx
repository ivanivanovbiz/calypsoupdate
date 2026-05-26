import { useState, useCallback, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { ClipboardDocumentIcon, CheckIcon } from "@heroicons/react/24/outline";
import PaymentContainer from "./PaymentContainer";
import PaymentHeader from "./PaymentHeader";
import CardTransferDetails from "./CardTransferDetails";
import CardTransferActions, { type CardTransferDeepLinkProps } from "./CardTransferActions";
import CardTransferInstructions from "./CardTransferInstructions";
import CancelPopup from "../CancelPopup/CancelPopup";
import MainDeepLinkButton from "../DeepLinkButton/DeepLinkButton";
import "../DeepLinkButton/DeepLinkButton.css";
import ExpiredState from "./ExpiredState";
import {
  attemptDeepLinks,
  detectClientPlatform,
  generateDeepLinks,
  getSenderVariant,
  isTransborderMethod,
  resolveBankCodeForVariant,
  resolveBankMemberId,
  resolvePreferredVariant,
} from "../../lib/deeplinks";

export interface CardTransferDisplayProps {
  cardNumber?: string;
  bankName?: string;
  recipientName?: string;
  amount?: string;
  currency?: string;
  paymentId?: string;
  expiredAt?: string;
}

interface CardTransferProps {
  /** Вызывается при нажатии «Confirm transfer» (отправка статуса на бэк) */
  onConfirmPaid?: () => void | Promise<void>;
  /** Как на странице Альфа: вызывается при подтверждении отмены в попапе */
  onCancelConfirm?: () => void | Promise<void>;
  /** Вызывается при истечении таймера — отправка статуса expired и показ экрана «Время истекло» */
  onExpire?: () => void | Promise<void>;
  /** Пропсы для кнопки «Quick pay» (DeepLinkButton) — открытие приложения банка */
  deepLink?: CardTransferDeepLinkProps;
  /** Данные для отображения (реквизиты, сумма) */
  display?: CardTransferDisplayProps;
}

const CardTransfer = ({ onConfirmPaid: onConfirmPaidProp, onCancelConfirm, onExpire, deepLink, display }: CardTransferProps) => {
  const { t } = useTranslation();
  const [isCancelPopupOpen, setIsCancelPopupOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [isExpired, setIsExpired] = useState(false);
  const isExpiredOnceRef = useRef(false);
  const resolvedDeepLink = deepLink;
  const autoDeepLinkAttemptedRef = useRef(false);
  const isDesktopClient = detectClientPlatform() === "desktop";

  const paymentIdLabel = t("paymentView.info.paymentId", "ID платежа");
  const paymentIdValue = display?.paymentId ?? "";
  const cardNumber = display?.cardNumber ?? "";
  const bankName = display?.bankName ?? "";
  const recipientName = display?.recipientName ?? "";
  const amount = display?.amount ?? "";
  const currency = display?.currency ?? "₽";

  const copyPaymentId = useCallback(() => {
    void navigator.clipboard.writeText(paymentIdValue);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  }, [paymentIdValue]);

  const handleExpire = useCallback(() => {
    if (!onExpire) return;
    void Promise.resolve(onExpire());
  }, [onExpire]);

  const markExpired = useCallback(() => {
    if (isExpiredOnceRef.current) return;
    isExpiredOnceRef.current = true;
    setIsExpired(true);
  }, []);

  const expiredAt = display?.expiredAt;
  const paymentId = display?.paymentId ?? "";
  const TIMER_END_KEY = "payment_timer_end";

  const getOrSetTimerEnd = useCallback(
    (computeEnd: () => number): number => {
      const key = `${TIMER_END_KEY}_${paymentId || "default"}`;
      try {
        const stored = sessionStorage.getItem(key);
        if (stored) {
          const end = parseInt(stored, 10);
          if (Number.isFinite(end) && end > Date.now()) return end;
        }
      } catch {
        /* ignore */
      }
      const end = computeEnd();
      try {
        sessionStorage.setItem(key, String(end));
      } catch {
        /* ignore */
      }
      return end;
    },
    [paymentId]
  );

  const parseExpiredAtToEndTime = useCallback((value: string): number | null => {
    if (!value || typeof value !== "string") return null;
    const trimmed = value.trim();
    const mmssMatch = trimmed.match(/^(\d{1,3}):(\d{2})$/);
    if (mmssMatch) {
      const minutes = parseInt(mmssMatch[1], 10);
      const seconds = parseInt(mmssMatch[2], 10);
      if (Number.isFinite(minutes) && Number.isFinite(seconds) && seconds < 60) {
        return Date.now() + (minutes * 60 + seconds) * 1000;
      }
    }
    const asDate = new Date(trimmed).getTime();
    return Number.isFinite(asDate) ? asDate : null;
  }, []);

  const getRemainingSeconds = useCallback(() => {
    if (!expiredAt) return null;
    const parsed = parseExpiredAtToEndTime(expiredAt);
    if (parsed == null) return null;
    const trimmed = expiredAt.trim();
    const isMmss = /^\d{1,3}:\d{2}$/.test(trimmed);
    const end = isMmss ? getOrSetTimerEnd(() => parsed) : parsed;
    return Math.max(0, Math.floor((end - Date.now()) / 1000));
  }, [expiredAt, parseExpiredAtToEndTime, getOrSetTimerEnd]);

  const [timerSeconds, setTimerSeconds] = useState(() => {
    if (!display?.expiredAt) return 795;
    const remaining = getRemainingSeconds();
    return remaining !== null ? remaining : 795;
  });

  const hadPositiveRemainingRef = useRef(timerSeconds > 0);

  useEffect(() => {
    if (isExpired) return;
    if (expiredAt) {
      const remainingNow = getRemainingSeconds();
      if (remainingNow !== null && remainingNow <= 0) {
        setTimerSeconds(0);
        hadPositiveRemainingRef.current = false;
        markExpired();
        handleExpire();
        return;
      }

      const tick = () => {
        const remaining = getRemainingSeconds();
        setTimerSeconds(remaining ?? 0);
        if (remaining !== null && remaining > 0) hadPositiveRemainingRef.current = true;
        if (remaining !== null && remaining <= 0 && hadPositiveRemainingRef.current) {
          hadPositiveRemainingRef.current = false;
          markExpired();
          handleExpire();
        }
      };
      tick();
      const interval = setInterval(tick, 1000);
      return () => clearInterval(interval);
    }
    const interval = setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          markExpired();
          handleExpire();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [expiredAt, getRemainingSeconds, handleExpire, isExpired, markExpired]);

  const formatTimerMMSS = (totalSeconds: number) =>
    `${String(Math.floor(totalSeconds / 60)).padStart(2, "0")}:${String(totalSeconds % 60).padStart(2, "0")}`;
  const timerStr = formatTimerMMSS(timerSeconds);
  const isTimerLow = timerSeconds < 60;

  const handleConfirmPaid = useCallback(() => {
    void Promise.resolve(onConfirmPaidProp?.());
  }, [onConfirmPaidProp]);

  const handleCancelClick = useCallback(() => setIsCancelPopupOpen(true), []);
  const handleCancelPopupClose = useCallback(() => setIsCancelPopupOpen(false), []);
  const handleCancelConfirm = useCallback(() => {
    setIsCancelPopupOpen(false);
    if (onCancelConfirm) {
      void Promise.resolve(onCancelConfirm());
    }
  }, [onCancelConfirm]);

  useEffect(() => {
    if (autoDeepLinkAttemptedRef.current) return;
    if (!resolvedDeepLink?.senderBank || !resolvedDeepLink.amount || !resolvedDeepLink.phone) return;

    const senderVariant = getSenderVariant(resolvedDeepLink.senderBank);
    const isSberSender = senderVariant === "sber";
    const isTransborderRaw = isTransborderMethod(resolvedDeepLink.method, resolvedDeepLink.methodCode);
    const methodCodeLower = (resolvedDeepLink.methodCode || resolvedDeepLink.method || "").toLowerCase();
    const isTransborderForDeeplink = isTransborderRaw && methodCodeLower !== "m2sber";

    if (!isSberSender || !isTransborderRaw) return;

    const variant = resolvePreferredVariant(
      resolvedDeepLink.senderBank,
      resolvedDeepLink.method,
      resolvedDeepLink.methodCode,
    );
    if (!variant) return;

    const bankCode = resolveBankCodeForVariant(variant, isTransborderForDeeplink);
    if (!bankCode) return;

    const clientPlatform = detectClientPlatform();
    if (clientPlatform === "desktop") return;

    const bankMemberId = resolveBankMemberId(
      variant,
      resolvedDeepLink.orderBankCode,
      resolvedDeepLink.senderBankMemberId,
    );

    autoDeepLinkAttemptedRef.current = true;

    const platformForBuilder = clientPlatform as "ios" | "android";

    let deeplinks: string[] = [];
    try {
      deeplinks = generateDeepLinks({
        phone: resolvedDeepLink.phone,
        amount: resolvedDeepLink.amount,
        bank: bankCode,
        bankMemberId,
        isTransborder: isTransborderForDeeplink,
        platform: platformForBuilder,
      });
    } catch {
      return;
    }

    if (!deeplinks.length) return;

    attemptDeepLinks(deeplinks, platformForBuilder, () => {
      // Автоматическая попытка — без веб‑фоллбэка и аналитики
    });
  }, [resolvedDeepLink]);

  if (isExpired) {
    return (
      <PaymentContainer variant="light">
        <PaymentHeader
          title={t("paymentView.cardTransfer.title", "Оплата")}
          subtitle={t("paymentView.cardTransfer.subtitle", "Банковский перевод по карте")}
          variant="light"
        />
        <ExpiredState />
      </PaymentContainer>
    );
  }

  return (
    <>
      {isExpired ? (
        <PaymentContainer variant="light">
          <PaymentHeader
            title={t("paymentView.cardTransfer.title", "Оплата")}
            subtitle={t("paymentView.cardTransfer.subtitle", "Банковский перевод по карте")}
            variant="light"
          />
          <ExpiredState />
        </PaymentContainer>
      ) : (
    <PaymentContainer variant="light">
      <PaymentHeader
        title={t("paymentView.cardTransfer.title", "Оплата")}
        subtitle={t("paymentView.cardTransfer.subtitle", "Банковский перевод по карте")}
        variant="light"
      />

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35 }}
        className="flex-1 min-h-0 overflow-hidden flex flex-col"
      >
        <div className="flex-1 flex flex-col min-h-0">
          <CardTransferDetails
            cardNumber={cardNumber}
            bankName={bankName}
            recipientName={recipientName}
            amount={amount}
            currency={currency}
          />

          {resolvedDeepLink &&
            resolvedDeepLink.senderBank &&
            resolvedDeepLink.amount &&
            resolvedDeepLink.phone &&
            !isDesktopClient && (
              <div className="px-4 pt-1">
                <MainDeepLinkButton
                  senderBank={resolvedDeepLink.senderBank}
                  amount={resolvedDeepLink.amount}
                  phone={resolvedDeepLink.phone}
                  method={resolvedDeepLink.method}
                  methodCode={resolvedDeepLink.methodCode}
                  orderBankCode={resolvedDeepLink.orderBankCode}
                  senderBankMemberId={resolvedDeepLink.senderBankMemberId}
                  label={t("paymentView.actions.quickPay", "Быстрая оплата")}
                  className="deep-link-button--compact deep-link-button--centered"
                />
              </div>
            )}

          <CardTransferInstructions
            senderBank={resolvedDeepLink?.senderBank}
            methodCode={resolvedDeepLink?.methodCode}
          />

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.4 }}
            className="px-4 py-2"
          >
            <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-800/50 divide-y divide-blue-100 dark:divide-blue-800/50 overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="text-xs text-gray-500 dark:text-gray-400">{paymentIdLabel}</span>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-semibold truncate max-w-[200px] text-gray-900 dark:text-gray-100">
                    {paymentIdValue}
                  </span>
                  <button
                    type="button"
                    onClick={copyPaymentId}
                    className="flex-shrink-0 p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                  >
                    {copiedId ? (
                      <CheckIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    ) : (
                      <ClipboardDocumentIcon className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {t("paymentView.timerLabel", "Время до оплаты")}
                </span>
                <span
                  className={`text-xs font-semibold tabular-nums ${
                    isTimerLow ? "text-red-600 dark:text-red-400" : "text-gray-900 dark:text-gray-100"
                  }`}
                >
                  {timerStr}
                </span>
              </div>
            </div>
          </motion.div>
        </div>

        <div className="mt-auto pb-6 pt-2 flex-shrink-0">
          <CardTransferActions
            onConfirmPaid={handleConfirmPaid}
            onCancel={handleCancelClick}
          />
        </div>
      </motion.div>

      <CancelPopup
        isOpen={isCancelPopupOpen}
        onClose={handleCancelPopupClose}
        onCancelConfirm={handleCancelConfirm}
      />
    </PaymentContainer>
      )}
    </>
  );
};

export default CardTransfer;

