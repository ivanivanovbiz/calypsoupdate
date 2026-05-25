import { useMemo, useState } from "react";
import classes from "./MerchantProfile.module.scss";

import { PrimaryButton } from "@/components/ui";
import PrimaryTable from "@/components/widgets/PrimaryTable/PrimaryTable";
import { useGetMyMerchantQuery } from "@/api/merchants";
import {
  useCreateMerchantPayoutMutation,
  useGetMerchantPayoutsQuery,
} from "@/api/merchantpay";
import { statusLabelRu } from "@/utils/statusLabels";

const MerchantWallet = () => {
  const { data: merchant, isLoading: merchantLoading } = useGetMyMerchantQuery();
  const { data: payouts = [], isLoading: payoutsLoading } = useGetMerchantPayoutsQuery();
  const [createMerchantPayout] = useCreateMerchantPayoutMutation();
  const [showWdModal, setShowWdModal] = useState(false);
  const sortedPayouts = useMemo(
    () =>
      [...payouts].sort(
        (a, b) =>
          new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      ),
    [payouts]
  );

  if (merchantLoading) return <p className={classes.loading}>Загрузка…</p>;

  const payoutCols = [
    { header: "ID", accessor: "payout_id" },
    {
      header: "Создано",
      accessor: "created_at",
      render: (v) => new Date(v).toLocaleString(),
    },
    { header: "Сумма", accessor: "amount" },
    { header: "Кошелек", accessor: "wallet_address", render: (v) => v || "—" },
    { header: "Статус", accessor: "status", render: statusLabelRu },
    {
      header: "Подтверждено",
      accessor: "confirmed_at",
      render: (v) => (v ? new Date(v).toLocaleString() : "—"),
    },
  ];

  return (
    <div className={classes.wrapper}>
      <section className={classes.walletHero}>
        <div>
          <span className={classes.eyebrow}>Доступно к выводу</span>
          <h2>Кошелек</h2>
          <div className={classes.walletBalance}>
            {merchant.balance}<span>USDT</span>
          </div>
        </div>
        <div className={classes.withdrawAction}>
          <PrimaryButton onClick={() => setShowWdModal(true)}>
            Вывести
          </PrimaryButton>
        </div>
      </section>

      {showWdModal && (
        <WithdrawModal
          max={merchant.balance}
          onClose={() => setShowWdModal(false)}
          onSave={async (form) => {
            await createMerchantPayout({
              amount: form.amount,
              merchant: merchant.merchant_id,
              wallet_address: form.wallet_address,
            });
            setShowWdModal(false);
          }}
        />
      )}

      <section className={classes.tableSection}>
        <h3>Выводы</h3>
        <PrimaryTable columns={payoutCols} rows={sortedPayouts} loading={payoutsLoading} enablePagination />
      </section>
    </div>
  );
};

export default MerchantWallet;

const WithdrawModal = ({ max, onClose, onSave }) => {
  const [form, setForm] = useState({ amount: "", wallet_address: "" });

  const disabled =
    !form.amount ||
    Number(form.amount) <= 0 ||
    Number(form.amount) > Number(max) ||
    !form.wallet_address.trim();

  return (
    <div className={classes.modalOverlay} onMouseDown={onClose}>
      <div className={classes.modal} onMouseDown={(e) => e.stopPropagation()}>
        <h3>Вывод средств</h3>
        <p>
          Доступно: <b>{max}</b> USDT
        </p>

        <label className={classes.modalField}>
          Сумма
          <input
            placeholder="0.00"
            type="number"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
          />
        </label>

        <label className={classes.modalField}>
          Кошелек
          <input
            placeholder="USDT TRC20 кошелек"
            value={form.wallet_address}
            onChange={(e) => setForm({ ...form, wallet_address: e.target.value })}
          />
        </label>

        <div className={classes.btns}>
          <PrimaryButton onClick={onClose}>Отмена</PrimaryButton>
          <PrimaryButton type="yellow" disabled={disabled} onClick={() => onSave(form)}>
            Отправить
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
};
