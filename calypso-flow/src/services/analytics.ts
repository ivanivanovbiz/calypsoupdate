import { AnalyticsEvent } from '../types';

declare global {
  interface Window {
    dataLayer?: Array<Record<string, any>>;
  }
}

class AnalyticsService {
  private isGtmEnabled = false;

  initialize() {
    const gtmId = import.meta.env.VITE_GTM_ID;

    if (gtmId && gtmId !== 'GTM-XXXXXXX' && typeof window !== 'undefined') {
      // Инициализация dataLayer
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({
        'gtm.start': new Date().getTime(),
        event: 'gtm.js',
      });

      // Подключение скрипта GTM
      const scriptId = 'gtm-script';
      if (!document.getElementById(scriptId)) {
        const script = document.createElement('script');
        script.id = scriptId;
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtm.js?id=${gtmId}`;
        document.head.appendChild(script);
      }

      this.isGtmEnabled = true;
    }
  }

  private pushToDataLayer(payload: Record<string, any>) {
    if (!this.isGtmEnabled || typeof window === 'undefined') return;
    if (!window.dataLayer) {
      window.dataLayer = [];
    }
    window.dataLayer.push(payload);
  }

  trackEvent(event: AnalyticsEvent) {
    this.pushToDataLayer({
      event: 'ui_event',
      event_category: event.category,
      event_action: event.action,
      event_label: event.label,
      value: event.value,
    });
  }

  trackPageView(page: string) {
    this.pushToDataLayer({
      event: 'page_view',
      page_path: page,
    });
  }

  trackCustomEvent(action: string, params?: Record<string, any>) {
    this.pushToDataLayer({
      event: action,
      ...params,
    });
  }
}

export const analyticsService = new AnalyticsService();