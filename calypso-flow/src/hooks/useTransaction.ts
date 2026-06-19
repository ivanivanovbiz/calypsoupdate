import { useEffect, useRef, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { fetchTransaction, updateTransactionStatus, setIsPolling, setOrderData } from '../store/slices/transactionSlice';
import { analyticsService } from '../services/analytics';
import { subscribeToPayment, isWebSocketAvailable } from '../echo';
import { adaptOrderData } from '../services/api';

// Интервал fallback polling когда WebSocket недоступен (мс)
const FALLBACK_POLLING_INTERVAL = 3000;

export const useTransaction = () => {
  const dispatch = useAppDispatch();
  const { orderId } = useParams<{ orderId: string }>();
  const { orderData, status, error, isPolling } = useAppSelector((state) => state.transaction);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const fallbackIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollFailuresRef = useRef(0);
  const stopPollingRef = useRef<(() => void) | null>(null);

  const loading = status === 'loading';

  // refetchTransaction: isBackground=true для polling
  const refetchTransaction = useCallback(async (isBackground = false) => {
    if (!orderId) return;

    if (isBackground) dispatch(setIsPolling(true));

    try {
      // unwrap() чтобы ошибка попадала в catch и мы могли остановить polling при повторяющихся 404
      await dispatch(fetchTransaction(orderId)).unwrap();
      pollFailuresRef.current = 0;
    } catch (e: any) {
      if (isBackground) {
        pollFailuresRef.current += 1;

        const message = e?.message ? String(e.message) : String(e);
        const isFatalApiError = message.includes('Status: 404') || message.includes('Status: 401');

        // Останавливаем polling, чтобы не долбить API бесконечными запросами при неверном endpoint/orderId.
        if (isFatalApiError || pollFailuresRef.current >= 5) {
          stopPollingRef.current?.();
        }
      }
    } finally {
      if (isBackground) dispatch(setIsPolling(false));
    }
  }, [dispatch, orderId]);

  // Обработчик обновлений из WebSocket
  const handleWebSocketUpdate = useCallback((data: any) => {
    // Адаптируем данные из WebSocket формата в OrderData
    const adaptedData = adaptOrderData(data);
    dispatch(setOrderData(adaptedData));
  }, [dispatch]);

  // Первый fetch — loading = true
  useEffect(() => {
    if (orderId) {
      refetchTransaction(false);
    }
    // eslint-disable-next-line
  }, [orderId]);

  // WebSocket подписка или fallback polling
  useEffect(() => {
    if (!orderData || !orderId) return;

    const activeStates = ['created', 'pending', 'checking', 'in_check', 'processing'];
    if (!activeStates.includes(orderData.state)) {
      // Платёж в финальном состоянии - отписываемся
      if (fallbackIntervalRef.current) {
        clearInterval(fallbackIntervalRef.current);
        fallbackIntervalRef.current = null;
      }
      pollFailuresRef.current = 0;
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
      return;
    }

    // Функция запуска polling. Оставляем его активным даже при WebSocket,
    // чтобы статус не "зависал" на pending, если событие сокета не пришло.
    const stopPolling = () => {
      if (fallbackIntervalRef.current) {
        clearInterval(fallbackIntervalRef.current);
        fallbackIntervalRef.current = null;
      }
      pollFailuresRef.current = 0;
    };

    // Доступ к stopPolling из refetchTransaction (внутри interval).
    stopPollingRef.current = stopPolling;

    const startPolling = () => {
      if (fallbackIntervalRef.current) return;
      void refetchTransaction(true);
      fallbackIntervalRef.current = setInterval(() => {
        void refetchTransaction(true);
      }, FALLBACK_POLLING_INTERVAL);
    };

    // Пробуем подключиться через WebSocket
    if (isWebSocketAvailable()) {
      // Отписываемся от предыдущего канала если есть
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
      }

      // Подписываемся на канал платежа. Polling остаётся включённым как safety-net.
      const unsubscribe = subscribeToPayment(orderId, handleWebSocketUpdate);
      unsubscribeRef.current = unsubscribe;

      // Даже при WS периодически синхронизируем состояние с API.
      startPolling();

      // Cleanup при размонтировании
      return () => {
        stopPolling();
        stopPollingRef.current = null;
        if (unsubscribeRef.current) {
          unsubscribeRef.current();
          unsubscribeRef.current = null;
        }
      };
    }

    // Fallback: polling если WebSocket недоступен
    startPolling();
    return () => {
      stopPolling();
      stopPollingRef.current = null;
    };
  }, [orderData?.state, orderId, handleWebSocketUpdate, refetchTransaction]);

  // Cleanup WebSocket и fallback polling при размонтировании компонента
  useEffect(() => {
    return () => {
      if (fallbackIntervalRef.current) {
        clearInterval(fallbackIntervalRef.current);
        fallbackIntervalRef.current = null;
      }
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
      stopPollingRef.current = null;
    };
  }, []);

  const handleConfirm = async () => {
    if (!orderId || !orderData) return;
    try {
      analyticsService.trackEvent({
        category: 'Button',
        action: 'Confirm Clicked',
        label: orderData.external_id,
      });
      analyticsService.trackCustomEvent('confirmClicked', {
        external_id: orderData.external_id,
        order_id: orderData.order_id,
        amount: orderData.amount,
        currency: orderData.currency,
        number: orderData.number,
        name: orderData.name,
        bankName: orderData.bankName,
        bankCode: orderData.bankCode,
        senderBank: orderData.senderBank,
        senderBankName: orderData.senderBankName,
        senderBankMemberId: orderData.senderBankMemberId,
        method: orderData.method,
        methodCode: orderData.methodCode,
        created_at: orderData.created_at,
        status: orderData.status,
        state: orderData.state,
        check_required: orderData.check_required,
      });
      await dispatch(updateTransactionStatus({ orderId, status: 'checking' })).unwrap();
      // Редукер уже обновил state в store → OrderPageWrapper покажет экран статуса (LoaderDots)
      await refetchTransaction(false);
    } catch {
      // Ошибки подтверждения транзакции обрабатываются без логов в консоль
    }
  };

  const handleCancel = async () => {
    if (!orderId || !orderData) return;
    try {
      analyticsService.trackEvent({
        category: 'Button',
        action: 'Cancel Confirmed',
        label: orderData.external_id,
      });
      analyticsService.trackCustomEvent('cancelClicked', {
        external_id: orderData.external_id,
        order_id: orderData.order_id,
        amount: orderData.amount,
        currency: orderData.currency,
        number: orderData.number,
        name: orderData.name,
        bankName: orderData.bankName,
        bankCode: orderData.bankCode,
        senderBank: orderData.senderBank,
        senderBankName: orderData.senderBankName,
        senderBankMemberId: orderData.senderBankMemberId,
        method: orderData.method,
        methodCode: orderData.methodCode,
        created_at: orderData.created_at,
        status: orderData.status,
        state: orderData.state,
        check_required: orderData.check_required,
      });
      await dispatch(updateTransactionStatus({ orderId, status: 'canceled' })).unwrap();
      await refetchTransaction(false);
      // Редирект не делаем — показываем экран «Сделка отменена» (FinalTransactionStatus); кнопка «Назад» ведёт на fail_uri.
    } catch {
      // Ошибки отмены транзакции обрабатываются без логов в консоль
    }
  };

  const handleExpire = async () => {
    if (!orderId || !orderData) return;
    try {
      await dispatch(updateTransactionStatus({ orderId, status: 'expired' })).unwrap();
      await refetchTransaction(false);
      // После refetch OrderPageWrapper покажет экран «Время истекло» (FinalTransactionStatus, status expired).
    } catch {
      // Ошибки обновления статуса обрабатываются без логов в консоль
    }
  };

  return {
    orderData,
    loading,
    error,
    isPolling,
    refetchTransaction,
    handleConfirm,
    handleCancel,
    handleExpire,
  };
};
