import React, { useEffect, useMemo, useState } from "react";
import classes from "./modalbank.module.scss";
import ToggleSwitch from "../ToggleSwitch/ToggleSwitch";
import { PrimaryInput, PrimaryButton } from "../../../ui";
import closeIcon from "@/assets/icons/close.svg";
import menuIcon from "@/assets/icons/menu.svg";

import { useUpdateBankDetailMutation } from "../../../../api/bank_details";
import { useGetMeQuery } from "../../../../api/auth";

import {
  banks, // массив банков из твоего файла
} from "../../AddAccountModal/AddAccountModal"; // убедись в корректном пути, где экспортируется banks[]

/** Нормализация ISO c микросекундами */
function formatISODate(isoString) {
  if (!isoString) return "-";
  const clean = String(isoString).replace(/(\.\d{3})\d+/, "$1");
  const d = new Date(clean);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Утилита: получить объект банка по value */
const bankByValue = (val) => banks.find((b) => b.value === val);
/** Утилита: безопасное отображение имени банка */
const bankLabel = (val, fallback) =>
  bankByValue(val)?.name ?? fallback ?? val ?? "-";

/**
 * ModalBank
 * props:
 *  - onClose: () => void
 *  - card: объект реквизита
 *  - mode?: "view" | "edit"  // по умолчанию "view"
 */
const ModalBank = ({ onClose, card, mode = "view" }) => {
  // локальные состояния редактируемых полей
  console.log(mode, "mode");

  const [status, setStatus] = useState(!!card?.status);
  const [limitFill, setLimitFill] = useState(card?.limit_fill ?? 0);
  const [maxLimit, setMaxLimit] = useState(card?.max_limit ?? 0);
  const [txnMin, setTxnMin] = useState(card?.txn_min_limit ?? 0);
  const [txnMax, setTxnMax] = useState(card?.txn_max_limit ?? 0);
  // храним value банка (на бэке обычно код, не человекочитаемое имя)
  const initialBankValue = useMemo(
    () => card?.bank ?? card?.bank_value ?? card?.bank_name ?? "",
    [card]
  );
  const [bankValue, setBankValue] = useState(String(initialBankValue || ""));

  const [updateBankDetail, { isLoading, isSuccess, isError, error }] =
    useUpdateBankDetailMutation();
  const { data: me } = useGetMeQuery();
  const userId = card?.user || me?.id;

  useEffect(() => {
    if (!card) return;
    setStatus(!!card.status);
    setLimitFill(card.limit_fill ?? 0);
    setMaxLimit(card.max_limit ?? 0);
    setTxnMin(card.txn_min_limit ?? 0);
    setTxnMax(card.txn_max_limit ?? 0);
    setBankValue(String(card.bank ?? card.bank_value ?? card.bank_name ?? ""));
  }, [card]);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!userId || !card?.id) {
      alert("Не найден userId или id реквизита.");
      return;
    }
    if (Number(txnMin) > Number(txnMax)) {
      alert("Мин. лимит транзакции не может быть больше макс. лимита.");
      return;
    }
    const payload = {
      id: card.id,
      status,
      limit_fill: Number(limitFill), // если больше не нужен — можно убрать с бэка
      max_limit: Number(maxLimit),
      txn_min_limit: Number(txnMin),
      txn_max_limit: Number(txnMax),
      bank: String(bankValue || ""),
    };
    if (mode === "edit") {
      // редактируемые поля по задаче
      payload.max_limit = Number(maxLimit);
      // поле банка: подстрой под свой API
      // если API ждёт "bank", шлём bank
      // если ждёт "bank_name" — замени ключ ниже
      payload.bank = String(bankValue || "");
    }

    try {
      await updateBankDetail(payload).unwrap();
      onClose();
    } catch (err) {
      console.error(err);
      alert(
        `Ошибка при сохранении: ${
          err?.data?.detail || err?.message || "Неизвестная ошибка"
        }`
      );
    }
  };

  if (!card) {
    return (
      <div className={classes.overlay}>
        <div className={classes.modal}>
          <p>Данные не загружены.</p>
          <button onClick={onClose}>Закрыть</button>
        </div>
      </div>
    );
  }

  return (
    <div className={classes.overlay}>
      <div className={classes.modal}>
        <div className={classes.modalTop}>
          <img
            src={closeIcon}
            alt="close"
            className={classes.topClose}
            onClick={onClose}
          />
          <img src={menuIcon} alt="menu" className={classes.topMenu} />
        </div>

        <div className={classes.line} />

        <div className={classes.bigblock}>
          <div className={classes.modalHeader}>
            <div className={classes.user}>
              <span className={classes.name}>{card.full_name}</span>
            </div>
          </div>

          <form onSubmit={onSubmit}>
            {/* Статус */}
            <div className={classes.modalRow}>
              <span className={classes.spantitle}>Статус</span>
              <div className={classes.toggle}>
                <span className={classes.spantitle}>
                  {status ? "Включен" : "Выключен"}
                </span>
                <ToggleSwitch
                  checked={status}
                  onChange={() => setStatus((v) => !v)}
                />
              </div>
            </div>

            {/* Заполнение */}
            <div className={classes.modalRow}>
              <span className={classes.spantitle}>Заполнение</span>
              <span className={classes.spantitle}>
                {Number(card.limit_fill ?? 0)} ₽ / {Number(card.max_limit ?? 0)}{" "}
                ₽
              </span>
            </div>

            {/* Дата создания */}
            <div className={classes.modalRow}>
              <span className={classes.spantitle}>Дата создания</span>
              <span className={classes.spantitle}>
                {formatISODate(card.created_date)}
              </span>
            </div>

            {/* Активность */}
            <div className={classes.modalRow}>
              <span className={classes.spantitle}>Активность</span>
              <span className={classes.spantitle}>
                {formatISODate(card.last_used_at)}
              </span>
            </div>

            {/* Банк */}
            {mode === "view" ? (
              <div className={classes.modalRow}>
                <span className={classes.spantitle}>Банк</span>
                <div className={classes.payment}>
                  <span className={classes.spantitle}>
                    {bankLabel(
                      card.bank ?? card.bank_value ?? card.bank_name,
                      card.bank_name
                    )}
                  </span>
                </div>
              </div>
            ) : (
              <div className={classes.modalRow}>
                <label className={classes.spantitle} htmlFor="bank-select">
                  Банк
                </label>
                <div className={classes.payment}>
                  <select
                    id="bank-select"
                    className={classes.select}
                    value={bankValue}
                    onChange={(e) => setBankValue(e.target.value)}
                  >
                    <option value="">— выберите банк —</option>
                    {banks.map((b) => (
                      <option key={b.value} value={b.value}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Телефон СПБ */}
            <div className={classes.modalRow}>
              <span className={classes.spantitle}>Номер телефона (СПБ)</span>
              <div className={classes.payment}>
                <span className={classes.spantitle}>
                  {card.phone_sbp || "-"}
                </span>
              </div>
            </div>

            {/* Номер карты */}
            <div className={classes.modalRow}>
              <span className={classes.spantitle}>Номер карты</span>
              <div className={classes.payment}>
                <span className={classes.spantitle}>
                  {card.card_number || "-"}
                </span>
              </div>
            </div>

            {/* Лимит одной транзакции */}
            <div className={classes.modalRow}>
              <span className={classes.spantitle}>Лимит одной транзакции</span>
              <div className={classes.payment}>
                <span className={classes.spantitle}>
                  {Number(card.txn_min_limit ?? 0)} ₽ —{" "}
                  {Number(card.txn_max_limit ?? 0)} ₽
                </span>
              </div>
            </div>

            {/* ID */}
            <div className={classes.modalRow}>
              <span className={classes.spantitle}>ID</span>
              <span className={classes.spantitle}>{card.id}</span>
            </div>

            {/* Поля редактирования */}
            {mode === "edit" && (
              <>
                <div className={classes.modalRow}>
                  <span className={classes.spantitle}>Макс. лимит</span>
                </div>
                <PrimaryInput
                  type="number"
                  value={maxLimit}
                  onChange={(e) => setMaxLimit(e.target.value)}
                  placeholder="Введите максимальный лимит"
                  className={classes.limitinput}
                />
                <div className={classes.modalRow}>
                  <span className={classes.spantitle}>
                    Мин. лимит транзакции
                  </span>
                </div>
                <PrimaryInput
                  type="number"
                  value={txnMin}
                  onChange={(e) => setTxnMin(e.target.value)}
                  placeholder="Мин. сумма одной транзакции"
                  className={classes.limitinput}
                />

                <div className={classes.modalRow}>
                  <span className={classes.spantitle}>
                    Макс. лимит транзакции
                  </span>
                </div>
                <PrimaryInput
                  type="number"
                  value={txnMax}
                  onChange={(e) => setTxnMax(e.target.value)}
                  placeholder="Макс. сумма одной транзакции"
                  className={classes.limitinput}
                />
                <PrimaryButton
                  className={classes.saveBtn}
                  type="submit"
                  disabled={isLoading}
                >
                  {isLoading ? "Сохранение" : "Сохранить"}
                </PrimaryButton>

                {isError && (
                  <p style={{ color: "red", marginTop: 8 }}>
                    Ошибка:{" "}
                    {error?.data?.detail ||
                      error?.message ||
                      "Неизвестная ошибка"}
                  </p>
                )}
                {isSuccess && (
                  <p style={{ color: "green", marginTop: 8 }}>
                    Изменения успешно сохранены
                  </p>
                )}
              </>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};

export default ModalBank;
