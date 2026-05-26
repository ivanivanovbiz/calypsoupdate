/**
 * Логика циклического перебора диплинков
 * 
 * ВАЖНО: Используем window.location.href вместо iframe
 * Причина: iframe работает только в Telegram, в Chrome/Safari не открывает приложения
 */

/**
 * Пробует открыть диплинки по очереди, пока один не откроется
 */
export const attemptDeepLinks = (
  links: string[],
  platform: 'ios' | 'android',
  onComplete: (opened: boolean, url?: string) => void
) => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    onComplete(false);
    return;
  }

  let index = 0;
  let finished = false;

  const finish = (opened: boolean, url?: string) => {
    if (finished) return;
    finished = true;
    onComplete(opened, url);
  };

  const tryNext = () => {
    if (finished) return;
    if (index >= links.length) {
      // Дошли до конца списка — ничего не открылось
      finish(false);
      return;
    }

    const url = links[index++];
    const isLast = index >= links.length;
    let timerId: number | undefined;
    let resolved = false;

    const cleanup = () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('pagehide', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };

    const handleBlur = () => {
      if (resolved) return;
      resolved = true;
      cleanup();
      finish(true, url);
    };

    const handlePageHide = () => {
      if (resolved) return;
      resolved = true;
      cleanup();
      finish(true, url);
    };

    window.addEventListener('blur', handleBlur);
    window.addEventListener('pagehide', handlePageHide);
    const handleVisibilityChange = () => {
      if (resolved) return;
      if (document.visibilityState === 'hidden') {
        resolved = true;
        cleanup();
        finish(true, url);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Используем window.location.href для открытия диплинка
    // Работает в Chrome, Safari и Telegram
    try {
      window.location.assign(url);
    } catch (e) {
      // Если ошибка - пробуем следующий
      cleanup();
      tryNext();
      return;
    }

    // iOS: более короткий таймаут
    // Android: более длинный таймаут
    const timeout = platform === 'ios' ? 1200 : 2000;
    
    timerId = window.setTimeout(() => {
      if (resolved || finished) return;
      cleanup();
      
      // Если это последняя ссылка - завершаем
      if (isLast) {
        finish(false);
      } else {
        // Пробуем следующую схему
        tryNext();
      }
    }, timeout);
  };

  tryNext();
};
