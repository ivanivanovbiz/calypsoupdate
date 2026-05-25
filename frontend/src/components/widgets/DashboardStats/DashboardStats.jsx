// src/components/widgets/DashboardStats/DashboardStats.jsx
import React from "react";
import StatCard from "./StatCard";
import styles from "./dashboardStats.module.scss";

/**
 * Пропсы:
 * - turnover, income, balance, deal: number
 * - loading?: boolean (опционально)
 */
const DashboardStats = ({
  turnover = 0,
  income = 0,
  balance = 0,
  deal = 0,
  loading = false,
}) => {
  // можно добавить форматирование валюты здесь, если нужно
  const safe = (v) => v
  console.log(safe(turnover), 'income');
  
  return (
    <div className={styles.stats}>
      <StatCard label="Оборот" value={safe(turnover)} type="turnover" loading={loading} />
      <StatCard label="Доход" value={safe(income)} type="income" loading={loading} />
      <StatCard label="Общий баланс" value={safe(balance)} type="balance" loading={loading} />
      <StatCard label="Сделка" value={safe(deal)} type="deal" loading={loading} />
    </div>
  );
};

export default DashboardStats;
