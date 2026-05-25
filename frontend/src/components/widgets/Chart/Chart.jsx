import React, { useState, useRef } from 'react';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Filler,
} from 'chart.js';

ChartJS.register(LineElement, PointElement, CategoryScale, LinearScale, Tooltip, Filler);

const PrimaryChart = ({ title = 'График доходов за месяц', data = [], isDataFilter = false, isFilters = false }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalContent, setModalContent] = useState('');
  const [activeButton, setActiveButton] = useState(null);

  const modalRef = useRef();

  const openModal = (type, button) => {
    setModalContent(type);
    setIsModalOpen(true);
    setActiveButton(button);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setModalContent('');
    setActiveButton(null);
  };

  const labels = data.map((item) => item.day || '');
  const values = data.map((item) => item.value || 0);

  const chartData = {
    labels,
    datasets: [
      {
        label: 'Доход',
        data: values,
        fill: false,
        borderColor: 'orange',
        backgroundColor: 'orange',
        pointBackgroundColor: 'orange',
        pointBorderColor: 'orange',
        pointRadius: 4,
        tension: 0.3,
      },
    ],
  };

  const options = {
    responsive: true,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context) => `${context.parsed.y}`,
        },
      },
    },
    scales: {
      x: {
        title: { display: false },
        grid: { display: false },
        ticks: { color: '#333' },
      },
      y: {
        title: { display: false },
        grid: { color: '#eee' },
        ticks: {
          beginAtZero: true,
          stepSize: 0.4,
          color: '#333',
        },
      },
    },
  };

  return (
    <div>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 30, position: 'relative' }}>
        {isDataFilter && (
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => openModal('period', 'period')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 14px',
                borderRadius: '30px',
                border: '1px solid #ccc',
                backgroundColor: 'white',
                cursor: 'pointer',
                fontSize: 14,
                color: '#555',
              }}
            >
              📅 Последняя неделя
            </button>

            {isModalOpen && activeButton === 'period' && (
              <div
                ref={modalRef}
                style={{
                  position: 'absolute',
                  top: '120%',
                  left: 0,
                  backgroundColor: 'white',
                  padding: '20px',
                  borderRadius: '12px',
                  boxShadow: '0 4px 10px rgba(0,0,0,0.1)',
                  zIndex: 10,
                  minWidth: 200,
                }}
              >
                <p>Выбор периода</p>
                <button onClick={closeModal} style={{ marginTop: 10 }}>
                  Закрыть
                </button>
              </div>
            )}
          </div>
        )}

        {isFilters && (
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => openModal('filters', 'filters')}
              style={{
                background: 'none',
                border: 'none',
                color: '#555',
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              Показать фильтры
            </button>

            {isModalOpen && activeButton === 'filters' && (
              <div
                style={{
                  position: 'absolute',
                  top: '120%',
                  right: 0,
                  backgroundColor: 'white',
                  padding: '20px',
                  borderRadius: '12px',
                  boxShadow: '0 4px 10px rgba(0,0,0,0.1)',
                  zIndex: 10,
                  minWidth: 200,
                }}
              >
                <p>Настройки фильтров</p>
                <button onClick={closeModal} style={{ marginTop: 10 }}>
                  Закрыть
                </button>
              </div>
            )}
          </div>
        )}
      </div>

    <div
      style={{
        backgroundColor: '#f9f9f9',
        padding: '30px',
        borderRadius: '20px',
        boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
        fontFamily: 'sans-serif',
        marginBottom: '30px',
        position: 'relative',
      }}
    >
      <h3 style={{ marginBottom: '30px', color: '#081c3a', fontSize: 24 }}>{title}</h3>
      <Line data={chartData} options={options} height={'100%'} />
    </div>
    </div>
  );
};

export default PrimaryChart;
