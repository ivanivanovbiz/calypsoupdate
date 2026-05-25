// Finance.jsx
import React from "react";
import styles from "./Finance.module.scss";

const TopUpModal = ({ isOpen, onClose, walletAddress, baseUrl, token, onSuccess }) => {
  const [baseAmount, setBaseAmount] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [verifying, setVerifying] = React.useState(false);
  const [error, setError] = React.useState(null);

  const [depositId, setDepositId] = React.useState(null);
  const [expectedAmount, setExpectedAmount] = React.useState(null);
  const [toAddress, setToAddress] = React.useState(walletAddress || "");
  const [txHash, setTxHash] = React.useState("");

  if (!isOpen) return null;

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      alert("Скопировано!");
    } catch (e) {
      console.error(e);
    }
  };

  const createIntent = async () => {
    setError(null);
    if (!baseAmount || Number(baseAmount) <= 0) {
      setError("Введите базовую сумму (целое число, например 500).");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch(`${baseUrl}/wallet/deposits/intent/`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ base_amount: Number(baseAmount) }),
      });
      const data = await res.json();
      
      if (!res.ok) throw new Error(data || "Не удалось создать инвойс");
      setDepositId(data.id);
      setExpectedAmount(data.expected_amount);   // "500.232342"
      setToAddress(data.to_address || walletAddress || "");
    } catch (e) {
      setError(e.message);
    } finally {
      setCreating(false);
    }
  };

  const verifyTx = async () => {
    setError(null);
    if (!depositId) {
      setError("Сначала создайте инвойс и отправьте перевод.");
      return;
    }
    if (!txHash || txHash.length < 10) {
      setError("Введите корректный tx hash.");
      return;
    }
    setVerifying(true);
    try {
      const res = await fetch(`${baseUrl}/wallet/deposits/${depositId}/verify-tx/`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ tx_hash: txHash }),
      });
      const data = await res.json();
      
      if (!res.ok || !data.ok) {
        console.log(data);
        
        throw new Error(data.reason || data.detail || "Транзакция не подтверждена");
      }
      alert("Пополнение подтверждено!");
      onClose();
      onSuccess && onSuccess(); // обновим баланс снаружи
    } catch (e) {
      setError(e.message);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h3>Пополнение через TRON (USDT-TRC20)</h3>
          <button className={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        {/* Шаг 1 */}
        <div className={styles.text} style={{ marginTop: 8 }}>
          <strong>Шаг 1.</strong> Введите базовую сумму (например, <code>500</code>) и получите точную сумму
          с вашим кодом (<code>short_id</code>) в дробной части.
        </div>
        <div className={styles.walletBox} style={{ gap: 8, alignItems: "center" }}>
          <input
            type="number"
            min="1"
            step="1"
            placeholder="Базовая сумма (например, 500)"
            value={baseAmount}
            onChange={(e) => setBaseAmount(e.target.value)}
            className={styles.inputField}
            style={{ flex: 1 }}
          />
          <button className={styles.copyBtn} onClick={createIntent} disabled={creating}>
            {creating ? "Создание..." : "Получить сумму"}
          </button>
        </div>

        {/* Результат инвойса */}
        {expectedAmount && (
          <>
            <div className={styles.text} style={{ marginTop: 12 }}>
              Отправьте <strong>ровно</strong> эту сумму на адрес ниже:
            </div>
            <div className={styles.walletBox}>
              <span className={styles.address}>{expectedAmount} USDT</span>
              <button className={styles.copyBtn} onClick={() => copy(expectedAmount)}>Копировать</button>
            </div>

            <div className={styles.text} style={{ marginTop: 8 }}>
              Адрес для перевода (TRON, сеть <b>Mainnet </b>, токен <b>USDT-TRC20</b>):
            </div>
            <div className={styles.walletBox}>
              <span className={styles.address}>{toAddress}</span>
              <button className={styles.copyBtn} onClick={() => copy(toAddress)}>Скопировать</button>
            </div>

            {/* Шаг 2 */}
            <div className={styles.text} style={{ marginTop: 12 }}>
              <strong>Шаг 2.</strong> Совершите перевод и дождитесь 2+ подтверждений сети.
            </div>

            {/* Шаг 3 */}
            <div className={styles.text} style={{ marginTop: 12 }}>
              <strong>Шаг 3.</strong> Вставьте <code>tx_hash</code> для подтверждения пополнения:
            </div>
            <div className={styles.walletBox} style={{ gap: 8 }}>
              <input
                type="text"
                placeholder="Вставьте tx_hash"
                value={txHash}
                onChange={(e) => setTxHash(e.target.value)}
                className={styles.inputField}
                style={{ flex: 1 }}
              />
              <button className={styles.copyBtn} onClick={verifyTx} disabled={verifying}>
                {verifying ? "Проверяем..." : "Подтвердить"}
              </button>
            </div>
          </>
        )}

        {error && <p style={{ color: "red", marginTop: 8 }}>{error}</p>}
      </div>
    </div>
  );
};


// Finance.jsx (остальное без изменений)
const Finance = () => {
  const [isTopUpOpen, setIsTopUpOpen] = React.useState(false);
  // ... ваши состояния вывода ...
  const [balance, setBalance] = React.useState({});
  const [isLoadingBalance, setIsLoadingBalance] = React.useState(true);
  const [balanceError, setBalanceError] = React.useState(null);
  const [isWithdrawalFormOpen, setIsWithdrawalFormOpen] = React.useState(false);
  const token = localStorage.getItem("accessToken");
  // const BASE_URL = "http://localhost:8000/api/v1";
  const BASE_URL = "https://calypso.gold/api/v1";

  const fetchBalance = React.useCallback(async () => {
    setIsLoadingBalance(true);
    setBalanceError(null);
    try {
      const res = await fetch(`${BASE_URL}/wallet/balance/`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.detail || "Не удалось загрузить баланс");
      }
      const data = await res.json();
      setBalance(data);
    } catch (err) {
      console.error("Ошибка при загрузке баланса:", err);
      setBalanceError(err.message);
      setBalance({});
    } finally {
      setIsLoadingBalance(false);
    }
  }, [token, BASE_URL]);

  React.useEffect(() => {
    fetchBalance();
  }, [fetchBalance]);

  const displayBalance = balance.balance_usdt ?? balance.usdt_deposit ?? 0;
  const workedDisplay = balance.total_worked_amount_usdt ?? balance.total_worked_amount ?? 0;
  console.log(displayBalance, workedDisplay);
  
  // ... ваш код вывода (handleWithdrawalSubmit и т.д.) ...

  return (
    <div className={styles.cardContainer}>
      <div className={styles.card}>
        <div className={styles.header}>
          <div className={styles.buttons}>
            {/* <button className={styles.withdraw} onClick={() => setIsWithdrawalFormOpen(prev => !prev)}>
              {isWithdrawalFormOpen ? 'Скрыть форму' : 'Вывести'}
            </button> */}
            <button className={styles.deposit} onClick={() => setIsTopUpOpen(true)}>
              Пополнить
            </button>
          </div>
        </div>

        <div className={styles.amount}>
          {isLoadingBalance ? "Загрузка..." :
           balanceError ? <span style={{ color: 'red' }}>Ошибка: {balanceError}</span> :
           `${Number(displayBalance).toFixed(2)} USDT`}
        </div>

        <div className={styles.limit}>
          <span>$0,00/{Number(workedDisplay).toFixed(2)} USDT</span>
        </div>

        {/* ... ваша форма вывода ... */}
      </div>

      <div className={styles.card}>
        <div className={styles.header}><span>Апелляции</span></div>
        <div className={styles.amount}>0 USDT</div>
      </div>

      <TopUpModal
        isOpen={isTopUpOpen}
        onClose={() => setIsTopUpOpen(false)}
        walletAddress={balance.address ? balance.address : "TXYZ123abc456def..."}
        baseUrl={BASE_URL}
        token={token}
        onSuccess={fetchBalance}
      />
    </div>
  );
};

export default Finance;
