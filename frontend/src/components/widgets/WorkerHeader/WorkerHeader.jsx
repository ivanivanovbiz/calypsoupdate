import React, { useState, useEffect, useRef } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import { logout } from "@/store/slices/authSlice";

import classes from "./workerHeader.module.scss";
import walletIc from "@/assets/icons/wallet.svg";
import arrow from "@/assets/icons/arrow.svg";
import logopng from "@/assets/icons/logo.png";

// Универсальный нормализатор баланса под формат 3-х кошельков
function normalizeBalance(raw) {
  if (!raw || typeof raw !== "object") {
    return {
            "usdt_deposit": 0,
            "total_worked_amount": 0,
            "is_deposit_unlocked": 0,
            "remaining_to_unlock": 0,
            "available_working_balance": 0,
            "usdt_debt": 0,
    };
  }

  if (raw.wallets && raw.wallets.collateral && raw.wallets.working) {
    return raw;
  }

  // Legacy → приводим к новому виду
  const toNum = (v) => (v ? Number(v) : 0);

  const usdtDeposit = toNum(raw.usdt_deposit);
  // В legacy нет данных про залог и долг — отображаем 0 (или потом заменим, когда бэк добавит поля)
  const collateralLocked = 0;
  const debt = 0;
  const available = Math.max(usdtDeposit - debt, 0);

  return {
    currency: raw.currency || "USDT-TRC20",
    network: raw.network || "nile",
    wallets: {
      collateral: {
        locked: collateralLocked,
        target: 0,
        deficit: 0,
      },
      working: {
        deposit: usdtDeposit,
        debt: debt,
        available: available,
      },
    },
    // прокинем legacy, чтобы если где-то ещё нужно — не ломалось
    usdt_deposit: raw.usdt_deposit,
    total_worked_amount: raw.total_worked_amount,
    is_deposit_unlocked: raw.is_deposit_unlocked,
    remaining_to_unlock: raw.remaining_to_unlock,
    available_for_withdrawal: raw.available_for_withdrawal,
    pending_deposits_amount: raw.pending_deposits_amount,
    pending_deposits_count: raw.pending_deposits_count,
  };
}

const WorkerHeader = ({ onToggleSidebar }) => {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const [balance, setBalance] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(user?.is_online ?? true);
  const profileRef = useRef(null);
  const showWorkerBalance = user?.role === "worker";

  const handleLogout = () => {
    dispatch(logout());
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    window.location.href = "/id/login";
  };

  useEffect(() => {
    if (!showWorkerBalance) {
      setBalance(null);
      return;
    }

    const token = localStorage.getItem("accessToken");
    // fetch("http://localhost:8000/api/v1/wallet/balance/", {
    fetch("https://calypso.gold/api/v1/wallet/balance/", {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    })
      .then(async (res) => {
        const data = await res.json();
        console.log(data,'bal')
        setBalance(data);
      })
      .catch(() => setBalance(normalizeBalance(null)));
  }, [showWorkerBalance]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleToggleOnline = async () => {
    const token = localStorage.getItem("accessToken");
    try {
      const res = await fetch(
        // `http://localhost:8000/api/v1/users/${user.id}/toggle-status/`,
        `https://calypso.gold/api/v1/users/${user.id}/toggle-status/`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action: isOnline ? "disable" : "enable" }),
        }
      );

      if (res.ok) setIsOnline(!isOnline);
      else console.error("Ошибка при изменении статуса пользователя");
    } catch (error) {
      console.error("Ошибка сети:", error);
    }
  };

  // const wallets = balance?.wallets;
  // console.log(wallets,'wal');
  
  return (
    <header className={classes.workerHeader}>
      <button className={classes.burger} onClick={onToggleSidebar}>
        {/* Simple Burger Icon */}
        <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
      <div className={classes.left}>
        {showWorkerBalance && (
          <div className={classes.balance}>
    {/* Залоговый депозит */}
<div className={classes.wallet}>
  <img src={walletIc} alt="" />
  <p>
    {Number(balance?.usdt_collateral ?? 0).toFixed(2)}
    <span>USDT (Залог)</span>
  </p>
</div>

{/* Рабочий депозит */}
<div className={classes.wallet}>
  <img src={walletIc} alt="" />
  <p>
    {Number(balance?.usdt_deposit ?? 0).toFixed(2)}
    <span>USDT (Депозит)</span>
  </p>
</div>

{/* Долг */}
<div className={classes.wallet}>
  <img src={walletIc} alt="" />
  <p>
    {Number(balance?.usdt_debt ?? 0).toFixed(2)}
    <span>USDT (Долг)</span>
  </p>
</div>

          </div>
        )}
      </div>

      <div className={classes.logo}>
        <img src={logopng} alt="Logo" />
      </div>

      <div className={classes.right} ref={profileRef}>
        {user?.role === "worker" && (
          <button
            className={`${classes.toggleBtn} ${
              isOnline ? classes.active : classes.inactive
            }`}
            onClick={handleToggleOnline}
            style={{ marginRight: 50 }}
          >
            {isOnline ? "Онлайн" : "Оффлайн"}
          </button>
        )}

        <div
          className={classes.profile}
          onClick={() => setMenuOpen((prev) => !prev)}
          style={{ cursor: "pointer" }}
        >
          <div className={classes.profile_info}>
            <p>{user?.email || "—"}</p>
            <p>{user?.full_name || "—"}</p>
          </div>
          <div className={classes.icon_arrow}>
            <img src={arrow} alt="Arrow" />
          </div>
        </div>

        {menuOpen && (
          <div className={classes.profile_menu}>
            {user.role === "worker" ? (
              <Link
                to="/trader/profile"
                className={classes.menu_item}
                onClick={() => setMenuOpen(false)}
              >
                Профиль
              </Link>
            ) : (
              ""
            )}

            <div className={classes.menu_item} onClick={handleLogout}>
              Выйти
            </div>
          </div>
        )}
      </div>
    </header>
  );
};

export default WorkerHeader;
