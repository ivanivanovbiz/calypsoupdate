import classes from "./MerchantProfile.module.scss";

import { useEffect, useState } from "react";

import { useGetMyMerchantQuery, useUpdateMyMerchantMutation } from "@/api/merchants";

/* ———————————————————————————————————————————————————————— */

const MerchantProfile = () => {
  const { data: merchant, isLoading } = useGetMyMerchantQuery();
  const [updateMyMerchant, { isLoading: isSaving }] = useUpdateMyMerchantMutation();
  const [callbackUrl, setCallbackUrl] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (merchant) setCallbackUrl(merchant.callback_url || "");
  }, [merchant]);

  const handleSaveCallback = async () => {
    await updateMyMerchant({
      callback_url: callbackUrl.trim() || null,
    }).unwrap();
    setSaved(true);
  };

  if (isLoading) return <p className={classes.loading}>Загрузка…</p>;

  return (
    <div className={classes.wrapper}>
      <section className={classes.profileHero}>
        <div>
          <span className={classes.eyebrow}>Личный кабинет</span>
          <h2>{merchant.name}</h2>
        </div>
        <div className={classes.balancePill}>
          <span>Баланс</span>
          <b>{merchant.balance} USDT</b>
        </div>
      </section>

      <section className={classes.infoCard}>
        <div className={classes.infoItem}>
          <span>ID мерчанта</span>
          <b>{merchant.merchant_id}</b>
        </div>
        <div className={`${classes.infoItem} ${classes.callbackEditor}`}>
          <span>Callback URL</span>
          <div className={classes.callbackRow}>
            <input
              value={callbackUrl}
              onChange={(e) => {
                setCallbackUrl(e.target.value);
                setSaved(false);
              }}
              placeholder="https://example.com/callback"
            />
            <button type="button" disabled={isSaving} onClick={handleSaveCallback}>
              {saved ? "Сохранено" : isSaving ? "Сохраняю..." : "Сохранить"}
            </button>
          </div>
          <small>Если поле пустое, используем callbackUri из запроса.</small>
        </div>
      </section>
    </div>
  );
};

export default MerchantProfile;
