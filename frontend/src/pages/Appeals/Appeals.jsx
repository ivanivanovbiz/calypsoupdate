import React, { useMemo } from "react";
import { Button, Popconfirm, message, Tag } from "antd";
import classes from "./appeals.module.scss";
import PrimaryTable from "../../components/widgets/PrimaryTable/PrimaryTable";
import { PrimaryTitle } from "../../components/ui/typography";
import { useGetAppealsQuery, usePayAppealMutation } from "../../api/appeals";
import { useGetMeQuery } from "../../api/auth";
import { normalizePaymentDetails } from "@/helpers/paymentDetails";

const APPEAL_STATUS_OPTIONS = [
  { value: "received", label: "В ожидании" },
  { value: "resolved", label: "Решена" },
  { value: "rejected", label: "Отклонена" },
];

const labelOf = (status) =>
  APPEAL_STATUS_OPTIONS.find((option) => option.value === status)?.label || status;

export default function Appeals() {
  const { data: me } = useGetMeQuery();
  const isWorker = Boolean(me?.is_worker);
  const isAdmin = Boolean(me?.is_admin);

  const { data: appeals = [], isLoading, isError, error, refetch } = useGetAppealsQuery();
  const [payAppeal, { isLoading: isConfirming }] = usePayAppealMutation();

  const handleConfirm = async (row) => {
    try {
      await payAppeal({ id: row.id || row.appeal_id }).unwrap();
      message.success("Апелляция решена");
      refetch();
    } catch (e) {
      const msg =
        e?.data?.detail ||
        e?.data?.non_field_errors?.[0] ||
        "Ошибка подтверждения";
      message.error(msg);
    }
  };

  const columns = useMemo(
    () => [
      {
        header: "ID заявки",
        accessor: "request_ids_col",
        render: (_, row) => {
          const pr = row.payment_request || {};
          return (
            <div>
              <div>{`Мерчантский ID: ${row.merchant_transaction_id || pr.merchant_order_id || "—"}`}</div>
              <div>{`ID Calypso: ${row.calypso_transaction_id || pr.payment_id || "—"}`}</div>
              <div>{`ID провайдера/сотрудника: ${row.provider_transaction_id || row.worker?.id || "—"}`}</div>
            </div>
          );
        },
      },
      {
        header: "Статус",
        accessor: "status",
        render: (status) => <Tag>{labelOf(status)}</Tag>,
      },
      {
        header: "Сумма",
        accessor: "amount_col",
        render: (_, row) => (
          <div>{Number(row.payment_request?.amount ?? 0).toLocaleString("ru-RU")} ₽</div>
        ),
      },
      {
        header: "Реквизит",
        accessor: "requisite_col",
        render: (_, row) => {
          const details = normalizePaymentDetails(row.payment_request?.bank_details);
          return (
            <div>
              <b>Получатель:</b>
              <br />
              {details.receiverName || "—"}
              <br />
              <b>Реквизит:</b>
              <br />
              {details.displayIdentifier || "—"}
            </div>
          );
        },
      },
      {
        header: "Причина",
        accessor: "reason",
        render: (value) => <>{value}</>,
      },
      {
        header: "Дата создания",
        accessor: "created_at",
        render: (value) => new Date(value).toLocaleString(),
      },
      {
        header: "Действие",
        accessor: "action",
        render: (_, row) => {
          const statusOk = !["resolved", "rejected"].includes(row.status);
          const enabled = statusOk && !isConfirming;

          return (
            <Popconfirm
              title="Отметить апелляцию как решенную?"
              onConfirm={() => handleConfirm(row)}
              okText="Да"
              cancelText="Отмена"
              disabled={!enabled}
            >
              <Button type="primary" loading={isConfirming} disabled={!enabled}>
                Подтвердить
              </Button>
            </Popconfirm>
          );
        },
      },
    ],
    [isWorker, isAdmin, isConfirming]
  );

  if (isLoading) {
    return (
      <div className={classes.wrapper}>
        <PrimaryTitle>Апелляции</PrimaryTitle>
        <div>Загрузка...</div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className={classes.wrapper}>
        <PrimaryTitle>Апелляции</PrimaryTitle>
        <div>Ошибка: {error?.message || "Неизвестная ошибка"}</div>
      </div>
    );
  }

  return (
    <div className={classes.wrapper}>
      <PrimaryTitle>Апелляции</PrimaryTitle>
      <PrimaryTable
        columns={columns}
        rows={appeals}
        enableFilter
        enablePagination
        rowsPerPageOptions={[20, 30, 50]}
      />
    </div>
  );
}
