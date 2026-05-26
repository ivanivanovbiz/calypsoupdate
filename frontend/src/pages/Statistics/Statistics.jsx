import React, { useMemo, useState } from "react";
import classes from "./Statistics.module.scss";
import { PrimaryTitle } from "../../components/ui/typography";
import { PrimaryButton } from "../../components/ui";
import dollar from "../../assets/icons/dollarIcon.svg";
import stars from "../../assets/icons/StartsICon.svg";
import Blocknot from "../../assets/icons/BlockIcon.svg";
import Rec from "../../assets/icons/RecIcon.svg";
import { PrimaryChart } from "../../components/widgets";
import PrimaryTable from "../../components/widgets/PrimaryTable/PrimaryTable";
import exportIcon from "../../assets/icons/exportIcon.svg";
import rubicon from "../../assets/icons/rub-icon.png";
import { normalizePaymentDetails } from "@/helpers/paymentDetails";
// 🔌 API-хуки
import {
  useGetEmployeeSummaryQuery,
  useGetEmployeeIncomeSeriesQuery,
} from "@/api/analytics";
import { useGetPaymentRequestsQuery } from "../../api/payment";
import { statusLabelRu } from "@/utils/statusLabels";

/* ===== helpers ===== */
const toISO = (d) => d.toISOString().slice(0, 10);
const today = new Date();
const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

const money = (v) =>
  Number(v || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const statusColor = (s) => {
  const k = String(s || "").toLowerCase();
  if (["paid", "confirmed", "success", "completed"].includes(k)) return "#16a34a";
  if (["pending", "processing"].includes(k)) return "#f59e0b";
  if (["failed", "canceled", "rejected", "declined"].includes(k)) return "#ef4444";
  return "#9ca3af";
};

const pickBucket = (fromISO, toISO) => {
  const d1 = new Date(fromISO), d2 = new Date(toISO);
  const days = Math.max(1, Math.round((d2 - d1) / 86400000) + 1);
  if (days <= 31) return "day";
  if (days <= 180) return "week";
  return "month";
};

/** Базовый URL для скачивания Excel */
const API_BASE = "https://calypso.gold/api/v1/"; 
// const API_BASE = "http://localhost:8000/api/v1/"; 

const Statistics = () => {
  /* диапазон: текущий месяц */
  const [dateFrom, setDateFrom] = useState(toISO(firstDayOfMonth));
  const [dateTo, setDateTo] = useState(toISO(today));
  const bucket = pickBucket(dateFrom, dateTo);

  /* сотрудник: если нужно фиксированный userId — укажи его здесь */
  const [userId] = useState(undefined); // backend возьмёт request.user, если не задан

  /* ====== загрузка с бэка ====== */
  // KPI + by_status
  const { data: summary, isLoading: summaryLoading, refetch: refetchSummary } =
    useGetEmployeeSummaryQuery({ from: dateFrom, to: dateTo, userId });

  // график доходов за период
  const { data: seriesResp = { series: [] }, isLoading: seriesLoading, refetch: refetchSeries } =
    useGetEmployeeIncomeSeriesQuery({ from: dateFrom, to: dateTo, bucket, userId });

  // заявки для таблицы
  const {
    data: paymentsData,
    isLoading: paymentsLoading,
    isError: paymentsError,
    error: paymentsErrorObj,
    refetch: refetchPayments,
  } = useGetPaymentRequestsQuery(
    { date_from: dateFrom, date_to: dateTo },
    { refetchOnMountOrArgChange: true }
  );
console.log(paymentsData);

  /* ====== деривации ====== */
  // карточки KPI
  const turnover = summary?.turnover ?? 0;
  const income = summary?.income ?? 0;
  const deal = summary?.deal ?? 0;

  const stats = [
    {
      title: "Оборот",
      value: `${money(turnover)} RUB`,
      icon: <img src={rubicon} alt="Оборот" />,
      iconStyle: classes.orange,
    },
    {
      title: "Доход",
      value: `${money(income)} RUB`,
      icon: <img src={stars} alt="Доход" />,
      iconStyle: classes.green,
    },
    {
      title: "Сделки",
      value: `${money(deal)} RUB`,
      icon: <img src={Blocknot} alt="Сделки" />,
      iconStyle: classes.red,
    },
  ];

  // график доходов за месяц
  const chartData = useMemo(() => {
    const arr = seriesResp?.series || [];
    return arr.map((p) => ({
      day: (p.period || "").slice(0, 10),
      value: Number(p.total || 0),
    }));
  }, [seriesResp]);

  // строки таблицы из PaymentRequest
  const rows = useMemo(() => {
    const list = Array.isArray(paymentsData)
      ? paymentsData
      : paymentsData?.results || paymentsData?.items || [];

    return (list || []).map((p) => {
      const currency = p.currency || "KGS";
      const amountUSDT = p.rate ? Number(p.amount) / Number(p.rate || 1) : null;
      const details = normalizePaymentDetails(p.bank_details || p.bankDetails || null);

      return {
        status: p.status,
        amount: `${money(p.amount)} ${currency}`,
        amountUSDT: amountUSDT ? money(amountUSDT) : null,
        // для столбца "Реквизиты оплаты" в исходных колонках ждут phone/name,
        // но у нас BankDetails → показываем display_identifier/owner/bank
        payInfo: {
          full_name: details.receiverName || "",
          display_identifier: details.displayIdentifier || "",
          bank_name: details.bankName || "",
        },
        createdAt: p.created_at ? new Date(p.created_at).toLocaleString() : "",
        id: p.payment_id || p.id,
      };
    });
  }, [paymentsData]);

  /* ====== экспорт Excel (общая выгрузка аналитики) ====== */
  const [exporting, setExporting] = useState(false);
  const handleExport = async () => {
    try {
      setExporting(true);
      const token = localStorage.getItem("accessToken");
      const qs = new URLSearchParams({
        date_from: dateFrom,
        date_to: dateTo,
        bucket,
      }).toString();

      const endpoint = `${API_BASE.replace(/\/$/, "")}/admin/analytics/export.xlsx?${qs}`;
      const res = await fetch(endpoint, {
        method: "GET",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`Export failed: ${res.status} ${res.statusText} ${txt}`);
      }
      const blob = await res.blob();
      let filename = `analytics_${dateFrom}_${dateTo}.xlsx`;
      const cd = res.headers.get("Content-Disposition") || res.headers.get("content-disposition");
      if (cd) {
        const m = /filename\*?=(?:UTF-8''|")?([^\";]+)/i.exec(cd);
        if (m && m[1]) {
          try { filename = decodeURIComponent(m[1].replace(/['"]/g, "")); }
          catch { filename = m[1].replace(/['"]/g, ""); }
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = filename; document.body.appendChild(a); a.click();
      a.remove(); URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      alert("Не удалось скачать отчёт. Проверьте соединение/права доступа.");
    } finally {
      setExporting(false);
    }
  };

  const handleRefresh = async () => {
    await Promise.all([refetchSummary(), refetchSeries(), refetchPayments()]);
  };

  /* ====== колонки таблицы ====== */
  const columns = [
    {
      header: "Статус",
      accessor: "status",
      render: (val) => (
        <>
          <span
            title={statusLabelRu(val)}
            style={{
              backgroundColor: statusColor(val),
              borderRadius: "50%",
              width: 16,
              height: 16,
              display: "inline-block",
            }}
          />
          {statusLabelRu(val)}
        </>
      ),
    },
    {
      header: "Сумма заявки",
      accessor: "amount",
      render: (val, row) => (
        <>
          {val}
          {row.amountUSDT && (
            <>
              {" "}
              / <span>{row.amountUSDT} USDT</span>
            </>
          )}
        </>
      ),
    },
    {
      header: "Реквизиты оплаты",
      accessor: "payInfo",
      render: (info) => (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div
            style={{
              width: 25,
              height: 25,
              borderRadius: "50%",
              background: "#eee",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 14,
            }}
            aria-hidden
          >
            🏦
          </div>
          <div>
            <div>{info?.display_identifier || ""}</div>
            <div style={{ opacity: 0.8 }}>{info?.full_name || ""}</div>
            <div style={{ opacity: 0.7, fontSize: 12 }}>{info?.bank_name || ""}</div>
          </div>
        </div>
      ),
    },
    { header: "Дата создания", accessor: "created_at" },
    { header: "ID заявки", accessor: "id" },
  ];

  return (
    <div>
      <div className={classes.statistics_top}>
        <PrimaryTitle>Статистика</PrimaryTitle>

        <div className={classes.filters}>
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
          {/* <PrimaryButton onClick={handleRefresh}>Обновить статистику</PrimaryButton> */}
        </div>

        <PrimaryButton
          onClick={handleExport}
          style={{ opacity: exporting ? 0.7 : 1 }}
          disabled={exporting}
          title="Выгрузить сделки в Excel"
        >
          <img src={exportIcon} alt="Экспорт" />
          <span>{exporting ? "Выгрузка…" : "Выгрузить сделки"}</span>
        </PrimaryButton>
      </div>

      <div className={classes.container_stats}>
        {stats.map((stat, idx) => (
          <div key={idx} className={classes.card}>
            <div className={`${classes.iconWrapper} ${stat.iconStyle}`}>{stat.icon}</div>
            <div>
              <div className={classes.cardTitle}>{stat.title}</div>
              <div className={classes.cardValue}>{stat.value}</div>
            </div>
          </div>
        ))}
      </div>

      {/* График доходов за период */}
      <PrimaryChart title="График доходов за месяц" data={chartData} loading={seriesLoading} />

      <div className={classes.bottomCards}>
        <div className={classes.tabCard}>
          <img src={Rec} alt="Реквизиты" />
          <div>
            <div className={classes.cardTitle}>Реквизиты</div>
          </div>
        </div>
      </div>

      {/* Таблица заявок */}
      {paymentsLoading && <div style={{ marginTop: 12 }}>Загрузка заявок…</div>}
      {paymentsError && (
        <div style={{ marginTop: 12, color: "crimson" }}>
          Ошибка: {paymentsErrorObj?.data?.detail || paymentsErrorObj?.error || "неизвестная"}
        </div>
      )}
      {!paymentsLoading && !paymentsError && (
        <PrimaryTable columns={columns} rows={rows} />
      )}
    </div>
  );
};

export default Statistics;
