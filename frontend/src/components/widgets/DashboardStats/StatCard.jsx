import React from "react";
import styles from "./DashboardStats.module.scss";
import dollarIc from "@/assets/icons/Dollar.svg";
import starIc from "@/assets/icons/star.svg";
import docIc from "@/assets/icons/doc.svg";
import rubicon from "@/assets/icons/rub-icon.png";

const iconsMap = {
  turnover: rubicon,
  income: starIc,
  balance: rubicon,
  deal: docIc,
};

const StatCard = ({ label, value, type }) => {
  return (
    <div className={styles.card}>
      <div>
        <div className={styles.label}>{label}</div>
        <div className={styles.value}>{value.toFixed(2)} RUB</div>
      </div>
      <div className={`${styles.iconWrapper} ${styles[type]}`}>
        <img src={iconsMap[type]} />
      </div>
    </div>
  );
};

export default StatCard;
