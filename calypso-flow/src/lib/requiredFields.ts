/**
 * Конфигурация обязательных полей для методов оплаты
 */

/**
 * Маппинг методов на обязательные поля
 */
export const METHOD_REQUIRED_FIELDS: Record<string, string[]> = {
  ecom: ['card_number', 'expiry_date', 'cvv'],
  q_ecom: ['card_number', 'expiry_date', 'cvv'],
  upi: ['utr'],
};

/**
 * Получить обязательные поля для метода
 */
export const getRequiredFields = (method?: string): string[] => {
  if (!method) return [];
  return METHOD_REQUIRED_FIELDS[method.toLowerCase()] || [];
};

/**
 * Проверить, требует ли метод форму ввода карты
 */
export const requiresCardForm = (method?: string): boolean => {
  const fields = getRequiredFields(method);
  return fields.includes('card_number');
};

/**
 * Проверить, требует ли метод ввод UTR
 */
export const requiresUtr = (method?: string): boolean => {
  const fields = getRequiredFields(method);
  return fields.includes('utr');
};

/**
 * Проверить, требует ли метод загрузку чека
 */
export const requiresReceipt = (_method?: string): boolean => {
  // На данный момент эта логика определяется через check_required в orderData
  // Но можно расширить для определённых методов
  return false;
};

/**
 * Проверить, все ли обязательные поля заполнены
 */
export const validateRequiredFields = (
  method: string | undefined,
  values: Record<string, string | undefined>
): { isValid: boolean; missingFields: string[] } => {
  const requiredFields = getRequiredFields(method);
  const missingFields: string[] = [];

  for (const field of requiredFields) {
    const value = values[field];
    if (!value || value.trim() === '') {
      missingFields.push(field);
    }
  }

  return {
    isValid: missingFields.length === 0,
    missingFields,
  };
};
