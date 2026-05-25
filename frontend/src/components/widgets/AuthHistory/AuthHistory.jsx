import React from 'react';
import styles from './AuthHistory.module.scss';
import { BlockTitle } from '../../ui/typography';
const mockData = Array.from({ length: 10 }).map(() => ({
  datetime: '30.05.2025 18:30',
  ip: '30.05.2025 18:30',
  device: '30.05.2025 18:30',
  browser: '30.05.2025 18:30',
  os: '30.05.2025 18:30',
}));

export default function AuthHistory() {
  return (
    <div className={styles.container}>
        <BlockTitle>История авторизаций</BlockTitle>
      <table className={styles.table}>
        <thead>
          <tr className={styles.headerRow}>
            <th className={styles.headerCell}>Дата и время</th>
            <th className={styles.headerCell}>IP адрес</th>
            <th className={styles.headerCell}>Устройство</th>
            <th className={styles.headerCell}>Браузер</th>
            <th className={styles.headerCell}>ОС</th>
          </tr>
        </thead>
        <tbody>
          {mockData.map((item, index) => (
            <tr key={index} className={styles.row}>
              <td className={styles.cell}>{item.datetime}</td>
              <td className={styles.cell}>{item.ip}</td>
              <td className={styles.cell}>{item.device}</td>
              <td className={styles.cell}>{item.browser}</td>
              <td className={styles.cell}>{item.os}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
