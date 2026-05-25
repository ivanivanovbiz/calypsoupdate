// src/pages/owner/Owner.jsx
import React, { useMemo, useState } from "react";
import classes from "./owner.module.scss";
import { PrimaryTitle } from "@/components/ui/typography";
import { DashboardStats, PrimaryChart, StatsCharts } from "@/components/widgets";
import { Button } from "antd";
import {
  useGetEmployeeSummaryQuery,
  useGetEmployeeIncomeSeriesQuery,
} from "@/api/analytics";

const toISO = (d) => d.toISOString().slice(0, 10);
const firstDayOfMonthISO = () => {
  const now = new Date();
  return toISO(new Date(now.getFullYear(), now.getMonth(), 1));
};
const todayISO = () => toISO(new Date());

const Owner = () => {
  const [dateFrom, setDateFrom] = useState(firstDayOfMonthISO());
  const [dateTo, setDateTo] = useState(todayISO());
  const bucket = "day";
  const [userId] = useState(undefined); // или конкретный ID сотрудника

  const { data: summary, isLoading: summaryLoading, refetch: refetchSummary } =
    useGetEmployeeSummaryQuery({ from: dateFrom, to: dateTo, userId });

  const { data: incomeSeries = { series: [] }, isLoading: incomeLoading, refetch: refetchSeries } =
    useGetEmployeeIncomeSeriesQuery({ from: dateFrom, to: dateTo, bucket, userId });

  console.log(summary);
  console.log(incomeSeries);

  const incomeChartData = useMemo(() => {
    const arr = incomeSeries?.series || [];
    return arr.map((p) => ({
      day: (p.period || "").slice(0, 10),
      value: Number(p.total || 0),
    }));
  }, [incomeSeries]);

  // значения для DashboardStats
  const turnover = summary?.turnover ?? 0;
  const income = summary?.income ?? 0;
  const balance = summary?.balance ?? 0;
  const deal = summary?.deal ?? 0;

  const byStatus = summary?.requests?.by_status || [];
  const labels = byStatus.map((s) => s.status ?? "unknown");
  const requestCounts = byStatus.map((s) => Number(s.count || 0));
  const requestSums = byStatus.map((s) => Number(s.amount || 0));



  const handleRefresh = async () => {
    await Promise.all([refetchSummary(), refetchSeries()]);
  };

  return (
    <div className={classes.owner}>
      <PrimaryTitle>Главная</PrimaryTitle>
      <div className={classes.dateRange}>
        <input
          type="date"
          value={dateFrom}
          max={dateTo}
          onChange={(e) => setDateFrom(e.target.value)}
          className={classes.dateInput}
        />
        <span>—</span>
        <input
          type="date"
          value={dateTo}
          min={dateFrom}
          onChange={(e) => setDateTo(e.target.value)}
          className={classes.dateInput}
        />
        <Button className={classes.refreshBtn} onClick={handleRefresh}>
          Обновить
        </Button>
      </div>

      {/* ТЕПЕРЬ передаем реальные данные */}
      <DashboardStats
        turnover={turnover}
        income={income}
        balance={balance}
        deal={deal}
        loading={summaryLoading}
      />

      {/* выбор периода и обновление */}

      <PrimaryChart title="График доходов за месяц" data={incomeChartData} loading={incomeLoading} />

      <StatsCharts
        labels={labels}
        requestCounts={requestCounts}
        requestSums={requestSums}
        onRefresh={handleRefresh}
      />
    </div>
  );
};

export default Owner;
