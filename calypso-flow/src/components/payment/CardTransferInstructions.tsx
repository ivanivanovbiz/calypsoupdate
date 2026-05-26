import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { getSenderVariant } from "../../lib/deeplinks";

interface CardTransferInstructionsProps {
  /** Банк отправителя: для Сбербанка показываются отдельные шаги «В другую страну» */
  senderBank?: string;
  /** Код метода (например mk_tj — отдельная инструкция для Таджикистана) */
  methodCode?: string;
}

const CardTransferInstructions = ({ senderBank, methodCode }: CardTransferInstructionsProps) => {
  const { t } = useTranslation();
  const senderVariant = getSenderVariant(senderBank);
  const isSber = senderVariant === "sber";
  const isVtb = senderVariant === "vtb";
  const isMkTj = methodCode === "mk_tj";

  const instructions = isMkTj
    ? [
        t(
          "paymentView.cardTransfer.instructions.mk_tj.step1",
          "В приложении вкладка «Платежи» → «Оплата мобильной связи»",
        ),
        t(
          "paymentView.cardTransfer.instructions.mk_tj.step2",
          "В списке стран выбрать Таджикистан и ввести номер реквизита",
        ),
        t(
          "paymentView.cardTransfer.instructions.mk_tj.step3",
          "Выбрать нужного оператора связи, ввести сумму и приступить к оплате",
        ),
        t(
          "paymentView.cardTransfer.instructions.mk_tj.step4",
          "Перед оплатой проверить правильность введённых данных",
        ),
      ]
    : isSber
    ? [
        t("paymentView.cardTransfer.instructions.sber.step1", "Скопируйте номер телефона"),
        t("paymentView.cardTransfer.instructions.sber.step2", "Откройте приложение СБЕР"),
        t(
          "paymentView.cardTransfer.instructions.sber.step3",
          "Перейдите в раздел «Платежи» → «В другую страну»",
        ),
        t(
          "paymentView.cardTransfer.instructions.sber.step4",
          "Выберите страну Узбекистан → «На карту или счёт»",
        ),
        t(
          "paymentView.cardTransfer.instructions.sber.step5",
          "Вставьте номер телефона → Выберите банк",
        ),
        t(
          "paymentView.cardTransfer.instructions.sber.step6",
          "Введите точную сумму и нажмите «Продолжить»",
        ),
        t("paymentView.cardTransfer.instructions.sber.step7", "Подтвердите перевод"),
      ]
    : isVtb
    ? [
        t("paymentView.cardTransfer.instructions.vtb.step1", "Скопируйте номер телефона"),
        t("paymentView.cardTransfer.instructions.vtb.step2", "Откройте приложение ВТБ"),
        t(
          "paymentView.cardTransfer.instructions.vtb.step3",
          "«Платежи» → «В другую страну»",
        ),
        t(
          "paymentView.cardTransfer.instructions.vtb.step4",
          "Выберите страну Узбекистан → «По номеру телефона»",
        ),
        t("paymentView.cardTransfer.instructions.vtb.step5", "Выберите банк uz_octobank"),
        t("paymentView.cardTransfer.instructions.vtb.step6", "Вставьте номер телефона"),
        t(
          "paymentView.cardTransfer.instructions.vtb.step7",
          "Введите точную сумму → «Продолжить»",
        ),
        t("paymentView.cardTransfer.instructions.vtb.step8", "Подтвердите перевод"),
      ]
    : [
        t("paymentView.cardTransfer.instructions.copyCard", "Скопируйте номер карты"),
        t("paymentView.cardTransfer.instructions.openApp", "Откройте приложение банка"),
        t("paymentView.cardTransfer.instructions.findTransfers", "Найдите раздел «Переводы»"),
        t("paymentView.cardTransfer.instructions.chooseCardNumber", "Выберите пункт «На номер карты»"),
        t("paymentView.cardTransfer.instructions.pasteCard", "Вставьте скопированный номер карты"),
        t(
          "paymentView.cardTransfer.instructions.enterAmount",
          "Укажите сумму и нажмите «Продолжить»",
        ),
        t("paymentView.cardTransfer.instructions.confirm", "Подтвердите перевод"),
      ];

  const instructionsTitle = isMkTj
    ? t("paymentView.cardTransfer.instructions.mk_tj.title", "Инструкция по оплате:")
    : t("paymentView.cardTransfer.instructions.title", "Как оплатить вручную:");

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.6, duration: 0.4 }}
      className="px-4 py-2"
    >
      <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-800/50 p-3 space-y-1.5">
        <p className="text-sm font-bold text-gray-800 dark:text-gray-200 mb-2">
          {instructionsTitle}
        </p>
        <ul className="space-y-1.5">
          {instructions.map((item, i) => (
            <li
              key={i}
              className="flex items-start gap-2 text-xs text-gray-900 dark:text-gray-100 leading-relaxed"
            >
              <span className="text-gray-700 dark:text-gray-200 font-bold shrink-0 mt-px">
                •
              </span>
              {item}
            </li>
          ))}
        </ul>
      </div>
    </motion.div>
  );
};

export default CardTransferInstructions;
