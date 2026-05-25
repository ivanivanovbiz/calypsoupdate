import React, { useMemo, useState } from "react";
import classes from "./analytics.module.scss";

import { PrimaryTitle, BlockTitle } from "../../../components/ui/typography";
import { PrimaryButton } from "../../../components/ui";
import exportIcon from "../../../assets/icons/exportIcon.svg";

import {
  useGetRevenueSeriesQuery,
  useGetEmployeesIncomeQuery,
  useGetApplicationsByStatusQuery,
  useGetAppealsByStatusQuery,
  useGetDashboardSummaryQuery,
} from "@/api/analytics"; // <— актуализируй путь при необходимости

/* ===== Chart.js / react-chartjs-2 ===== */
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  TimeScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import { Line, Bar, Doughnut } from "react-chartjs-2";

// регистрируем элементы и скейлы, иначе графики не нарисуются
ChartJS.register(
  CategoryScale,
  LinearScale,
  TimeScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler
);

/* ===== Хелперы ===== */
const toISO = (d) => d.toISOString().slice(0, 10);
const today = new Date();
const weekAgo = new Date(today); weekAgo.setDate(today.getDate() - 6);

function pickBucket(fromISO, toISO) {
  const d1 = new Date(fromISO);
  const d2 = new Date(toISO);
  const diffDays = Math.max(1, Math.round((d2 - d1) / 86400000) + 1);
  if (diffDays <= 31) return "day";
  if (diffDays <= 180) return "week";
  return "month";
}

/** Базовый URL API для скачивания файлов.
 *  Порядок приоритетов:
 *  1) Vite: import.meta.env.VITE_API_BASE_URL
 *  2) CRA:  process.env.REACT_APP_API_BASE_URL
 *  3) относительный '/api/v1/' (если есть прокси)
 */
const API_BASE = "https://calypso.gold/api/v1/";
// const API_BASE = "http://localhost:8000/api/v1/";

/* ===== Простая карточка под график (кастомизируемая) ===== */
function ChartCard({ title, loading, children, extra }) {
  return (
    <div className={classes.chartCard}>
      <div className={classes.chartHeader}>
        <div className={classes.chartTitle}>{title}</div>
        {extra}
      </div>
      <div className={classes.chartBody}>
        {loading ? <div className={classes.chartSkeleton}>Загрузка…</div> : children}
      </div>
    </div>
  );
}

/* ===== Адаптеры данных -> Chart.js datasets ===== */
// Линейный (доход компании по периодам)
function useLineDataset(data, label = "Доход") {
  return useMemo(() => {
    // data: [{ day: 'YYYY-MM-DD', value: number }]
    const labels = data.map((d) => d.day);
    const values = data.map((d) => d.value);

    return {
      labels,
      datasets: [
        {
          label,
          data: values,
          tension: 0.35,
          fill: true,
          borderWidth: 2,
          pointRadius: 3,
        },
      ],
    };
  }, [data, label]);
}

// Барчарт (категории/значения)
function useBarDataset(data, label = "Значение") {
  return useMemo(() => {
    // data: [{ day: 'Категория', value: number }]
    const labels = data.map((d) => d.day);
    const values = data.map((d) => d.value);

    return {
      labels,
      datasets: [
        {
          label,
          data: values,
          borderWidth: 1,
        },
      ],
    };
  }, [data, label]);
}

// Донат (например, одна метрика — рисуем как пончиковую диаграмму)
function useDoughnutDataset(data) {
  return useMemo(() => {
    // data: [{ day: 'Всего', value: number }]
    const labels = data.map((d) => d.day);
    const values = data.map((d) => d.value);

    // если значение 0 — рисуем пустым
    return {
      labels,
      datasets: [
        {
          data: values.length ? values : [0],
          borderWidth: 1,
        },
      ],
    };
  }, [data]);
}

/* ===== Опции для графиков ===== */
const lineOptions = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: "index", intersect: false },
  plugins: {
    legend: { display: true, position: "top" },
    tooltip: { enabled: true },
  },
  scales: {
    x: { grid: { display: false } },
    y: { beginAtZero: true, ticks: { precision: 0 } },
  },
};

const barOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: { enabled: true },
  },
  scales: {
    x: { grid: { display: false } },
    y: { beginAtZero: true, ticks: { precision: 0 } },
  },
};

const barHorizontalOptions = {
  ...barOptions,
  indexAxis: "y",
};

const doughnutOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: true, position: "bottom" },
    tooltip: { enabled: true },
  },
  cutout: "70%",
};

export default function Analytics() {
  /* диапазон дат */
  const [dateFrom, setDateFrom] = useState(toISO(weekAgo));
  const [dateTo,   setDateTo]   = useState(toISO(today));
  const bucket = pickBucket(dateFrom, dateTo);

  /* состояние экспорта */
  const [exporting, setExporting] = useState(false);

  /* запросы к НОВОМУ бэку */
  const { data: revenue = { series: [], total: 0 }, isLoading: revenueLoading } =
    useGetRevenueSeriesQuery({ from: dateFrom, to: dateTo, bucket });

  const { data: employeesIncome = { items: [], total: 0 }, isLoading: empLoading } =
    useGetEmployeesIncomeQuery({ from: dateFrom, to: dateTo, limit: 100 });

  const { data: appsByStatus = [], isLoading: appsLoading } =
    useGetApplicationsByStatusQuery({ from: dateFrom, to: dateTo });

  const { data: appealsByStatus = [], isLoading: appealsLoading } =
    useGetAppealsByStatusQuery({ from: dateFrom, to: dateTo });

  const { data: summary = { total_revenue: 0 }, isLoading: summaryLoading } =
    useGetDashboardSummaryQuery({ from: dateFrom, to: dateTo });

  /* трансформации */
  const incomeChart = (revenue.series || []).map((p) => ({
    day: (p.period || "").slice(0, 10),   // "YYYY-MM-DD"
    value: Number(p.total || 0),
  }));

  const employees = employeesIncome.items || [];
  const employeeIncomeChart = employees.map((e) => ({
    day: e.full_name || `ID ${e.user_id}`,
    value: Number(e.total || 0),
  }));

  const totalRequestsChart = (appsByStatus || []).map((s) => ({
    day: s.status ?? "unknown",
    value: Number(s.count || 0),
  }));

  const appealsChart = (appealsByStatus || []).map((s) => ({
    day: s.status ?? "unknown",
    value: Number(s.count || 0),
  }));

  const companyIncome = Number(summary?.total_revenue || 0);
  const companyIncomeChart = [{ day: "Всего", value: companyIncome }];

  const anyLoading =
    revenueLoading || empLoading || appsLoading || appealsLoading || summaryLoading;

  /* datasets */
  const revenueDS   = useLineDataset(incomeChart, "Доход");
  const empIncomeDS = useBarDataset(employeeIncomeChart, "Доход сотрудника");
  const appsDS      = useBarDataset(totalRequestsChart, "Заявок");
  const appealsDS   = useBarDataset(appealsChart, "Апелляций");
  const companyDS   = useDoughnutDataset(companyIncomeChart);

  /* ====== Кнопка «Экспорт» -> скачивание Excel ====== */
  const handleExport = async () => {
    try {
      setExporting(true);
      const token = localStorage.getItem("accessToken");
      const qs = new URLSearchParams({
        date_from: dateFrom,
        date_to: dateTo,
        bucket,
      }).toString();

      const res = await fetch(`${API_BASE}analytics/admin/export.xlsx?${qs}`, {
        method: "GET",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          // Accept: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        },
      });

      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`Export failed: ${res.status} ${res.statusText} ${txt}`);
      }

      const blob = await res.blob();

      // Имя из Content-Disposition (если пришло), иначе дефолт
      let filename = `analytics_${dateFrom}_${dateTo}.xlsx`;
      const cd = res.headers.get("Content-Disposition") || res.headers.get("content-disposition");
      if (cd) {
        const m = /filename\*?=(?:UTF-8''|")?([^\";]+)/i.exec(cd);
        if (m && m[1]) {
          try {
            filename = decodeURIComponent(m[1].replace(/['"]/g, ""));
          } catch {
            filename = m[1].replace(/['"]/g, "");
          }
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      alert("Не удалось скачать отчёт. Проверьте соединение/права доступа.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className={classes.analytics}>
      <div className={classes.analytics_header}>
        <PrimaryTitle>Аналитика</PrimaryTitle>

        {/* выбор периода */}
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
        </div>

        <PrimaryButton
          className={classes.yellowBtn}
          type="yellow"
          style={{ width: 170, opacity: exporting ? 0.7 : 1 }}
          onClick={handleExport}
          disabled={exporting}
          title="Скачать Excel-отчёт"
        >
          <img src={exportIcon} alt="" style={{ marginRight: 8, opacity: exporting ? 0.6 : 1 }} />
          <span className={classes.exportText}>{exporting ? "Экспорт…" : "Экспорт"}</span>
        </PrimaryButton>
      </div>

      <div className={classes.content}>
        <ChartCard title={`График доходов компании (${bucket})`} loading={revenueLoading}>
          <div style={{ height: 320 }}>
            <Line data={revenueDS} options={lineOptions} />
          </div>
        </ChartCard>

        <BlockTitle>Аналитика сотрудников</BlockTitle>

        <ChartCard title="Общее число заявок (по статусам)" loading={appsLoading}>
          <div style={{ height: 300 }}>
            <Bar data={appsDS} options={barOptions} />
          </div>
        </ChartCard>

        <ChartCard title="Апелляции (по статусам)" loading={appealsLoading}>
          <div style={{ height: 300 }}>
            <Bar data={appealsDS} options={barOptions} />
          </div>
        </ChartCard>

        <ChartCard
          title="Доход компании (сумма за период)"
          loading={summaryLoading}
          extra={<div className={classes.kpiText}>{companyIncome.toLocaleString()}</div>}
        >
          <div style={{ height: 260 }}>
            <Doughnut data={companyDS} options={doughnutOptions} />
          </div>
        </ChartCard>

        <ChartCard title="Доход сотрудника (топ)" loading={empLoading}>
          <div style={{ height: Math.max(260, employeeIncomeChart.length * 28) }}>
            {/* горизонтальный бар, если сотрудников много — динамически увеличим высоту */}
            <Bar data={empIncomeDS} options={barHorizontalOptions} />
          </div>
        </ChartCard>
      </div>

      {anyLoading && (
        <div style={{ opacity: 0.6, fontSize: 12, marginTop: 8 }}>Загружаем данные…</div>
      )}
    </div>
  );
}
