import React, { useState, useMemo } from 'react';
import classes from './addcardmodal.module.scss';
import { PrimaryInput, PrimaryButton } from '../../ui';

const AddCardModal = ({ onClose, onCreated }) => {
  const [fullName, setFullName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [phoneSbp, setPhoneSbp] = useState('');
  const [cardSeg, setCardSeg] = useState(['', '', '', '']); // 4×4 цифры

  const [txnMin, setTxnMin] = useState('0.00');
  const [txnMax, setTxnMax] = useState('');

  const [error, setError] = useState('');

  const cardNumber = useMemo(() => {
    if (cardSeg.every(s => s.length === 4)) return cardSeg.join('');
    return '';
  }, [cardSeg]);

  const hasAnyIdentifier = useMemo(() => {
    return (accountNumber?.trim()?.length > 0) || (phoneSbp?.trim()?.length > 0) || (cardNumber?.length > 0);
  }, [accountNumber, phoneSbp, cardNumber]);

  const limitsValid = useMemo(() => {
    const min = Number(txnMin || 0);
    const max = Number(txnMax || 0);
    return min >= 0 && max > 0 && max >= min;
  }, [txnMin, txnMax]);

  const canSubmit = useMemo(() => {
    return fullName.trim().length > 1 && hasAnyIdentifier && limitsValid;
  }, [fullName, hasAnyIdentifier, limitsValid]);

  const onChangeCardSeg = (idx, val) => {
    // Разрешаем только цифры, максимум 4
    const digits = val.replace(/\D/g, '').slice(0, 4);
    const next = [...cardSeg];
    next[idx] = digits;
    setCardSeg(next);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!canSubmit) {
      setError('Проверьте обязательные поля и лимиты.');
      return;
    }

    // Подготовка данных к отправке
    const payload = {
      full_name: fullName.trim(),
      account_number: accountNumber.trim() || null,
      card_number: cardNumber || null,
      phone_sbp: phoneSbp.trim() || null,
      txn_min_limit: Number(Number(txnMin || 0).toFixed(2)),
      txn_max_limit: Number(Number(txnMax || 0).toFixed(2)),
      // status / is_busy выставляются на бэке (по умолчанию)
    };

    // TODO: отправка на бэкенд — раскомментируйте и укажите свой URL
    // try {
    //   const token = localStorage.getItem('accessToken');
    //   const res = await fetch('https://calypso.gold/api/v1/bank-details/', {
    //     method: 'POST',
    //     headers: {
    //       'Content-Type': 'application/json',
    //       Authorization: `Bearer ${token}`,
    //     },
    //     body: JSON.stringify(payload),
    //   });
    //   const data = await res.json();
    //   if (!res.ok) throw new Error(data.detail || 'Не удалось создать реквизит');
    //   onCreated && onCreated(data);
    //   onClose();
    // } catch (e) {
    //   setError(e.message || 'Ошибка при создании реквизита');
    //   return;
    // }

    // Временно закрываем, если бэкенд ещё не подключили:
    onCreated && onCreated(payload);
    onClose();
  };

  return (
    <div className={classes.modalOverlay}>
      <div className={classes.modalContent}>
        <div className={classes.header}>
          <h2>Добавить реквизит</h2>
          <button className={classes.closeButton} onClick={onClose}>✕</button>
        </div>

        <form className={classes.form} onSubmit={handleSubmit}>
          {/* ФИО */}
          <div className={classes.group}>
            <label className={classes.label}>ФИО<span className={classes.req}>*</span></label>
            <PrimaryInput
              type="text"
              placeholder="Иванов Иван Иванович"
              value={fullName}
              onChange={e => setFullName(e.target.value)}
            />
          </div>

          {/* Идентификаторы (одно из полей обязательно) */}
          <div className={classes.group}>
            <div className={classes.labelRow}>
              <label className={classes.label}>
                Идентификатор получения<span className={classes.req}>*</span>
              </label>
              <span className={classes.hint}>
                Заполните <b>хотя бы одно</b>: счёт, карта или телефон СБП
              </span>
            </div>

            {/* Номер счёта */}
            <PrimaryInput
              type="text"
              placeholder="Номер счёта (необязательно)"
              value={accountNumber}
              onChange={e => setAccountNumber(e.target.value)}
              className={classes.mt8}
            />

            {/* Номер карты: 4×4 */}
            <div className={`${classes.cardInputs} ${classes.mt8}`}>
              {cardSeg.map((seg, i) => (
                <input
                  key={i}
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={seg}
                  onChange={e => onChangeCardSeg(i, e.target.value)}
                  placeholder="0000"
                />
              ))}
            </div>

            {/* Телефон СБП */}
            <PrimaryInput
              type="text"
              placeholder="Телефон (СБП), например +7 900 000-00-00"
              value={phoneSbp}
              onChange={e => setPhoneSbp(e.target.value)}
              className={classes.mt8}
            />

            <div className={classes.reqLine}>
              {hasAnyIdentifier ? (
                <span className={classes.ok}>✓ Идентификатор указан</span>
              ) : (
                <span className={classes.warn}>Укажите счёт, карту или телефон СБП</span>
              )}
            </div>
          </div>

          {/* Лимиты транзакции */}
          <div className={classes.row}>
            <div className={classes.col}>
              <label className={classes.label}>Мин. лимит, ₽</label>
              <PrimaryInput
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={txnMin}
                onChange={e => setTxnMin(e.target.value)}
              />
            </div>
            <div className={classes.col}>
              <label className={classes.label}>Макс. лимит, ₽<span className={classes.req}>*</span></label>
              <PrimaryInput
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={txnMax}
                onChange={e => setTxnMax(e.target.value)}
              />
            </div>
          </div>
          {!limitsValid && (
            <div className={classes.warnLine}>
              Проверьте лимиты: max ≥ min, оба неотрицательны, max &gt; 0.
            </div>
          )}

          {error && <div className={classes.error}>{error}</div>}

          <PrimaryButton
            type="submit"
            className={classes.submitButton}
            disabled={!canSubmit}
          >
            Добавить
          </PrimaryButton>
        </form>
      </div>
    </div>
  );
};

export default AddCardModal;
