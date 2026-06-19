import { useTranslation } from "react-i18next";
import { getCurrencySymbol } from "../../utils/currency";

export function formatAmount(amount: string): string {
    if (!amount) return '';

    const [int, frac] = amount.split('.');

    const formattedInt = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

    if (!frac || frac === '00') return formattedInt;

    return `${formattedInt}.${frac}`;
}

interface InvoiceAmountProps {
    amount: string;
    currency?: string;
}

export function InvoiceAmount({ amount, currency = 'RUB' }: InvoiceAmountProps) {
    const { t } = useTranslation();
    return (
        <section className="flex relative justify-between items-center self-stretch p-4 bg-base-light dark:bg-base-dark rounded-2xl border border-solid shadow-lg border-whiteDefault dark:border-darkBorder">
            <h2 className="relative text-lg font-bold tracking-tight dark:text-gray-dark text-gray-light max-md:text-base max-sm:text-base">
                {t("mainBlock.invoiceAmount", "К оплате")}
            </h2>
            <div className="flex relative gap-2 justify-end items-center">
        <span className="relative text-2xl font-bold tracking-tight text-right dark:text-gray-dark text-gray-light">
          {formatAmount(amount)}
        </span>
                <span className="relative text-2xl font-bold tracking-tight dark:text-gray2-dark text-gray2-light max-md:text-xl max-sm:text-lg">
          {getCurrencySymbol(currency)}
        </span>
            </div>
        </section>
    );
}