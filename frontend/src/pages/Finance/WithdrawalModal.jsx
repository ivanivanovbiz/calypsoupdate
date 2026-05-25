// src/components/WithdrawalModal/WithdrawalModal.js (создайте этот файл)
import React, { useState } from 'react';
import styles from './WithdrawalModal.module.scss'; // Создайте соответствующий SCSS-модуль
import { useCreateWithdrawalMutation } from '../../api/wallet'; // Путь к вашему API-слайсу
import { useGetMeQuery } from '../../api/auth'; // Предполагаем, что у вас есть хук для получения данных текущего пользователя

const WithdrawalModal = ({ isOpen, onClose }) => {
  const [amount, setAmount] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');

  const { data: userData } = useGetMeQuery(); // Получаем данные текущего пользователя, чтобы узнать user ID
  const userId = userData?.id; // ID текущего пользователя

  const [
    createWithdrawal,
    { isLoading, isSuccess, isError, error, data: withdrawalResponse }
  ] = useCreateWithdrawalMutation();

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!userId) {
      alert('Ошибка: ID пользователя не найден. Пожалуйста, авторизуйтесь.');
      return;
    }

    if (!amount || !destinationAddress) {
      alert('Пожалуйста, заполните все поля.');
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      alert('Введите корректную сумму для вывода.');
      return;
    }

    if (destinationAddress.length < 1 || destinationAddress.length > 64) {
      alert('Адрес получателя должен быть от 1 до 64 символов.');
      return;
    }

    try {
      await createWithdrawal({
        user: userId,
        amount: parsedAmount.toFixed(2), // Отправляем сумму как строку с 2 знаками после запятой
        destination_address: destinationAddress,
      }).unwrap();
      alert('Запрос на вывод средств успешно отправлен!');
      onClose(); // Закрыть модальное окно после успешной отправки
      // Очистить форму
      setAmount('');
      setDestinationAddress('');
    } catch (err) {
      console.error('Ошибка при создании запроса на вывод:', err);
      alert(`Ошибка: ${err?.data?.detail || err?.message || 'Неизвестная ошибка'}`);
    }
  };

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <div className={styles.header}>
          <h3>Вывод средств</h3>
          <button className={styles.closeBtn} onClick={onClose}>
            ✕
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className={styles.formGroup}>
            <label htmlFor="amount">Сумма (USDT):</label>
            <input
              id="amount"
              type="number"
              step="0.01" // Позволяет вводить десятичные числа
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Введите сумму"
              required
              className={styles.inputField}
            />
          </div>
          <div className={styles.formGroup}>
            <label htmlFor="address">Адрес получателя:</label>
            <input
              id="address"
              type="text"
              value={destinationAddress}
              onChange={(e) => setDestinationAddress(e.target.value)}
              placeholder="Введите адрес USDT"
              maxLength={64}
              required
              className={styles.inputField}
            />
          </div>
          <button type="submit" className={styles.submitBtn} disabled={isLoading}>
            {isLoading ? 'Отправка...' : 'Отправить запрос'}
          </button>
          {isSuccess && <p style={{ color: 'green', marginTop: '10px' }}>Запрос успешно создан!</p>}
          {isError && <p style={{ color: 'red', marginTop: '10px' }}>{error?.data?.detail || error?.message || 'Произошла ошибка'}</p>}
        </form>
      </div>
    </div>
  );
};

export default WithdrawalModal;