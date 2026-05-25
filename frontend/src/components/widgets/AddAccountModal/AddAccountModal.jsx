import React, { useState, useEffect, useRef, useMemo } from 'react';
import classes from './addaccountmodal.module.scss';
import swipedown from "../../../assets/icons/swipedown.svg";

import sber from "../../../assets/icons/banks/sber.svg";
import tinkoff from "../../../assets/icons/banks/tinkoff.svg";
import raif from "../../../assets/icons/banks/raif.svg";
import otkritie from "../../../assets/icons/banks/otkritie.svg";
import alfa from "../../../assets/icons/banks/alfa.svg";
import renessans from "../../../assets/icons/banks/renessans.svg";
import rosbank from "../../../assets/icons/banks/rosbank.svg";
import otp from "../../../assets/icons/banks/otp.svg";
import ozon from "../../../assets/icons/banks/ozon.svg";
import psb from "../../../assets/icons/banks/psb.svg";
import rnkb from "../../../assets/icons/banks/rnkb.svg";
import rosselhoz from "../../../assets/icons/banks/rosselhoz.svg";
import sinara from "../../../assets/icons/banks/sinara.svg";
import sovkom from "../../../assets/icons/banks/sovkom.svg";
import gazprom from "../../../assets/icons/banks/gazprom.svg";
import zhivago from "../../../assets/icons/banks/zhivago.svg";
import uralsib from "../../../assets/icons/banks/uralsib.svg";
import yandex from "../../../assets/icons/banks/yandex.svg";
import solid from "../../../assets/icons/banks/solid.svg"; // (если нужен)
import klyukva from "../../../assets/icons/banks/klyukva.svg";
import mts_money from "../../../assets/icons/banks/mts_money.svg";
import akbars from "../../../assets/icons/banks/akbars.svg";
import chel from "../../../assets/icons/banks/chel.svg";
import mts from "../../../assets/icons/banks/mts.svg";
import prim from "../../../assets/icons/banks/prim.svg";
import khlynov from "../../../assets/icons/banks/khlynov.svg";
import fora from "../../../assets/icons/banks/fora.svg";
import europe from "../../../assets/icons/banks/europe.svg";
import novikom from "../../../assets/icons/banks/novikom.svg";
import expo from "../../../assets/icons/banks/expo.svg";
import amobile from "../../../assets/icons/banks/amobile.svg";
import wb from "../../../assets/icons/banks/wb.svg";
import pochta from "../../../assets/icons/banks/pochta.svg";
import spb from "../../../assets/icons/banks/spb.svg";
import mkb from "../../../assets/icons/banks/mkb.svg";
import domrf from "../../../assets/icons/banks/domrf.svg";
import tsifra from "../../../assets/icons/banks/tsifra.svg";
import zenit from "../../../assets/icons/banks/zenit.svg";
import elplat from "../../../assets/icons/banks/elplat.svg";
import unicredit from "../../../assets/icons/banks/unicredit.svg";
import rsb from "../../../assets/icons/banks/rsb.svg";
import yumoney from "../../../assets/icons/banks/yumoney.svg";
import spb_bank from "../../../assets/icons/banks/spb_bank.svg";
import bks from "../../../assets/icons/banks/bks.svg";
import niko from "../../../assets/icons/banks/niko.svg";
import unistream from "../../../assets/icons/banks/unistream.svg";

// RTK Query
import { useCreateBankDetailMutation } from '../../../api/bank_details';
import { useGetMeQuery } from '../../../api/auth';

export const banks = [
    { name: "Сбербанк", logo: sber },
    { name: "Т-Банк (Тинькофф)", logo: tinkoff },
    { name: "Райффайзен банк", logo: raif },
    { name: "Открытие", logo: otkritie },
    { name: "Альфа-банк", logo: alfa },
    { name: "Ренессанс Банк", logo: renessans },
    { name: "Росбанк", logo: rosbank },
    { name: "ОТП Банк", logo: otp },
    { name: "Озон Банк", logo: ozon },
    { name: "Промсвязьбанк", logo: psb },
    { name: "РНКБ", logo: rnkb },
    { name: "Россельхозбанк", logo: rosselhoz },
    { name: "Синара банк", logo: sinara },
    { name: "Совкомбанк", logo: sovkom },
    { name: "Газпромбанк", logo: gazprom },
    { name: "Живаго банк", logo: zhivago },
    { name: "Уралсиб банк", logo: uralsib },
    { name: "Яндекс Банк", logo: yandex },
    { name: "Клюква", logo: klyukva },
    { name: "МТС Деньги", logo: mts_money },
    { name: "Ак Барс Банк", logo: akbars },
    { name: "Челиндвестбанк", logo: chel },
    { name: "МТС Банк", logo: mts },
    { name: "Примсоцбанк", logo: prim },
    { name: "Банк Хлынов", logo: khlynov },
    { name: "ФОРА-Банк", logo: fora },
    { name: "Кредит Европа Банк", logo: europe },
    { name: "Новиком", logo: novikom },
    { name: "Экспобанк", logo: expo },
    // { name: "А-Мобайл", logo: amobile }, // Commented in map
    { name: "Вайлдберриз Банк", logo: wb },
    { name: "Почта Банк", logo: pochta },
    { name: "СПБ Банк", logo: spb },
    { name: "Московский кредитный банк", logo: mkb },
    { name: "ДОМ.РФ", logo: domrf },
    { name: "Цифра банк", logo: tsifra },
    { name: "Банк ЗЕНИТ", logo: zenit },
    { name: "ЭЛПЛАТ", logo: elplat },
    { name: "ЮниКредит Банк", logo: unicredit },
    { name: "Русский стандарт", logo: rsb },
    { name: "ЮMoney", logo: yumoney },
    { name: "Банк 'Санкт-Петербург'", logo: spb_bank },
    // { name: "БКС Банк", logo: bks }, // Commented in map
    // { name: "НИКО-БАНК", logo: niko }, // Commented in map
    { name: "Юнистрим", logo: unistream }
];

const toMoneyStr = (v) => {
  const n = Number(v || 0);
  if (!Number.isFinite(n)) return "0.00";
  return n.toFixed(2);
};

const AddAccountModal = ({ onClose }) => {
  // value/label для банка
  const [bankValue, setBankValue] = useState(''); // отправляем в API (bank_name)
  const [bankLabel, setBankLabel] = useState(''); // показываем в UI

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef();

  // поля модели
  const [owner, setOwner] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [phoneSbp, setPhoneSbp] = useState('');
  const [cardSeg, setCardSeg] = useState(['', '', '', '']); // 4×4
  const segRefs = [useRef(), useRef(), useRef(), useRef()];

  const [txnMin, setTxnMin] = useState('0.00');
  const [txnMax, setTxnMax] = useState('');

  // === новые поля общего лимита ===
  const [isUnlimited, setIsUnlimited] = useState(false);   // чекбокс "Безлимит"
  const [maxLimit, setMaxLimit] = useState('');            // целое > 0, рубли
  const [limitFill, setLimitFill] = useState('0');         // >= 0, рубли

  const [status, setStatus] = useState(true);
  const [formError, setFormError] = useState('');

  const [createBankDetail, { isLoading: isCreating, isSuccess: isCreateSuccess, isError: isCreateError, error: createError }] =
    useCreateBankDetailMutation();
  const { data: userData, isLoading: isMeLoading, isError: isMeError, error: meError } = useGetMeQuery();

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleBankSelect = (value, name) => {
    setBankValue(value);
    setBankLabel(name);
    setIsDropdownOpen(false);
  };

  const cardNumber = useMemo(() => {
    if (cardSeg.every(s => s.length === 4)) return cardSeg.join('');
    return cardSeg.join('').length ? cardSeg.join('') : '';
  }, [cardSeg]);

  const hasAnyIdentifier = useMemo(() => {
    return (accountNumber.trim().length > 0) ||
           (phoneSbp.trim().length > 0) ||
           (cardNumber.length > 0);
  }, [accountNumber, phoneSbp, cardNumber]);

  const limitsValid = useMemo(() => {
    const min = Number(txnMin || 0);
    const max = Number(txnMax || 0);
    return min >= 0 && max > 0 && max >= min;
  }, [txnMin, txnMax]);

  const maxLimitValid = useMemo(() => {
    if (isUnlimited) return true; // 0 => безлимит
    if (!maxLimit) return false;
    const n = parseInt(String(maxLimit).trim(), 10);
    return String(n) === String(maxLimit).trim() && n > 0;
  }, [isUnlimited, maxLimit]);

  const limitFillValid = useMemo(() => {
    if (isUnlimited) {
      const f = Number(limitFill || 0);
      return f >= 0;
    }
    const f = Number(limitFill || 0);
    const m = parseInt(String(maxLimit || 0), 10) || 0;
    return f >= 0 && m > 0 && f <= m;
  }, [isUnlimited, limitFill, maxLimit]);

  const canSubmit = useMemo(() => {
    // если хочешь сделать выбор банка обязательным — добавь && !!bankValue
    return owner.trim().length > 1 && hasAnyIdentifier && limitsValid && maxLimitValid && limitFillValid;
  }, [owner, hasAnyIdentifier, limitsValid, maxLimitValid, limitFillValid]);

  const onChangeCardSeg = (idx, val) => {
    const digits = val.replace(/\D/g, '').slice(0, 4);
    const next = [...cardSeg];
    next[idx] = digits;
    setCardSeg(next);
    if (digits.length === 4 && idx < 3) segRefs[idx + 1].current?.focus();
  };
  const onKeyDownSeg = (idx, e) => {
    if (e.key === 'Backspace' && cardSeg[idx].length === 0 && idx > 0) {
      segRefs[idx - 1].current?.focus();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const userId = userData?.id;
    if (!userId) {
      setFormError('Ошибка аутентификации. Перезайдите.');
      return;
    }
    if (!canSubmit) {
      setFormError('Проверьте обязательные поля, лимиты, max_limit / limit_fill.');
      return;
    }

    // подготавливаем max_limit / limit_fill
    const maxLimitSend = isUnlimited ? "0.00" : toMoneyStr(parseInt(maxLimit, 10));
    const limitFillSend = isUnlimited ? "0.00" : toMoneyStr(Number(limitFill || 0));

    const payload = {
      full_name: owner.trim(),
      account_number: accountNumber.trim() || null,
      card_number: cardNumber || null,
      phone_sbp: phoneSbp.trim() || null,
      txn_min_limit: toMoneyStr(txnMin),
      txn_max_limit: toMoneyStr(txnMax),
      max_limit: maxLimitSend,
      limit_fill: limitFillSend,
      status: !!status,
      user: userId,
      bank_name: bankValue || null,   // отправляем value
    };
    // console.log(payload);

    try {
      await createBankDetail(payload).unwrap();
      alert('Реквизит успешно добавлен!');
      onClose();
    } catch (err) {
      console.error('Ошибка при добавлении реквизита:', err);
      setFormError(err?.data?.detail || err?.message || 'Неизвестная ошибка');
    }
  };

  if (isMeLoading) {
    return (
      <div className={classes.modalOverlay}>
        <div className={classes.modalContent}>
          <h2>Загрузка данных пользователя...</h2>
          <p>Пожалуйста, подождите.</p>
        </div>
      </div>
    );
  }
  if (isMeError || !userData?.id) {
    return (
      <div className={classes.modalOverlay}>
        <div className={classes.modalContent}>
          <h2>Ошибка</h2>
          <p>{meError?.data?.detail || meError?.message || 'Не удалось получить пользователя.'}</p>
          <button className={classes.closeButton} onClick={onClose}>Закрыть</button>
        </div>
      </div>
    );
  }

  return (
    <div className={classes.modalOverlay}>
      <div className={classes.modalContent}>
        <div className={classes.header}>
          <h2>Добавить реквизит</h2>
          <button className={classes.closeButton} onClick={onClose}>✕</button>
        </div>

        <form className={classes.form} onSubmit={handleSubmit}>
          {/* Визуальный выбор банка */}
          <div className={classes.selectWrapper} ref={dropdownRef}>
            <div className={classes.selectedBank} onClick={() => setIsDropdownOpen(!isDropdownOpen)}>
              {bankLabel || 'Банк'}
              <img
                src={swipedown}
                alt="Открыть список"
                className={`${classes.dropdownIcon} ${isDropdownOpen ? classes.iconRotated : ''}`}
              />
            </div>
            {isDropdownOpen && (
              <div className={classes.dropdownMenu}>
                {banks.map((item, index) => (
                  <div
                    key={index}
                    className={classes.dropdownItem}
                    onClick={() => handleBankSelect(item.value, item.name)}
                  >
                    <img src={item.logo} alt={item.name} className={classes.bankIcon} />
                    <span>{item.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ФИО */}
          <input
            type="text"
            placeholder="ФИО владельца"
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            className={classes.input}
            required
          />

          {/* Номер карты: 4×4 */}
          <div className={classes.cardInputs}>
            {cardSeg.map((seg, i) => (
              <input
                key={i}
                ref={segRefs[i]}
                type="text"
                inputMode="numeric"
                maxLength={4}
                placeholder="0000"
                value={seg}
                onChange={(e) => onChangeCardSeg(i, e.target.value)}
                onKeyDown={(e) => onKeyDownSeg(i, e)}
                className={classes.cardSeg}
              />
            ))}
          </div>

          {/* Телефон СБП */}
          <input
            type="text"
            placeholder="Телефон (СБП), например +7 900 000-00-00"
            value={phoneSbp}
            maxLength={25}
            onChange={(e) => setPhoneSbp(e.target.value)}
            className={classes.input}
          />

          {!hasAnyIdentifier && (
            <div className={classes.warn}>Укажите счёт, карту или телефон СБП</div>
          )}

          {/* Лимиты транзакции */}
          <div className={classes.row}>
            <div className={classes.col}>
              <label className={classes.label}>Мин. лимит, ₽</label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={txnMin}
                onChange={(e) => setTxnMin(e.target.value)}
                className={classes.input}
              />
            </div>
            <div className={classes.col}>
              <label className={classes.label}>Макс. лимит, ₽ *</label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={txnMax}
                onChange={(e) => setTxnMax(e.target.value)}
                className={classes.input}
                required
              />
            </div>
          </div>
          {!limitsValid && (
            <div className={classes.warn}>Проверьте лимиты: max ≥ min, min ≥ 0, max &gt; 0</div>
          )}

          {/* === Общий лимит реквизита (если не безлимит) === */}
          {!isUnlimited && (
            <>
              <div className={classes.row}>
                <div className={classes.col}>
                  <label className={classes.label}>Общий лимит (max_limit), ₽ *</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    step="1"
                    min="1"
                    placeholder="Например, 500000"
                    value={maxLimit}
                    onChange={(e) => setMaxLimit(e.target.value.replace(/\D/g, ''))}
                    className={classes.input}
                    required
                  />
                  {!maxLimitValid && <div className={classes.warn}>Введите положительное целое число</div>}
                </div>
                <div className={classes.col}>
                  <label className={classes.label}>Текущее заполнение (limit_fill), ₽</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={limitFill}
                    onChange={(e) => setLimitFill(e.target.value)}
                    className={classes.input}
                  />
                  {!limitFillValid && <div className={classes.warn}>Должно быть ≥ 0 и ≤ max_limit</div>}
                </div>
              </div>
            </>
          )}

          {formError && <div className={classes.error}>{formError}</div>}
          {isCreateError && (
            <div className={classes.error}>
              {createError?.data?.detail || createError?.message || 'Ошибка при создании реквизита'}
            </div>
          )}
          {isCreateSuccess && <div className={classes.success}>Реквизит успешно добавлен!</div>}

          {/* Статус */}
          <div className={classes.checkboxWrapper}>
            <label>
              <input
                type="checkbox"
                checked={status}
                onChange={(e) => setStatus(e.target.checked)}
              />
              Активен
            </label>
          </div>

          <button type="submit" className={classes.submitButton} disabled={!canSubmit || isCreating}>
            {isCreating ? 'Добавление...' : 'Добавить'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AddAccountModal;
