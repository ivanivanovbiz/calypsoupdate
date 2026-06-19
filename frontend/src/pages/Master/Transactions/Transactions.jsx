import React, { useEffect, useMemo, useState } from "react";
import { Button, Dropdown, Form, InputNumber, Modal, Select, Switch, Table, message } from "antd";
import { MoreOutlined } from "@ant-design/icons";
import { PrimaryTitle } from "@/components/ui/typography";
import PrimaryTable from "@/components/widgets/PrimaryTable/PrimaryTable";
import {
  useGetAllTransactionsQuery,
  useResendTransactionCallbackMutation,
  useUpdateTransactionMutation,
} from "@/api/transactions";
import { makeStatusOption, statusLabelRu } from "@/utils/statusLabels";
import { normalizePaymentDetails } from "@/helpers/paymentDetails";
import styles from "./Transactions.module.scss";

const SOURCE_OPTIONS = [
  { value: "", label: "Все источники" },
  { value: "fiat_transaction", label: "Fiat transactions" },
  { value: "crypto_transaction", label: "Crypto transactions" },
  { value: "withdrawal", label: "Withdrawals" },
  { value: "usdt_transaction_request", label: "USDT requests" },
  { value: "deposit", label: "Deposits" },
  { value: "payment_request", label: "Payment requests" },
  { value: "merchant_payout", label: "Merchant payouts" },
  { value: "partner_transaction", label: "Partner transactions" },
];

const STATUS_OPTIONS = [
  "",
  "pending",
  "checking",
  "processing",
  "confirmed",
  "completed",
  "success",
  "paid",
  "expired",
  "rejected",
  "failed",
  "canceled",
  "dispute",
].map(makeStatusOption);

const EDIT_STATUS_OPTIONS = [
  { value: "pending", label: "В процессе" },
  { value: "checking", label: "На проверке" },
  { value: "paid", label: "Успешно" },
  { value: "expired", label: "Истек срок" },
  { value: "rejected", label: "Отменен" },
  { value: "dispute", label: "Спор" },
];

const normalizeEditStatus = (status) => {
  const normalized = String(status || "").trim().toLowerCase();
  if (["confirmed", "completed", "success", "approved", "finished"].includes(normalized)) return "paid";
  if (["checking", "in_check"].includes(normalized)) return "checking";
  if (["created", "new", "process", "processing"].includes(normalized)) return "pending";
  if (["canceled", "cancelled", "declined", "fail", "failed"].includes(normalized)) return "rejected";
  return normalized || "pending";
};

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/";
const RATE_PROVIDER_OPTIONS = [
  { value: "rapira", label: "Rapira" },
  { value: "rapirared", label: "Rapira Red" },
  { value: "rapiragreen", label: "Rapira Green" },
  { value: "bybit", label: "Bybit" },
  { value: "hybrid", label: "Hybrid" },
];

const sourceLabels = SOURCE_OPTIONS.reduce((acc, item) => {
  if (item.value) acc[item.value] = item.label;
  return acc;
}, {});

const getValueByPath = (row, path) => {
  if (!row || !path) return undefined;
  return String(path)
    .split(".")
    .reduce((acc, key) => (acc === undefined || acc === null ? undefined : acc[key]), row);
};

const getFirst = (row, keys, fallback = "") => {
  for (const key of keys) {
    const value = getValueByPath(row, key);
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return fallback;
};

const getNestedName = (value) => {
  if (!value) return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  return (
    value.display_name ||
    value.name ||
    value.full_name ||
    value.username ||
    value.email ||
    value.title ||
    value.label ||
    value.id ||
    ""
  );
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
};

const formatMetric = (value, suffix = "USDT") => {
  if (value === undefined || value === null || value === "") return "—";
  const num = Number(value);
  if (!Number.isNaN(num)) {
    return `${num.toFixed(2)}${suffix ? ` ${suffix}` : ""}`;
  }
  return `${value}${suffix ? ` ${suffix}` : ""}`;
};

const formatPercent = (value) => {
  if (value === undefined || value === null || value === "") return "—";
  const num = Number(value);
  if (!Number.isNaN(num)) {
    return `${num.toFixed(2)}%`;
  }
  return `${value}%`;
};

const formatRateValue = (value) => {
  if (value === undefined || value === null || value === "") return "—";
  const num = Number(value);
  if (!Number.isNaN(num)) {
    return num.toFixed(2);
  }
  return String(value);
};

const copyToClipboard = async (value) => {
  if (!value) return;
  const text = String(value);
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.left = "-9999px";
      textarea.style.top = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(textarea);
      if (!copied) throw new Error("copy failed");
    }
    message.success("ID скопирован");
  } catch (error) {
    message.error("Не удалось скопировать ID");
  }
};

const shortenId = (value, max = 10) => {
  const text = String(value || "");
  return text.length > max ? `${text.slice(0, max)}...` : text;
};

const CopyableText = ({ value, label, small = false }) => {
  if (!value) return null;
  const full = String(value);
  const visible = label ?? shortenId(full);
  return (
    <button
      type="button"
      className={`${styles.copyIdButton} ${small ? styles.copyIdButtonSmall : ""}`}
      title={full}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        copyToClipboard(value);
      }}
    >
      {visible}
    </button>
  );
};

const renderEntityCell = (primary, secondary = "", copyValue = "") => (
  <div className={styles.detailCell}>
    <span>{primary || "—"}</span>
    {secondary ? (
      copyValue ? (
        <CopyableText value={copyValue} label={String(secondary).replace(String(copyValue), shortenId(copyValue))} small />
      ) : (
        <small>{secondary}</small>
      )
    ) : null}
  </div>
);

const formatAmount = (_, row) => {
  const amount = getFirst(row, ["amount", "sum", "total", "value", "fiat_amount"], "—");
  const currency = getFirst(row, ["currency", "fiat_currency", "asset", "coin"], "");
  const usdt = getFirst(row, ["amount_usdt", "usdt_amount", "amount_in_usdt"], "");

  return (
    <div className={styles.amountCell}>
      <span>{`${amount}${currency ? ` ${currency}` : ""}`}</span>
      {usdt !== "" && <small>{`${usdt} USDT`}</small>}
    </div>
  );
};

const statusClassByValue = (status) => {
  const normalized = String(status || "").toLowerCase();
  if (["confirmed", "completed", "success", "paid", "approved"].includes(normalized)) {
    return styles.statusSuccess;
  }
  if (["pending", "checking", "created", "new", "processing"].includes(normalized)) {
    return styles.statusPending;
  }
  if (["rejected", "failed", "canceled", "cancelled", "declined"].includes(normalized)) {
    return styles.statusDanger;
  }
  return styles.statusDefault;
};

const TransactionsMaster = () => {
  const [filters, setFilters] = useState({
    source: "",
    status: "",
    date_from: "",
    date_to: "",
    transaction_id: "",
    merchant_id: "",
    provider_id: "",
    only_invoice: false,
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
  const [form] = Form.useForm();
  const [updateTransaction, { isLoading: isUpdating }] = useUpdateTransactionMutation();
  const [resendCallback, { isLoading: isSendingCallback }] = useResendTransactionCallbackMutation();

  const queryParams = useMemo(() => {
    const params = { page, page_size: pageSize };
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params[key] = value === true ? "true" : value;
    });
    return params;
  }, [filters, page, pageSize]);

  const { data, isLoading, isFetching, isError, error } = useGetAllTransactionsQuery(queryParams);

  const rows = data?.results || [];
  const totalCount = data?.count || 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const resetFilters = () => {
    setFilters({
      source: "",
      status: "",
      date_from: "",
      date_to: "",
      transaction_id: "",
      merchant_id: "",
      provider_id: "",
      only_invoice: false,
    });
    setPage(1);
  };

  const openTransactionModal = (row) => {
    setSelectedTransaction(row);
    setIsTransactionModalOpen(true);
  };

  useEffect(() => {
    if (!selectedTransaction || !isTransactionModalOpen) return;
    form.setFieldsValue({
      amount: selectedTransaction.amount,
      rate: selectedTransaction.rate,
      merchant_fee_pct: selectedTransaction.merchant_fee_pct_snapshot || selectedTransaction.merchant_fee_pct,
      partner_fee_pct: selectedTransaction.partner_fee_pct_snapshot || selectedTransaction.partner_fee_pct,
      status: normalizeEditStatus(selectedTransaction.status),
      partner_status: normalizeEditStatus(selectedTransaction.status),
    });
  }, [selectedTransaction, isTransactionModalOpen, form]);

  const handleSaveTransaction = async () => {
    const values = await form.validateFields();
    await updateTransaction({
      paymentId: selectedTransaction.payment_request_id,
      ...values,
    }).unwrap();
    message.success("Транзакция обновлена");
    setIsTransactionModalOpen(false);
  };

  const handleRateProviderChange = async (provider) => {
    try {
      const response = await fetch(`${API_BASE_URL.replace(/\/$/, "")}/v1/rates/?provider=${provider}`);
      const data = await response.json();
      if (!response.ok || !data?.rate) {
        throw new Error(data?.error || "Курс не найден");
      }
      form.setFieldValue("rate", Number(data.rate));
      message.success(`Курс ${provider} подставлен`);
    } catch (err) {
      message.error(err?.message || "Не удалось получить курс");
    }
  };

  const handleResendCallback = async () => {
    await resendCallback({ paymentId: selectedTransaction.payment_request_id }).unwrap();
    message.success("Callback отправлен");
  };

  const columns = [
    {
      header: "Статус",
      accessor: "status",
      render: (status) => (
        <span className={`${styles.statusBadge} ${statusClassByValue(status)}`}>
          {statusLabelRu(status)}
        </span>
      ),
    },
    {
      header: "ID транзакции мерча",
      accessor: "merchant_order_id",
      render: (_, row) => {
        const merchantOrderId = getFirst(row, ["merchant_order_id", "payment_request.merchant_order_id"], "");
        return merchantOrderId ? <CopyableText value={merchantOrderId} label={merchantOrderId} /> : "—";
      },
    },
    {
      header: "ID Calypso",
      accessor: "payment_request_id",
      render: (_, row) => {
        const id = getFirst(row, ["payment_request_id", "payment_request.id", "payment_id"], "");
        return id ? <CopyableText value={id} label={id} /> : "—";
      },
    },
    {
      header: "Сумма",
      accessor: "amount",
      render: formatAmount,
    },
    {
      header: "Мерчант",
      accessor: "merchant_name",
      render: (_, row) => {
        const value = getFirst(row, ["merchant", "payment_request.merchant", "merchant_name"], "");
        const name =
          getNestedName(value) ||
          getFirst(row, ["merchant_name", "payment_request.merchant_name"], "");
        const merchantId = getFirst(
          row,
          ["merchant_id", "merchant.merchant_id", "merchant.id", "payment_request.merchant_id"],
          ""
        );
        return renderEntityCell(name, merchantId ? `ID: ${merchantId}` : "", merchantId);
      },
    },
    {
      header: "Сотрудник",
      accessor: "worker_name",
      render: (_, row) => {
        const value = getFirst(row, ["worker"], "");
        const name = getNestedName(value) || getFirst(row, ["worker_name"], "");
        const workerId = getFirst(row, ["worker.id", "worker_id"], "");
        return renderEntityCell(name, workerId ? `ID: ${workerId}` : "");
      },
    },
    {
      header: "Провайдер",
      accessor: "partner_name",
      render: (_, row) => {
        const value = getFirst(row, ["partner"], "");
        const name = getNestedName(value) || getFirst(row, ["partner_name"], "");
        const partnerId = getFirst(row, ["partner.id", "partner_id"], "");
        return renderEntityCell(name, partnerId ? `ID: ${partnerId}` : "", partnerId);
      },
    },
    {
      header: "Детали",
      accessor: "details",
      render: (_, row) => {
        const methodValue = getFirst(
          row,
          ["method", "payment_request.method", "partner_method", "partner_method_name", "method_name"],
          ""
        );
        const method = getNestedName(methodValue) || getFirst(row, ["partner_method_name", "method_name"], "");
        const externalId = getFirst(row, ["external_payment_id", "external_id"], "");

        return (
          <div className={styles.detailCell}>
            <span>{method || "—"}</span>
            {externalId ? <CopyableText value={externalId} label={`ID провайдера: ${shortenId(externalId)}`} small /> : null}
          </div>
        );
      },
    },
    {
      header: "Курс/Курс провайдера",
      accessor: "rate",
      render: (_, row) => {
        const merchantRate = getFirst(row, ["rate", "exchange_rate"], "");
        const providerRate = getFirst(
          row,
          ["provider_rate", "partner_rate", "external_bank_details.provider_rate", "external_bank_details.rate", "external_bank_details.exchange_rate"],
          ""
        );
        return `${formatRateValue(merchantRate)}/${formatRateValue(providerRate)}`;
      },
    },
    {
      header: "Мерч. прибыль",
      accessor: "merchant_profit_usdt",
      render: (_, row) => formatMetric(row.merchant_profit_usdt),
    },
    {
      header: "Прибыль пров.",
      accessor: "partner_profit_usdt",
      render: (_, row) => formatMetric(row.partner_profit_usdt),
    },
    {
      header: "Наша прибыль",
      accessor: "platform_profit_usdt",
      render: (_, row) => formatMetric(row.platform_profit_usdt),
    },
    {
      header: "Проценты",
      accessor: "percent_snapshot",
      render: (_, row) => (
        <div className={styles.detailCell}>
          <span>{`Worker: ${formatPercent(row.worker_percent)}`}</span>
          <small>{`Merchant fee: ${formatPercent(row.merchant_fee_pct)}`}</small>
          <small>{`Partner fee: ${formatPercent(row.partner_fee_pct)}`}</small>
        </div>
      ),
    },
    {
      header: "Источник",
      accessor: "source",
      render: (source) => sourceLabels[source] || source || "—",
    },
    {
      header: "Реквизиты",
      accessor: "requisites",
      render: (_, row) => {
        const details = normalizePaymentDetails(
          getFirst(row, ["external_bank_details", "bank_details"], null)
        );
        return (
          <div className={styles.detailCell}>
            <span>{details.receiverName || "—"}</span>
            <small>{details.displayIdentifier || "—"}</small>
            {details.bankName ? <small>{details.bankName}</small> : null}
          </div>
        );
      },
    },
    {
      header: "Создано",
      accessor: "created_at",
      render: (_, row) => formatDate(getFirst(row, ["created_at", "created", "date", "timestamp"], "")),
    },
    {
      header: "Обновлено",
      accessor: "updated_at",
      render: (_, row) => formatDate(getFirst(row, ["updated_at", "confirmed_at", "completed_at"], "")),
    },
    {
      header: "Действия",
      accessor: "actions",
      render: (_, row) => (
        <Dropdown
          trigger={["click"]}
          menu={{
            items: [{ key: "edit", label: "Настроить транзакцию" }],
            onClick: ({ domEvent }) => {
              domEvent.stopPropagation();
              openTransactionModal(row);
            },
          }}
        >
          <Button type="text" icon={<MoreOutlined />} onClick={(event) => event.stopPropagation()} />
        </Dropdown>
      ),
    },
  ];

  const cascadeColumns = [
    {
      title: "Дата",
      dataIndex: "created_at",
      render: formatDate,
    },
    {
      title: "Провайдер / метод",
      render: (_, row) => renderEntityCell(row.provider_name || "—", row.method_name || ""),
    },
    {
      title: "Статус",
      dataIndex: "status",
      render: (status) => <span className={`${styles.statusBadge} ${statusClassByValue(status)}`}>{statusLabelRu(status)}</span>,
    },
    {
      title: "Длительность",
      dataIndex: "duration_ms",
      render: (value) => (value || value === 0 ? `${value} мс` : "—"),
    },
    {
      title: "Ошибка",
      dataIndex: "error",
      render: (value, row) => value || (row.http_status ? `HTTP ${row.http_status}` : "—"),
    },
    {
      title: "External ID",
      dataIndex: "external_payment_id",
      render: (value) => value || "—",
    },
  ];

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <PrimaryTitle>Все транзакции</PrimaryTitle>
        <div className={styles.summary}>
          {isFetching ? "Обновление..." : `Всего: ${totalCount}`}
        </div>
      </div>

      <div className={styles.filters}>
        <select
          className={styles.control}
          value={filters.source}
          onChange={(event) => handleFilterChange("source", event.target.value)}
        >
          {SOURCE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <select
          className={styles.control}
          value={filters.status}
          onChange={(event) => handleFilterChange("status", event.target.value)}
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <input
          className={styles.control}
          type="date"
          value={filters.date_from}
          onChange={(event) => handleFilterChange("date_from", event.target.value)}
        />

        <input
          className={styles.control}
          type="date"
          value={filters.date_to}
          onChange={(event) => handleFilterChange("date_to", event.target.value)}
        />

        <select
          className={styles.control}
          value={pageSize}
          onChange={(event) => {
            setPageSize(Number(event.target.value));
            setPage(1);
          }}
        >
          {PAGE_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>
              {size} строк
            </option>
          ))}
        </select>

        <input
          className={styles.control}
          type="search"
          value={filters.transaction_id}
          placeholder="Поиск по ID транзакции"
          onChange={(event) => handleFilterChange("transaction_id", event.target.value)}
        />

        <input
          className={styles.control}
          type="search"
          value={filters.merchant_id}
          placeholder="Поиск по ID транзакции мерча"
          onChange={(event) => handleFilterChange("merchant_id", event.target.value)}
        />

        <input
          className={styles.control}
          type="search"
          value={filters.provider_id}
          placeholder="Поиск по ID провайдера"
          onChange={(event) => handleFilterChange("provider_id", event.target.value)}
        />

        <label className={styles.switchControl}>
          <Switch
            size="small"
            checked={filters.only_invoice}
            onChange={(checked) => handleFilterChange("only_invoice", checked)}
          />
          <span>Только с инвойсом</span>
        </label>

        <button className={styles.resetButton} type="button" onClick={resetFilters}>
          Сбросить
        </button>
      </div>

      {isLoading && <div className={styles.state}>Загрузка транзакций...</div>}

      {isError && (
        <div className={styles.error}>
          Ошибка загрузки: {error?.data?.detail || error?.message || JSON.stringify(error)}
        </div>
      )}

      {!isLoading && !isError && (
        <>
          <div className={styles.compactTable}>
            <PrimaryTable columns={columns} rows={rows} enableFilter={false} enablePagination={false} />
          </div>

          <div className={styles.pagination}>
            <button type="button" disabled={page === 1} onClick={() => setPage((prev) => prev - 1)}>
              Назад
            </button>
            <span>
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((prev) => prev + 1)}
            >
              Вперёд
            </button>
          </div>
        </>
      )}

      <Modal
        open={isTransactionModalOpen}
        title="Настройка транзакции"
        onCancel={() => setIsTransactionModalOpen(false)}
        onOk={handleSaveTransaction}
        okText="Сохранить"
        cancelText="Отмена"
        confirmLoading={isUpdating}
        width={980}
      >
        <Form form={form} layout="vertical">
          <div className={styles.modalGrid}>
            <Form.Item name="amount" label="Сумма" rules={[{ required: true }]}>
              <InputNumber min={0} step="0.01" style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item name="rate" label="Курс" rules={[{ required: true }]}>
              <InputNumber min={0} step="0.0001" style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item label="Подставить курс">
              <Select
                placeholder="Выберите источник"
                options={RATE_PROVIDER_OPTIONS}
                onChange={handleRateProviderChange}
              />
            </Form.Item>
            <Form.Item name="merchant_fee_pct" label="Комиссия мерча %">
              <InputNumber min={0} max={100} step="0.01" style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item name="partner_fee_pct" label="Комиссия провайдера %">
              <InputNumber min={0} max={100} step="0.01" style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item name="status" label="Статус платежа">
              <Select options={EDIT_STATUS_OPTIONS} />
            </Form.Item>
          </div>
        </Form>

        <h3 className={styles.modalSectionTitle}>Чек клиента</h3>
        {selectedTransaction?.receipt_url ? (
          <a href={selectedTransaction.receipt_url} target="_blank" rel="noreferrer">
            Открыть прикрепленный чек
          </a>
        ) : (
          <div className={styles.state}>Чек не прикреплен</div>
        )}

        <div className={styles.modalActions}>
          <Button onClick={handleResendCallback} loading={isSendingCallback}>
            Отправить callback повторно
          </Button>
        </div>

        <h3 className={styles.modalSectionTitle}>Попытки каскада</h3>
        <Table
          size="small"
          pagination={false}
          columns={cascadeColumns}
          dataSource={(selectedTransaction?.cascade_attempts || []).map((item, index) => ({ ...item, key: index }))}
          locale={{ emptyText: "Попыток каскада пока нет" }}
          scroll={{ x: 840 }}
        />
      </Modal>

    </div>
  );
};

export default TransactionsMaster;
