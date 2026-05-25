/*  WorkerSideBar.jsx  */
import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { Menu } from "../index";
import classes from "./workerSideBar.module.scss";

import usdt   from "@/assets/icons/usdt.svg";
import russia from "@/assets/icons/russia.svg";
import { getMenuByRole } from "../../../menuConfig";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/";
const ratesUrl = (provider) => `${API_BASE_URL.replace(/\/$/, "")}/v1/rates/?provider=${provider}`;

const WorkerSideBar = ({ mobileOpen }) => {
  const user = useSelector((s) => s.auth.user);

  // --- collapsed (persist) ---
  const [collapsed, setCollapsed] = useState(() => {
    try {
      const raw = localStorage.getItem("worker_sidebar_collapsed");
      return raw ? JSON.parse(raw) : false;
    } catch {
      return false;
    }
  });
  const toggleCollapsed = () => setCollapsed(v => !v);
  useEffect(() => {
    localStorage.setItem("worker_sidebar_collapsed", JSON.stringify(collapsed));
  }, [collapsed]);

  /* --- курс USDT/RUB --- */
  const [rates, setRates] = useState({ red: null, green: null });
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      fetch(ratesUrl("rapirared")).then((r) => r.json()),
      fetch(ratesUrl("rapiragreen")).then((r) => r.json()),
    ])
      .then(([red, green]) => {
        if (cancelled) return;
        if (red?.rate && green?.rate) {
          setRates({
            red: Number(red.rate).toFixed(2),
            green: Number(green.rate).toFixed(2),
          });
          setError(false);
        } else {
          setError(true);
        }
      })
      .catch(() => !cancelled && setError(true));
    return () => { cancelled = true; };
  }, []);

  const menu_items = getMenuByRole(user);

  return (
    <aside
      className={`${classes.workerSideBar} ${collapsed ? classes.collapsed : ""} ${mobileOpen ? classes.showMobile : ""}`}
    >
      {/* Кнопка свернуть/развернуть */}
      <button
        type="button"
        className={classes.collapseBtn}
        onClick={toggleCollapsed}
        aria-label={collapsed ? "Развернуть сайдбар" : "Свернуть сайдбар"}
        aria-expanded={!collapsed}
        aria-controls="worker-sidebar-nav"
        title={collapsed ? "Развернуть" : "Свернуть"}
      >
        {/* SVG стрелка */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16" height="16" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: collapsed ? "rotate(180deg)" : "rotate(0deg)", transition: "transform .2s ease" }}
        >
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>

      <Menu items={menu_items} collapsed={collapsed} />

      <div className={classes.balance}>
        <div className={classes.usdt} title="USDT">
          <img src={usdt} alt="USDT" />
          {!collapsed && <span>1,00&nbsp;USDT</span>}
        </div>
        <div className={classes.rub} title="RUB">
          <img src={russia} alt="RUB" />
          {!collapsed && (
            <div className={classes.rateStack}>
              {rates.red && rates.green ? (
                <>
                  <span className={classes.rateRed}>Rapira Red&nbsp;{rates.red}&nbsp;₽</span>
                  <span className={classes.rateGreen}>Rapira Green&nbsp;{rates.green}&nbsp;₽</span>
                </>
              ) : error ? (
                <span style={{ color: "red" }}>—</span>
              ) : (
                <span>…</span>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};

export default WorkerSideBar;
