import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate, useParams } from "react-router-dom";
import PaymentContainer from "./PaymentContainer";
import { ShieldCheckIcon, ArrowPathIcon } from "@heroicons/react/24/outline";
import { apiService } from "../../services/api";
import { useTranslation } from "react-i18next";

const CODE_LENGTH = 6;

type OtpBackend = {
  time_send?: string | null;
  expired_sec?: number | string | null;
  resend_sec?: number | string | null;
};

function toNumberOrNull(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function computeExpireAtMs(otp?: OtpBackend | null): number | null {
  if (!otp?.time_send) return null;
  const sendMs = Date.parse(otp.time_send);
  const expiredSec = toNumberOrNull(otp.expired_sec);
  if (!Number.isFinite(sendMs) || sendMs <= 0) return null;
  if (expiredSec === null || expiredSec < 0) return null;
  return sendMs + expiredSec * 1000;
}

const EnterCode = ({
  orderId: orderIdProp,
  otp,
  onCancelClick,
}: {
  orderId?: string;
  otp?: OtpBackend | null;
  onCancelClick?: () => void;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { orderId: orderIdFromParams } = useParams<{ orderId?: string }>();
  const orderId = orderIdProp ?? orderIdFromParams;
  const [code, setCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const [expireAtMs, setExpireAtMs] = useState<number | null>(() => computeExpireAtMs(otp));
  const [resendSec, setResendSec] = useState<number | null>(() => toNumberOrNull(otp?.resend_sec));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setExpireAtMs(computeExpireAtMs(otp));
    setResendSec(toNumberOrNull(otp?.resend_sec));
  }, [otp?.time_send, otp?.expired_sec, otp?.resend_sec]);

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const remainingSeconds = useMemo(() => {
    if (!expireAtMs) return null;
    const diffMs = expireAtMs - nowMs;
    return Math.max(0, Math.ceil(diffMs / 1000));
  }, [expireAtMs, nowMs]);

  const isExpired = remainingSeconds !== null ? remainingSeconds <= 0 : false;
  const canResend = isExpired && resendSec !== null;

  /** Серверные поля OTP — источник истины: пересчитываем expireAt/resendSec от time_send + expired_sec. */
  const applyOtpDataFromBackend = useCallback((res: any) => {
    const data = res?.data ?? res?.result?.data ?? res?.response?.data ?? res?.response?.result?.data;
    const time_send = data?.time_send ?? data?.otp?.time_send ?? null;
    const expired_sec = data?.expired_sec ?? data?.otp?.expired_sec ?? null;
    const resend_sec = data?.resend_sec ?? data?.otp?.resend_sec ?? null;

    const nextExpire = computeExpireAtMs({ time_send, expired_sec, resend_sec });
    if (nextExpire !== null) {
      setExpireAtMs(nextExpire);
    }
    setResendSec(toNumberOrNull(resend_sec));
  }, []);

  const handleSubmit = useCallback(async () => {
    if (code.length !== CODE_LENGTH || isSubmitting) return;
    if (!orderId) {
      setError(t("mainBlock.enterCode.noOrderId", "Не указан заказ. Перейдите на страницу заказа."));
      return;
    }
    if (isExpired) return;
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await apiService.submitOtp(orderId, code);
      const result = (res as any).result;
      if (res.success) {
        // Возвращаемся на страницу заказа — там будет отображаться актуальный статус (pending/in_check/etc.)
        navigate(`/${orderId}`);
        return;
      }
      const userMessage = result?.message ?? res.message ?? t("mainBlock.enterCode.invalidCode", "Неверный код. Попробуйте ещё раз.");
      setError(userMessage);
      setCode("");
      inputRef.current?.focus();
      applyOtpDataFromBackend(res as any);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : t("mainBlock.enterCode.submitError", "Ошибка отправки кода.")
      );
      setCode("");
      inputRef.current?.focus();
      applyOtpDataFromBackend(e as any);
    } finally {
      setIsSubmitting(false);
    }
  }, [code, isSubmitting, navigate, orderId, applyOtpDataFromBackend, isExpired, t]);

  const handleResend = useCallback(async () => {
    if (!canResend || !orderId || isResending) return;
    setIsResending(true);
    setError(null);
    setCode("");
    inputRef.current?.focus();
    try {
      const res = await apiService.resendOtp(orderId);
      const result = (res as any).result;
      if (result && result.success === false && result.message) {
        setError(result.message);
      }
      applyOtpDataFromBackend(res as any);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : t("mainBlock.enterCode.resendError", "Не удалось отправить код повторно.")
      );
      applyOtpDataFromBackend(e as any);
    } finally {
      setIsResending(false);
    }
  }, [canResend, orderId, isResending, applyOtpDataFromBackend, t]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(value);
    if (error) setError(null);
  };

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const renderUnderlines = () => {
    const items = [];
    for (let i = 0; i < CODE_LENGTH; i++) {
      const isActive = i === code.length && !isSubmitting;
      const isFilled = i < code.length;
      const isEmpty = !isFilled && !isActive;
      items.push(
        <motion.div
          key={i}
          transition={{ duration: 0.15 }}
          className="flex flex-col items-center min-w-[24px] flex-1 max-w-[36px]"
        >
          <span className="text-lg font-semibold text-gray-900 dark:text-gray-100 h-7 flex items-center justify-center tabular-nums">
            {isFilled ? code[i] : ""}
          </span>
          <div
            className={`w-full rounded-sm ${
              isEmpty
                ? "h-0.5 border-b-2 border-gray-300 dark:border-gray-500 bg-transparent"
                : "h-0.5 " +
                  (error ? "bg-red-500" : isActive ? "bg-blue-500" : "bg-blue-500/60")
            }`}
            style={isEmpty ? { borderBottomStyle: "dashed" } : undefined}
          />
        </motion.div>
      );
    }
    return items;
  };

  return (
    <PaymentContainer variant="light">
      <div className="flex-1 flex flex-col px-5 pt-8 pb-6">
        {/* Icon */}
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, type: "spring" }}
          className="flex justify-center mb-6"
        >
          <div className="w-16 h-16 rounded-2xl bg-blue-100 dark:bg-blue-950/50 border-2 border-blue-200 dark:border-blue-800 flex items-center justify-center">
            <ShieldCheckIcon className="w-7 h-7 text-blue-600 dark:text-blue-400" />
          </div>
        </motion.div>

        {/* Title */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="text-center mb-8"
        >
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-1">
            {t("mainBlock.enterCode.title", "Введите код")}
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {t("mainBlock.enterCode.subtitle", "Код отправлен на номер телефона.")}
          </p>
          {remainingSeconds !== null && (
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
              {isExpired ? (
                <>
                  {t("mainBlock.enterCode.expired", "Время действия кода истекло.")}{" "}
                  <span className="font-medium text-gray-900 dark:text-gray-100 tabular-nums">
                    {formatTimer(0)}
                  </span>
                </>
              ) : (
                <>
                  {t("mainBlock.enterCode.expiresIn", "Осталось")}{" "}
                  <span className="font-medium text-gray-900 dark:text-gray-100 tabular-nums">
                    {formatTimer(remainingSeconds)}
                  </span>
                </>
              )}
            </p>
          )}
        </motion.div>

        {/* Hidden input for keyboard */}
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={handleInputChange}
          disabled={isSubmitting || isExpired}
          className="absolute opacity-0 w-0 h-0"
          autoFocus
        />

        {/* Code underlines */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="flex justify-center gap-1 sm:gap-2 mb-4"
          onClick={() => inputRef.current?.focus()}
        >
          {renderUnderlines()}
        </motion.div>

        <AnimatePresence>
          {error && (
            <motion.p
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="text-center text-sm text-red-600 dark:text-red-400 mb-4"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        {/* Resend — активен только после истечения time_send + expired_sec и при наличии resend_sec */}
        {resendSec !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="flex justify-center mb-8"
          >
            {canResend ? (
              <button
                type="button"
                onClick={handleResend}
                disabled={!orderId || isResending}
                className="flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isResending ? (
                  <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowPathIcon className="w-3.5 h-3.5" />
                )}
                {isResending
                  ? t("mainBlock.enterCode.resending", "Отправка...")
                  : t("mainBlock.enterCode.resend", "Отправить код повторно")}
              </button>
            ) : (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {t("mainBlock.enterCode.resendAfterExpire", "Повторная отправка будет доступна после истечения времени действия кода.")}
              </p>
            )}
          </motion.div>
        )}

        {/* Submit button */}
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          whileTap={{ scale: 0.97 }}
          onClick={handleSubmit}
          disabled={code.length !== CODE_LENGTH || isSubmitting || isExpired}
          className="w-full py-3.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <>
              <ArrowPathIcon className="w-4 h-4 animate-spin" />
              {t("mainBlock.enterCode.checking", "Проверка...")}
            </>
          ) : (
            t("mainBlock.enterCode.confirm", "Подтвердить")
          )}
        </motion.button>

        {/* Cancel */}
        <motion.button
          type="button"
          onClick={() => {
            onCancelClick?.();
          }}
          disabled={isSubmitting}
          className="mt-4 text-sm font-medium text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {t("mainBlock.enterCode.cancel", "Отменить")}
        </motion.button>

        {/* Hint */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7 }}
          className="text-center text-[11px] text-gray-500 dark:text-gray-400 mt-4"
        >
          {t(
            "mainBlock.enterCode.hint",
            "Если код не пришёл, проверьте сообщения на вашем номере телефона."
          )}
        </motion.p>
      </div>
    </PaymentContainer>
  );
};

export default EnterCode;
