// Утилиты для получения payer данных

/**
 * Генерирует fingerprint на основе характеристик браузера
 */
export const getFingerprint = (): string => {
  const data = [
    navigator.userAgent,
    navigator.language,
    screen.width,
    screen.height,
    screen.colorDepth,
    new Date().getTimezoneOffset(),
    navigator.hardwareConcurrency || '',
    navigator.platform || '',
  ].join('|');
  
  // Простой хеш строки
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  
  return Math.abs(hash).toString(16);
};

/**
 * Получает IP адрес пользователя через внешний сервис
 */
export const getUserIp = async (): Promise<string> => {
  try {
    const response = await fetch('https://api.ipify.org?format=json');
    const data = await response.json();
    return data.ip;
  } catch {
    return '';
  }
};

/**
 * Получает все payer данные для создания инвойса
 */
export const getPayerData = async (): Promise<{ fingerprint: string; userIp: string }> => {
  const [fingerprint, userIp] = await Promise.all([
    Promise.resolve(getFingerprint()),
    getUserIp(),
  ]);
  
  return { fingerprint, userIp };
};

