// src/components/TopUpModal/TopUpModal.js
import React from "react";
// Убедитесь, что путь к вашему SCSS файлу корректен.
// Предполагается, что вы создадите TopUpModal.module.scss
import styles from "./TopUpModal.module.scss";

const TopUpModal = ({ isOpen, onClose, walletAddress }) => {
  // Если модальное окно не открыто, ничего не рендерим
  if (!isOpen) return null;

  const handleCopy = () => {
    // Используем Clipboard API для копирования текста
    navigator.clipboard.writeText(walletAddress);
    // Выводим простое оповещение пользователю
    alert("Адрес скопирован!");
  };

  return (
    // Оверлей для затемнения фона и блокировки взаимодействия с основным контентом
    <div className={styles.overlay} onClick={onClose}>
      {/* Модальное окно. event.stopPropagation() предотвращает закрытие окна при клике внутри него */}
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h3>Пополнение</h3>
          {/* Кнопка закрытия модального окна */}
          <button className={styles.closeBtn} onClick={onClose}>
            ✕
          </button>
        </div>
        <p className={styles.text}>Отправьте USDT на указанный адрес:</p>
        <div className={styles.walletBox}>
          {/* Отображение адреса кошелька */}
          <span className={styles.address}>{walletAddress}</span>
          {/* Кнопка для копирования адреса */}
          <button className={styles.copyBtn} onClick={handleCopy}>
            Скопировать
          </button>
        </div>
      </div>
    </div>
  );
};

export default TopUpModal;