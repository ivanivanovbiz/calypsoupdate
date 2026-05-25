import React, { useState, useRef, useEffect, useMemo } from "react";
import QRCode from 'qrcode';
import classes from "./BankCard.module.scss";
import banks from "@/assets/icons/Banks.svg";
import close from "@/assets/icons/close.svg";
import redactor from "@/assets/icons/redactor.svg";
import dalete from "@/assets/icons/delete.svg";
import Modal from "../../widgets/BankDetailsPage/ModalBankDetails/ModalBank";
import { useDeleteBankDetailMutation } from '../../../api/bank_details';

// --- Вспомогательные функции ---

const maskCard = (cardNumber) => {
  if (!cardNumber) return "—";
  return cardNumber;
};

const maskAccount = (acc) => {
  if (!acc) return "—";
  if (acc.length <= 10) return acc;
  return `${acc.slice(0, 6)}…${acc.slice(-4)}`;
};

const formatPhone = (p) => (p && p.trim().length ? p : "—");

const toNum = (v) => {
  if (v === null || v === undefined || v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const fmtMoney = (n) =>
  toNum(n).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDateTime = (iso) => {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return d.toLocaleString("ru-RU");
  } catch {
    return iso;
  }
};

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

// Этот объект сопоставляет value банка с официальным ID его Android-приложения.
// Это ID используется системой для идентификации приложения, с которого приходят уведомления.
// export const bankPackageMap = {
//   sber: "ru.sberbankmobile",
//   tinkoff: "ru.tinkoff.mb", // T-Bank/Тинькофф (основное приложение)
//   raif: "com.rbinternational.retail.mobileapp",
//   otkritie: "com.openbank",
//   alfa: "ru.alfabank.mobile.android",
//   renessans: "ru.rencredit.renlife",
//   rosbank: "ru.rosbank.android",
//   otp: "ru.otpbank.mobile",
//   ozon: "ru.ozon.app.android",
//   psb: "com.psbank.psbmobile",
//   rnkb: "ru.rncb.mobile",
//   rosselhoz: "ru.rshb.dbo",
//   sinara: "ru.sinara.group",
//   sovkom: "com.sovcombank.halva",
//   gazprom: "ru.gazprombank.android.mobile.app",
//   zhivago: "com.bssys.zhivagobank", // Best guess based on developer
//   uralsib: "ru.uralsib.ubsapp",
//   yandex: "com.yandex.bank",
//   klyukva: "ru.klyukva.ib",
//   mts_money: "ru.mts.money",
//   akbars: "ru.akbars.mobile",
//   chel: "ru.chelindbank.ib2",
//   mts: "ru.mts.bank",
//   prim: "ru.pscb.pscb",
//   khlynov: "com.khlynov.fl",
//   fora: "com.bssys.forabank",
//   europe: "com.crediteurope.mobile",
//   novikom: "com.novikom.mobile.digitaloffice",
//   expo: "ru.expobank.mobile",
//   amobile: "com.amobile.myashan", // Note: This is Auchan, maybe a different 'amobile' is intended
//   wb: "com.wildberries.wbshopping", // Note: Wildberries app, as WB Bank is integrated
//   pochta: "ru.letobank.Prometheus",
//   spb: "com.bcs.bank", // Note: SPB Bank often uses BCS infrastructure
//   mkb: "ru.mkb.mobile",
//   domrf: "ru.domrf.retail",
//   tsifra: "ru.cifra-bank.mobile",
//   zenit: "ru.zenit.zenitonline",
//   elplat: "ru.elplat.elplat",
//   unicredit: "ru.unicredit.android",
//   rsb: "ru.rs.csip", // Русский Стандарт
//   yumoney: "ru.yoo.money",
//   spb_bank: "ru.bspb", // Банк 'Санкт-Петербург'
//   bks: "com.bcs.broker", // Likely BCS World of Investments
//   niko: "com.nikobank.mobile",
//   unistream: "com.unistream.corp",
// };
// --- Основной компонент ---
export const bankPackageMap = {
  sber: "ru.sberbankmobile", // +
  tinkoff: "com.idamob.tinkoff.android",  // +
  raif: "ru.raiffeisennews", // +
  otkritie: "com.openbank", // +
  alfa: "ru.alfabank.mobile.android", // +
  renessans: "cz.bsc.rc", // +
  rosbank: "ru.rb.business", // +
  otp: "ru.otpbank.mobile", // +
  ozon: "ru.ozon.app.android", // +
  psb: "logo.com.mbanking", // +
  rnkb: "ru.vtb.android.mobilebanking", 
  rosselhoz: "ru.rshb.dbo", // +
  sinara: "ru.skbbank.ib", // +
  sovkom: "ru.sovcomcard.halva.v1", // +
  gazprom: "ru.gazprombank.android.mobilebank.app", // +
  zhivago: "com.bssys.zhivagobank", 
  uralsib: "ru.bankuralsib.mb.android",// +
  yandex: "com.yandex.bank", // +
  klyukva: "com.bssys.uralfdretail", // +
  mts_money: "ru.lewis.dbo", // +
  akbars: "ru.akbars.mobile", // +
  chel: "ru.ftc.faktura.chelindbank", // +
  mts: "ru.lewis.dbo", // +
  prim: "ru.pscb.pscb",
  khlynov: "ru.bank_hlynov.xbank", // +
  fora: "ru.briginvest.sense", // +
  europe: "com.idamobile.android.crediteuropa", // +
  novikom: "com.bssys.novikomretail", // +
  expo: "ru.ftc.faktura.jur.expobank", // +
  // amobile: "com.amobile.myashan", // Note: This is Auchan, maybe a different 'amobile' is intended
  wb: "com.wildberries.ru", // Note: Wildberries app, as WB Bank is integrated
  pochta: "ru.letobank.Prometheus", // +
  spb_bank: "ru.bspb", // Note: SPB Bank often uses BCS infrastructure
  mkb: "ru.mkb.mobile", // +
  domrf: "com.bank.domrf.v2", // +
  tsifra: "com.bankffin.portfolio", // +
  zenit: "ru.zenitonline.android", // +
  elplat: "ru.elplat.elplat2", // +
  unicredit: "ru.unicredit.android",
  rsb: "ru.simpls.brs2.mobbank", // +
  yumoney: "ru.yoo.money", // +
  // spb_bank: "ru.bspb", // Банк 'Санкт-Петербург'
  // bks: "com.bcs.broker", // Likely BCS World of Investments
  // niko: "com.nikobank.mobile",
  unistream: "com.ltech.unistream", // +
};
const BankCard = ({
  // Данные карточки
  id,
  full_name,
  account_number,
  card_number,
  phone_sbp,
  txn_min_limit,
  txn_max_limit,
  status,
  is_busy,
  last_used_at,
  created_date,
  bank_name,
  // Данные по лимитам
  max_limit,
  limit_fill,
  available_limit,
  busy_expires_at,
  rate,
  // Данные для QR-кода
  // userToken,
  // deviceName,
  // appName = 'AppName'
  isHighlighted 
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');
  const [modeModal, setModeModal] = useState('view');
  const menuRef = useRef(null);
  const menuButtonRef = useRef(null);

  const [
    deleteBankDetail,
    { isLoading: isDeleting, isSuccess: isDeleteSuccess, isError: isDeleteError, error: deleteError }
  ] = useDeleteBankDetailMutation();

  const openModal = (mode) => {
    setModeModal(mode || 'view');
    setIsModalOpen(true);
    setIsMenuOpen(false);
  };

  const closeModal = () => setIsModalOpen(false);

  const toggleMenu = (e) => {
    e.stopPropagation();
    setIsMenuOpen((prev) => !prev);
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target) &&
        menuButtonRef.current &&
        !menuButtonRef.current.contains(event.target)
      ) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleGenerateQrCode = async () => {
    const accessToken = localStorage.getItem('accessToken');
    if (!accessToken) {
      alert('Ошибка аутентификации. Пожалуйста, перезайдите в аккаунт.');
      return;
    }

    try {
      // 1. Получаем специальный токен для реквизита
      // const tokenRes = await fetch(`http://localhost:8000/api/v1/users/bank_details/${id}/get-token/`, {
      const tokenRes = await fetch(`https://calypso.gold/api/v1/users/bank_details/${id}/get-token/`, {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
        },
      });

      if (!tokenRes.ok) {
        const errorData = await tokenRes.json().catch(() => ({}));
        throw new Error(errorData.detail || `Не удалось получить токен для QR-кода (статус: ${tokenRes.status})`);
      }

      const { token: deviceToken } = await tokenRes.json();

      if (!deviceToken) {
        throw new Error('Ответ сервера не содержит токен.');
      }

      // 2. Генерируем QR-код с полученным токеном
      const packageName = bankPackageMap[bank_name] || ``;

      const qrData = {
        from: `${packageName}`,
        type: "push",
        token: deviceToken,
        number: id,
        url: "https://calypso.gold/api/v1/payments/auto-confirm/"
      };
      const qrString = JSON.stringify(qrData);
      const url = await QRCode.toDataURL(qrString, { width: 300, margin: 2 });
      setQrCodeDataUrl(url);
      setIsQrModalOpen(true);
      setIsMenuOpen(false);
    } catch (err) {
      console.error('Failed to generate QR code', err);
      alert('Не удалось сгенерировать QR-код.');
    }
  };

  const primaryIdentifier = useMemo(() => {
    return {
      phone_sbp: { label: "Телефон (СБП)", value: formatPhone(phone_sbp) },
      card_number: { label: "Карта", value: maskCard(card_number) },
      account_number: { label: "Счёт", value: maskAccount(account_number) }
    };
  }, [card_number, account_number, phone_sbp]);

  const maxLimitNum = useMemo(() => toNum(max_limit), [max_limit]);
  const fillNum = useMemo(() => toNum(limit_fill), [limit_fill]);
  const availableNum = useMemo(() => {
    const v = available_limit !== undefined ? toNum(available_limit) : (maxLimitNum > 0 ? maxLimitNum - fillNum : 0);
    return v < 0 ? 0 : v;
  }, [available_limit, maxLimitNum, fillNum]);

  const isUnlimited = maxLimitNum <= 0;
  const progressPct = useMemo(() => {
    if (isUnlimited) return null;
    const pct = (fillNum / (maxLimitNum || 1)) * 100;
    return clamp(pct, 0, 100);
  }, [fillNum, maxLimitNum, isUnlimited]);

  const onDelete = async () => {
    if (window.confirm(`Удалить реквизит "${full_name}" (ID: ${id})?`)) {
      try {
        await deleteBankDetail(id).unwrap();
        alert('Удалено');
        setIsMenuOpen(false);
      } catch (err) {
        alert(`Ошибка при удалении: ${err?.data?.detail || err?.message || 'Неизвестная ошибка'}`);
      }
    }
  };

  return (
    <>
      <div className={`${classes.card} ${isHighlighted ? classes.highlighted : ''}`}>
        <div className={classes.header}>
          <div className={classes.user}>
            {/* <img src={banks} alt="Bank" className={classes.avatar} /> */}
            <div className={classes.titleBox}>
              <span className={classes.name}>{full_name || "—"}</span>
              <div className={classes.badges}>
                <span className={`${classes.badge} ${status ? classes.badgeOk : classes.badgeWarn}`}>
                  {status ? "Активен" : "Неактивен"}
                </span>
                {is_busy && <span className={`${classes.badge} ${classes.badgeBusy}`}>Занят</span>}
                {!isUnlimited ? (
                  <span className={`${classes.badge} ${availableNum > 0 ? classes.badgeOk : classes.badgeWarn}`}>
                    Остаток: {fmtMoney(availableNum)} ₽
                  </span>
                ) : (
                  <span className={`${classes.badge} ${classes.badgeOk}`}>Безлимит</span>
                )}
              </div>
            </div>
          </div>
          <img src={close} alt="close" className={classes.close} />
        </div>
        
        <div className={classes.limitblock}>
          <div style={{ width: "100%", height: 10, background: "#f0f2f5", borderRadius: 6, overflow: "hidden", border: '1px solid #ccc' }}>
            <div
              style={{
                width: `${progressPct}%`,
                height: "100%",
                background: progressPct > 90 ? "#f65858" : progressPct > 70 ? "#f5a623" : "#1db954",
                transition: "width 200ms ease",
              }}
            />
          </div>
          <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>
            {progressPct?.toFixed?.(1) ?? "0.0"}%
          </div>
        </div>

        <div className={classes.limitblock}>
          <div className={classes.phoneLabel}>{primaryIdentifier.phone_sbp.label}</div>
          <div className={classes.limitValue}>{primaryIdentifier.phone_sbp.value}</div>
        </div>
        
        <div className={classes.limitblock}>
          <div className={classes.phoneLabel}>{primaryIdentifier.card_number.label}</div>
          <div className={classes.limitValue}>{primaryIdentifier.card_number.value}</div>
        </div>

        {card_number && account_number && (
          <div className={classes.limitblock}>
            <div className={classes.phoneLabel}>Счёт</div>
            <div className={classes.phoneValue}>{maskAccount(account_number)}</div>
          </div>
        )}

        <div className={classes.limitblock}>
          <div className={classes.limitLabel}>Лимит одной транзакции</div>
          <div className={classes.limitValue}>
            {fmtMoney(txn_min_limit)} ₽ — {fmtMoney(txn_max_limit)} ₽
          </div>
        </div>

        <div className={classes.limitblock}>
          <div className={classes.limitLabel}>Общий лимит (RUB)</div>
          <div className={classes.limitValue}>
            {isUnlimited ? "Безлимит" : `${fmtMoney(maxLimitNum)} ₽`}
          </div>
        </div>

        {!isUnlimited && (
          <div className={classes.limitblock}>
            <div className={classes.limitLabel}>Остаток</div>
            <div className={classes.limitValue}>{fmtMoney(availableNum)} ₽</div>
          </div>
        )}

        {rate !== undefined && rate !== null && (
          <div className={classes.limitblock}>
            <div className={classes.limitLabel}>Курс (фикс.)</div>
            <div className={classes.limitValue}>{toNum(rate).toFixed(2)} ₽ / USDT</div>
          </div>
        )}

        {is_busy && busy_expires_at && (
          <div className={classes.limitblock}>
            <div className={classes.activityLabel}>Бронь до</div>
            <div className={classes.activityValue}>{fmtDateTime(busy_expires_at)}</div>
          </div>
        )}

        <div className={classes.footer} style={{ position: "relative" }}>
          <button className={classes.detailsBtn} onClick={() => openModal('view')}>
            Подробнее
          </button>
          <button
            className={classes.menuBtn}
            onClick={toggleMenu}
            ref={menuButtonRef}
          >
            ⋮
          </button>

          {isMenuOpen && (
            <div className={classes.dropdown} ref={menuRef}>
              <ul className={classes.dropdownList}>
                <li onClick={handleGenerateQrCode}>
                  QR-код
                </li>
                <div className={classes.line}></div>
                <li onClick={() => { openModal('edit'); }} >
                  <img src={redactor} alt="" /> Редактировать
                </li>
                <div className={classes.line}></div>
                <li
                  className={classes.danger}
                  onClick={onDelete}
                  disabled={isDeleting}
                >
                  <img src={dalete} alt="" /> {isDeleting ? 'Удаление...' : 'Удалить'}
                </li>
              </ul>
              {isDeleteError && <p style={{ color: 'red', fontSize: '12px', margin: '5px' }}>Ошибка удаления.</p>}
              {isDeleteSuccess && <p style={{ color: 'green', fontSize: '12px', margin: '5px' }}>Успешно!</p>}
            </div>
          )}
        </div>
      </div>

      {isModalOpen && (
        <Modal
          onClose={closeModal}
          mode={modeModal}
          card={{
            id, full_name, account_number, card_number, phone_sbp,
            txn_min_limit, txn_max_limit, status, is_busy,
            last_used_at, created_date, bank_name,
            max_limit: maxLimitNum,
            limit_fill: fillNum,
            available_limit: isUnlimited ? null : availableNum,
            busy_expires_at, rate,
          }}
        />
      )}

      {isQrModalOpen && (
        <div 
          style={{
            position: 'fixed', top: 0, left: 0, width: '100%', height: '100%',
            backgroundColor: 'rgba(0, 0, 0, 0.6)', display: 'flex',
            justifyContent: 'center', alignItems: 'center', zIndex: 1000
          }}
          onClick={() => setIsQrModalOpen(false)}
        >
          <div 
            style={{ 
              background: 'white', padding: '20px', borderRadius: '8px', 
              boxShadow: '0 4px 15px rgba(0,0,0,0.2)',
              display: 'flex', flexDirection: 'column', alignItems: 'center'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ marginTop: 0, textAlign: 'center' }}>QR-код для подключения</h3>
            <img src={qrCodeDataUrl} alt="Generated QR Code" />
            <button 
              onClick={() => setIsQrModalOpen(false)}
              style={{
                width: '100%', padding: '10px', marginTop: '15px', border: 'none',
                borderRadius: '5px', background: '#007bff', color: 'white', cursor: 'pointer',
                fontSize: '16px'
              }}
            >
              Закрыть
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default BankCard;