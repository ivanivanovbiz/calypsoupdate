import React from 'react';
import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
} from 'chart.js';

import styles from './statsCharts.module.scss';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend);

const StatsCharts = ({ labels, requestCounts, requestSums, onRefresh }) => {
  const countChartData = {
    labels,
    datasets: [
      {
        label: 'Количество запросов',
        data: requestCounts,
        backgroundColor: '#FFA500',
        borderRadius: 4,
      },
    ],
  };

  const sumChartData = {
    labels,
    datasets: [
      {
        label: 'Сумма запросов',
        data: requestSums,
        backgroundColor: '#015B5B',
        borderRadius: 4,
      },
    ],
  };

  const options = {
    responsive: true,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx) => ctx.parsed.y.toLocaleString('ru-RU'),
        },
      },
    },
    scales: {
      x: {
        ticks: {
          color: '#444',
          maxRotation: 45,
          minRotation: 45,
        },
        grid: { display: false },
      },
      y: {
        ticks: {
          color: '#444',
          beginAtZero: true,
          callback: (val) => val.toLocaleString('ru-RU'),
        },
        grid: { color: '#eee' },
      },
    },
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <h3 className={styles.title}>Статистика запросов реквизитов</h3>
        <button className={styles.button} onClick={onRefresh}>
          Обновить статистику
        </button>
      </div>

      <div className={styles.charts}>
        <div className={styles.chartBlock}>
          <h4 className={styles.chartTitle}>Количество запросов</h4>
          <Bar data={countChartData} options={options} />
        </div>

        <div className={styles.chartBlock}>
          <h4 className={styles.chartTitle}>Сумма запросов</h4>
          <Bar data={sumChartData} options={options}  />
        </div>
      </div>
    </div>
  );
};

export default StatsCharts;
