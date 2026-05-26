import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  generateDeepLinks,
  generateDesktopLink,
  detectClientPlatform,
  attemptDeepLinks,
  resolvePreferredVariant,
  resolveBankCodeForVariant,
  resolveBankMemberId,
  isTransborderMethod,
  DISPLAY_NAME_BY_VARIANT,
  LOGO_BY_VARIANT,
} from '../../lib/deeplinks';
import './DeepLinkButton.css';
import { analyticsService } from '../../services/analytics';
import {
  SBER_MK_TJ_SERVICE_INIT_INTENT,
  SBER_WEB_FALLBACK,
} from '../../lib/deeplinks/banks/sberbank';

interface DeepLinkButtonProps {
  senderBank?: string;
  amount?: string;
  phone?: string;
  method?: string;
  methodCode?: string;
  orderBankCode?: string;
  senderBankMemberId?: string;
  explicitLink?: string;
  className?: string;
  label?: string;
}

// Re-export для обратной совместимости
export {
  isSenderBankSupported,
  isTransborderMethod,
  detectClientPlatform,
  attemptDeepLinks,
} from '../../lib/deeplinks';

export { getSenderVariant, isDeeplinkMethod } from '../../lib/deeplinks';

const DeepLinkButton: React.FC<DeepLinkButtonProps> = ({
  senderBank,
  amount,
  phone,
  method,
  methodCode,
  orderBankCode,
  senderBankMemberId,
  explicitLink,
  className,
  label: labelProp,
}) => {
  const { t } = useTranslation();

  const explicitUrlRaw = (explicitLink || '').trim();
  const explicitUrl = explicitUrlRaw ? encodeURI(explicitUrlRaw) : '';
  const hasExplicitUrl = Boolean(explicitUrl);
  const isExplicitHttp = /^https?:/i.test(explicitUrl);

  const methodCodeLower = (methodCode || method || '').toLowerCase();
  const isMkTj = methodCodeLower === 'mk_tj';

  let variant = resolvePreferredVariant(senderBank, method, methodCode);
  if (!variant && isMkTj) {
    variant = 'sber';
  }
  if (!variant && hasExplicitUrl) {
    variant = 'tinkoff';
  }

  const isTransborderRaw = isTransborderMethod(method, methodCode);
  const isTransborderForDeeplink = isTransborderRaw && methodCodeLower !== 'm2sber';
  const bankCode = variant ? resolveBankCodeForVariant(variant, isTransborderForDeeplink) : undefined;

  const bankMemberId = variant
    ? resolveBankMemberId(variant, orderBankCode, senderBankMemberId)
    : undefined;
  const clientPlatform = useMemo(detectClientPlatform, []);
  const attemptInProgressRef = React.useRef(false);

  const { deeplinks, primaryLink, desktopLink } = useMemo(() => {
    if (hasExplicitUrl) {
      return {
        deeplinks: [explicitUrl],
        primaryLink: explicitUrl,
        desktopLink: isExplicitHttp ? explicitUrl : null,
      };
    }
    if (!bankCode) {
      return { deeplinks: [], primaryLink: null, desktopLink: null };
    }
    if (isMkTj) {
      const desktopLink = SBER_WEB_FALLBACK;
      if (clientPlatform === 'android') {
        const deeplinks = [SBER_MK_TJ_SERVICE_INIT_INTENT];
        return {
          deeplinks,
          primaryLink: deeplinks[0],
          desktopLink,
        };
      }
      return {
        deeplinks: [],
        primaryLink: desktopLink,
        desktopLink,
      };
    }
    try {
      const platformForBuilder =
        clientPlatform === 'desktop' ? undefined : (clientPlatform as 'ios' | 'android');
      const deeplinks = generateDeepLinks({
        phone: phone ?? '',
        amount: amount ?? '',
        bank: bankCode,
        bankMemberId,
        isTransborder: isTransborderForDeeplink,
        platform: platformForBuilder,
      });

      const desktopLink = generateDesktopLink({
        phone: phone ?? '',
        bank: bankCode,
        isTransborder: isTransborderForDeeplink,
        bankMemberId,
        amount,
      });

      return {
        deeplinks,
        primaryLink: deeplinks[0] || desktopLink,
        desktopLink,
      };
    } catch {
      return { deeplinks: [], primaryLink: null, desktopLink: null };
    }
  }, [
    amount,
    bankCode,
    bankMemberId,
    clientPlatform,
    explicitUrl,
    hasExplicitUrl,
    isMkTj,
    isTransborderForDeeplink,
    phone,
  ]);

  const shouldRender =
    Boolean(variant) &&
    Boolean(primaryLink) &&
    (hasExplicitUrl || (bankCode && amount && (phone || isMkTj)));

  if (!shouldRender || !variant || !primaryLink) {
    return null;
  }

  const openDesktopFallback = () => {
    if (desktopLink && desktopLink.startsWith('http')) {
      window.open(desktopLink, '_blank', 'noopener,noreferrer');
    }
  };

  // Попытка открыть диплинки
  // withWebFallback: true — при ручном клике, false — при автоклике
  const tryOpenDeepLink = React.useCallback((withWebFallback: boolean) => {
    if (attemptInProgressRef.current) {
      return;
    }

    if (withWebFallback) {
      analyticsService.trackEvent({
        category: 'DeepLink',
        action: 'Click',
        label: variant,
      });

      analyticsService.trackCustomEvent('deeplink_click', {
        variant,
        platform: clientPlatform,
        amount,
        phone,
        isTransborder: isTransborderForDeeplink,
        bankCode,
      });
    }

    if (hasExplicitUrl && isExplicitHttp) {
      if (withWebFallback) {
        window.location.href = explicitUrl;
      }
      return;
    }

    if (clientPlatform === 'desktop') {
      if (withWebFallback) {
        if (primaryLink.startsWith('http')) {
          window.open(primaryLink, '_blank', 'noopener,noreferrer');
          return;
        }
        openDesktopFallback();
      }
      return;
    }

    if (!deeplinks.length) {
      if (withWebFallback) {
        openDesktopFallback();
      }
      return;
    }

    attemptInProgressRef.current = true;

    attemptDeepLinks(deeplinks, clientPlatform as 'ios' | 'android', (opened, url) => {
      attemptInProgressRef.current = false;

      // Если диплинк не открылся и это ручной клик - открываем веб-версию
      if (!opened && withWebFallback) {
        openDesktopFallback();
      }

      analyticsService.trackEvent({
        category: 'DeepLink',
        action: opened ? 'Opened' : 'Open Failed',
        label: variant,
      });

      analyticsService.trackCustomEvent(opened ? 'deeplink_opened' : 'deeplink_failed', {
        variant,
        platform: clientPlatform,
        amount,
        phone,
        isTransborder: isTransborderForDeeplink,
        bankCode,
        opened,
        deeplink_url: url,
      });
    });
  }, [
    amount,
    bankCode,
    clientPlatform,
    deeplinks,
    isTransborderForDeeplink,
    phone,
    variant,
  ]);

  // Обработчик ручного клика — С веб-fallback
  const handleClick = React.useCallback(() => {
    tryOpenDeepLink(true);
  }, [tryOpenDeepLink]);

  const buttonClasses = ['deep-link-button', `deep-link-button--${variant}`];
  if (className) {
    buttonClasses.push(className);
  }

  const buttonText = labelProp ?? t('mainBlock.details.deepLink.pay', 'Оплатить');
  const displayName = DISPLAY_NAME_BY_VARIANT[variant];
  const ariaLabel = `${buttonText} ${displayName}`;
  const logo = LOGO_BY_VARIANT[variant];

  return (
    <>
      <button
        type="button"
        className={buttonClasses.join(' ')}
        onClick={handleClick}
        aria-label={ariaLabel}
      >
        <span className="deep-link-button__text">{buttonText}</span>
        <span className="deep-link-button__sr-only">{displayName}</span>
        {logo && (
          <img
            src={logo}
            className="deep-link-button__logo"
            alt=""
            aria-hidden="true"
          />
        )}
      </button>

      {/* Веб-фоллбэк - показываем всегда, если есть десктопная ссылка */}
      {desktopLink && clientPlatform !== 'desktop' && (
        <button
          type="button"
          className="deep-link-button deep-link-button--secondary"
          onClick={openDesktopFallback}
          style={{ marginTop: '8px' }}
        >
          <span className="deep-link-button__text">
            {t('mainBlock.details.deepLink.openInBrowser', 'Открыть в браузере')}
          </span>
        </button>
      )}
    </>
  );
};

export default DeepLinkButton;
