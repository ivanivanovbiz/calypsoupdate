import { useMemo, useState } from "react";
import { Button, Form, Input, InputNumber, Modal, Select, message } from "antd";
import classes from "./MerchantProfile.module.scss";

import PrimaryTable from "@/components/widgets/PrimaryTable/PrimaryTable";
import {
  useCreateMyTestPaymentMutation,
  useGetMyPaymentsQuery,
  useGetMyTestPaymentMethodsQuery,
} from "@/api/merchants";
import { makeStatusOption, statusLabelRu } from "@/utils/statusLabels";

const copyText = async (value) => {
  if (!value) return;
  try {
    await navigator.clipboard.writeText(String(value));
  } catch {
    const input = document.createElement("textarea");
    input.value = String(value);
    input.setAttribute("readonly", "");
    input.style.position = "fixed";
    input.style.left = "-9999px";
    document.body.appendChild(input);
    input.select();
    document.execCommand("copy");
    document.body.removeChild(input);
  }
};

const CopyableId = ({ value }) => {
  if (!value) return "—";

  return (
    <button
      type="button"
      className={classes.copyIdButton}
      title="Скопировать ID"
      onClick={() => copyText(value)}
    >
      {value}
    </button>
  );
};

const formatDate = (value) => (value ? new Date(value).toLocaleString() : "—");

const statusOptions = ["", "pending", "checking", "rejected", "expired", "paid", "dispute"].map(makeStatusOption);

const getCreatedPaymentUrl = (response) =>
  response?.url ||
  response?.flow_url ||
  response?.result?.url ||
  response?.result?.flow_url ||
  response?.result?.payment_request?.url ||
  response?.result?.payment_request?.flow_url ||
  "";

const getCreatedPaymentId = (response) =>
  response?.result?.payment_request?.id ||
  response?.result?.id ||
  response?.payment_id ||
  "";

const MerchantTransactions = () => {
  const { data: payments = [], isLoading: paymentsLoading } = useGetMyPaymentsQuery();
  const { data: methodOptions = [], isFetching: methodsLoading } = useGetMyTestPaymentMethodsQuery();
  const [createTestPayment, { isLoading: isCreatingPayment }] = useCreateMyTestPaymentMutation();
  const [filters, setFilters] = useState({ merchantId: "", calypsoId: "", status: "" });
  const [isCreatePaymentOpen, setIsCreatePaymentOpen] = useState(false);
  const [createPaymentForm] = Form.useForm();

  const filteredPayments = useMemo(() => {
    const merchantId = filters.merchantId.trim().toLowerCase();
    const calypsoId = filters.calypsoId.trim().toLowerCase();
    const status = filters.status.trim().toLowerCase();

    return payments.filter((payment) => {
      const paymentMerchantId = String(payment.merchant_order_id || "").toLowerCase();
      const paymentCalypsoId = String(payment.payment_id || "").toLowerCase();
      const paymentStatus = String(payment.status || "").toLowerCase();

      return (
        (!merchantId || paymentMerchantId.includes(merchantId)) &&
        (!calypsoId || paymentCalypsoId.includes(calypsoId)) &&
        (!status || paymentStatus === status)
      );
    });
  }, [payments, filters]);

  const openCreatePaymentModal = () => {
    setIsCreatePaymentOpen(true);
  };

  const handleCreatePayment = async () => {
    const values = await createPaymentForm.validateFields();
    const response = await createTestPayment({
      orderId: values.order_id?.trim(),
      amount: values.amount,
      method: values.method,
    }).unwrap();
    const paymentUrl = getCreatedPaymentUrl(response);
    const paymentId = getCreatedPaymentId(response);
    createPaymentForm.resetFields();
    setIsCreatePaymentOpen(false);

    Modal.success({
      centered: true,
      className: "app-antd-modal",
      title: "Платеж создан",
      content: (
        <div className={classes.createdPaymentResult}>
          {paymentId ? (
            <div>
              <span>ID Calypso</span>
              <button type="button" onClick={() => copyText(paymentId)}>
                {paymentId}
              </button>
            </div>
          ) : null}
          {paymentUrl ? (
            <div>
              <span>Ссылка на оплату</span>
              <a href={paymentUrl} target="_blank" rel="noreferrer">
                {paymentUrl}
              </a>
              <Button size="small" onClick={() => copyText(paymentUrl)}>
                Скопировать ссылку
              </Button>
            </div>
          ) : (
            <p>Ссылка на оплату не пришла в ответе сервера.</p>
          )}
        </div>
      ),
      okText: "Готово",
    });
    message.success("Платеж создан");
  };

  const paymentCols = [
    {
      header: "ID транзакции мерча",
      accessor: "merchant_order_id",
      render: (value) => <CopyableId value={value} />,
    },
    {
      header: "ID Calypso",
      accessor: "payment_id",
      render: (value) => <CopyableId value={value} />,
    },
    {
      header: "Создано",
      accessor: "created_at",
      render: formatDate,
    },
    {
      header: "Обновлено",
      accessor: "status_updated_at",
      render: formatDate,
    },
    {
      header: "Сумма",
      accessor: "amount",
      render: (v, row) => (
        <div>
          {v} {row.currency}
          <br />
          {(+row.amount / +row.rate).toFixed(2)} USDT
        </div>
      ),
    },
    { header: "Статус", accessor: "status", render: statusLabelRu },
  ];

  return (
    <div className={classes.wrapper}>
      <section className={classes.tableSection}>
        <div className={classes.tableHeader}>
          <h2>Транзакции</h2>
          <Button type="primary" onClick={openCreatePaymentModal}>
            Создать платеж
          </Button>
        </div>
        <div className={classes.transactionFilters}>
          <input
            type="search"
            placeholder="Поиск по ID транзакции мерча"
            value={filters.merchantId}
            onChange={(event) => setFilters((prev) => ({ ...prev, merchantId: event.target.value }))}
          />
          <input
            type="search"
            placeholder="Поиск по ID Calypso"
            value={filters.calypsoId}
            onChange={(event) => setFilters((prev) => ({ ...prev, calypsoId: event.target.value }))}
          />
          <select
            value={filters.status}
            onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value }))}
          >
            {statusOptions.map((option) => (
              <option key={option.value || "all"} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <PrimaryTable columns={paymentCols} rows={filteredPayments} loading={paymentsLoading} enableFilter={false} enablePagination />
      </section>

      <Modal
        centered
        className="app-antd-modal merchant-create-payment-modal"
        open={isCreatePaymentOpen}
        title="Создать платеж"
        onCancel={() => setIsCreatePaymentOpen(false)}
        onOk={handleCreatePayment}
        okText="Создать"
        cancelText="Отмена"
        confirmLoading={isCreatingPayment}
      >
        <Form form={createPaymentForm} layout="vertical">
          <Form.Item
            name="order_id"
            label="ID транзакции мерча"
            rules={[{ required: true, message: "Введите ID транзакции мерча" }]}
          >
            <Input autoComplete="off" />
          </Form.Item>
          <Form.Item
            name="amount"
            label="Сумма"
            rules={[{ required: true, message: "Введите сумму" }]}
          >
            <InputNumber min={0.01} step="0.01" style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item
            name="method"
            label="Метод"
            rules={[{ required: true, message: "Выберите метод" }]}
          >
            <Select
              showSearch
              loading={methodsLoading}
              placeholder="c2c / sbp / sim"
              optionFilterProp="label"
              options={methodOptions}
              notFoundContent="Нет подключенных методов"
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default MerchantTransactions;
