import { useEffect } from 'react';
import { analyticsService } from '../services/analytics';
import { OrderData } from '../types';

export const useAnalytics = (orderData: OrderData | null) => {
  // Инициализация провайдеров аналитики (GA, Яндекс, GTM)
  useEffect(() => {
    analyticsService.initialize();
  }, []);

  // Трекинг загрузки страницы и показов
  useEffect(() => {
    if (!orderData) return;

    const pagePath = window.location.pathname + window.location.search;
    const clientContext = {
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
    };

    analyticsService.trackEvent({
      category: 'Page Load',
      action: 'Start Loading',
      label: orderData.external_id || '',
    });

    analyticsService.trackCustomEvent('pageLoadStart', {
      ...clientContext,
      page_path: pagePath,
    });

    analyticsService.trackPageView(pagePath);

    return () => {
      analyticsService.trackEvent({
        category: 'Page Load',
        action: 'Finish Loading',
        label: orderData.external_id,
      });

      analyticsService.trackCustomEvent('pageLoadFinish', {
        ...clientContext,
        page_path: pagePath,
      });
    };
  }, [orderData]);

  // Трекинг времени на странице и признака «возвращающийся пользователь»
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const sessionStart = Date.now();

    const storageKey = 'payment_page_returning_visitor';
    const wasHereBefore = window.localStorage.getItem(storageKey) === '1';
    if (!wasHereBefore) {
      window.localStorage.setItem(storageKey, '1');
    }

    analyticsService.trackCustomEvent('sessionStart', {
      isReturningVisitor: wasHereBefore,
      page_path: window.location.pathname + window.location.search,
    });

    let sent = false;

    const sendDuration = (reason: string) => {
      if (sent) return;
      sent = true;
      const durationSeconds = Math.round((Date.now() - sessionStart) / 1000);

      analyticsService.trackEvent({
        category: 'Session',
        action: 'Time On Page',
        label: reason,
        value: durationSeconds,
      });

      analyticsService.trackCustomEvent('timeOnPage', {
        duration_seconds: durationSeconds,
        isReturningVisitor: wasHereBefore,
        reason,
        page_path: window.location.pathname + window.location.search,
      });
    };

    const handleBeforeUnload = () => sendDuration('beforeunload');
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        sendDuration('visibility_hidden');
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      sendDuration('unmount');
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);
};