import React, { useState } from "react";
import PrimaryTable from "../../components/widgets/PrimaryTable/PrimaryTable";
import { PrimaryTitle } from "../../components/ui/typography/";
import { useGetPaymentRequestsQuery } from "../../api/payment";
import { normalizePaymentDetails } from "@/helpers/paymentDetails";
import { statusLabelRu } from "@/utils/statusLabels";

const Transactions = () => {
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const { data: payments, error, isLoading, isSuccess, isError } = useGetPaymentRequestsQuery({
    page,
    page_size: pageSize,
  });

  const rows = Array.isArray(payments) ? payments : (payments?.results || []);
  const totalCount = Array.isArray(payments) ? rows.length : (payments?.count || 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const columns = [
    {
      header: "Статус",
      accessor: "status",
      render: (val) => (
        <>
          <span
            className="dot"
            style={{
              backgroundColor: val === "completed" ? "green" : ["pending", "checking"].includes(val) ? "orange" : "red",
              borderRadius: "50%",
              width: 15,
              height: 15,
              display: "inline-block",
              marginRight: 8,
            }}
            title={statusLabelRu(val)}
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
          {val} {row.currency} / {row.amount_usdt && <span>{row.amount_usdt} USDT</span>}
        </>
      ),
    },
    {
      header: "Реквизиты оплаты",
      accessor: "bank_details",
      render: (bankDetails) => {
        const details = normalizePaymentDetails(bankDetails);

        return (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div
              style={{
                width: 25,
                height: 25,
                borderRadius: "50%",
                background: "#eee",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              🏦
            </div>
            <div>
              {details.phoneNumber && <div>{details.phoneNumber}</div>}
              {details.cardNumber && <div>{details.cardNumber}</div>}
              <div>{details.receiverName || "—"}</div>
              <div>{details.bankName || "—"}</div>
            </div>
          </div>
        );
      },
    },
    {
      header: "ID заявки",
      accessor: "payment_id",
    },
  ];

  if (isLoading) {
    return <div>Загрузка транзакций...</div>;
  }

  if (isError) {
    return <div>Ошибка при загрузке транзакций: {error.message || JSON.stringify(error)}</div>;
  }

  return (
    <div>
      <PrimaryTitle>Сделки</PrimaryTitle>
      {isSuccess && rows.length > 0 ? (
        <PrimaryTable
          columns={columns}
          rows={rows}
          enablePagination
          externalPagination={{
            currentPage: page,
            totalPages,
            totalCount,
            nextDisabled: !payments?.next,
            onPageChange: setPage,
          }}
        />
      ) : (
        <div>Сделок пока нет.</div>
      )}
    </div>
  );
};

export default Transactions;
