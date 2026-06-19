export const useNumberFormat = () => {
  const detectNumberType = (number: string): 'card' | 'phone' | 'unknown' => {
    const cleaned = number.replace(/\D/g, '');

    // Телефон: любые номера, которые не выглядят как карта (<= 15 цифр).
    // Это покрывает RU (+7/8) и международные коды (+998/+992 и т.п.).
    if (cleaned.length >= 10 && cleaned.length <= 15) {
      return 'phone';
    }

    if (cleaned.length >= 16 && cleaned.length <= 19) {
      return 'card';
    }

    return 'unknown';
  };

  const formatNumber = (number: string): string => {
    if (!number) return '';

    const type = detectNumberType(number);
    const cleaned = number.replace(/\D/g, '');

    switch (type) {
      case 'phone': {
        const isRussian = cleaned.length === 11 && (cleaned[0] === '7' || cleaned[0] === '8');
        if (isRussian) {
          return `+7 ${cleaned.substring(1, 4)} ${cleaned.substring(4, 7)} ${cleaned.substring(7, 9)} ${cleaned.substring(9)}`;
        }
        return `+${cleaned}`;
      }

      case 'card':
        return cleaned.replace(/(\d{4})(?=\d)/g, '$1 ');

      default:
        return number;
    }
  };

  return { formatNumber, detectNumberType };
};
