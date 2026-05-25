import React, { useState } from 'react';
import classes from './appeals.module.scss'; // Предполагаем, что этот SCSS модуль существует
import PrimaryTable from '../../../components/widgets/PrimaryTable/PrimaryTable';
import { PrimaryTitle } from '../../../components/ui/typography';
import PrimaryButton  from '../../../components/ui/PrimaryButton/PrimaryButton'; // Теперь импорт
import  PrimaryInput  from '../../../components/ui/PrimaryInput/PrimaryInput'; // Ваш компонент PrimaryInput
import deleteIcon from '../../../assets/icons/delete-icon.svg'; // Предполагаем, что у вас есть иконка удаления
import editIcon from '../../../assets/icons/edit-button-svgrepo-com.svg'; // Предполагаем, что у вас есть иконка редактирования
// Предполагаем, что у вас есть компонент Select.
// Если нет, вы можете использовать обычный <select> HTML-тег.
const Select = ({ value, onChange, options, ...props }) => (
  <select value={value} onChange={onChange} {...props} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ccc' }}>
    {options.map(option => (
      <option key={option.value} value={option.value}>{option.label}</option>
    ))}
  </select>
);


import {
  useGetAppealsQuery,
  useUpdateAppealMutation,
  useDeleteAppealMutation,
} from '../../../api/appeals';
import { normalizePaymentDetails } from '@/helpers/paymentDetails';

const Appeals = () => {
  const { data: appeals, isLoading, isError, error } = useGetAppealsQuery();
  const [updateAppeal, { isLoading: isUpdating }] = useUpdateAppealMutation();
  const [deleteAppeal, { isLoading: isDeleting }] = useDeleteAppealMutation();
console.log(appeals, 'error');

  const [isEditModalVisible, setIsEditModalVisible] = useState(false);
  const [currentAppeal, setCurrentAppeal] = useState(null);

  // Список статусов для Select (должен совпадать с APPEAL_STATUS_CHOICES на бэкенде)
  const APPEAL_STATUS_OPTIONS = [
    { value: 'received', label: 'В ожидании' },
    // { value: 'under_review', label: 'В обработке' },
    { value: 'resolved', label: 'Подтверждена' },
    { value: 'rejected', label: 'Отклонена' },
    // { value: 'paid', label: 'Оплачено' },
    // { value: 'failed', label: 'Неудача' },
  ];

  // --- Функции-обработчики ---

  const handleEditClick = (appeal) => {
    // Копируем объект и добавляем amount из payment_request
    setCurrentAppeal({ 
      ...appeal, 
      amount: appeal.payment_request?.amount || '' 
    });
    setIsEditModalVisible(true);
  };

  const handleDeleteClick = async (id) => {
    if (window.confirm("Вы уверены, что хотите удалить эту апелляцию?")) {
      try {
        await deleteAppeal(id).unwrap();
        alert("Апелляция успешно удалена!");
      } catch (err) {
        console.error("Ошибка при удалении апелляции:", err);
        alert(`Ошибка при удалении апелляции: ${err.data?.detail || 'Неизвестная ошибка'}`);
      }
    }
  };

  const handleEditSubmit = async () => {
    if (!currentAppeal || !currentAppeal.appeal_id) return; // Проверка на наличие апелляции

    // Собираем только те поля, которые мы хотим отправить на бэкенд для обновления
    const updateBody = {
      reason: currentAppeal.reason,
      status: currentAppeal.status,
      amount: currentAppeal.amount, // Сумма заявки
    };

    try {
      await updateAppeal({ id: currentAppeal.appeal_id, ...updateBody }).unwrap();
      alert("Апелляция успешно обновлена!");
      setIsEditModalVisible(false);
      setCurrentAppeal(null);
    } catch (err) {
      console.error("Ошибка при обновлении апелляции:", err);
      alert(`Ошибка при обновлении апелляции: ${err.data?.detail || 'Неизвестная ошибка'}`);
    }
  };

  // --- Определение колонок для таблицы ---
 const columns = [
  {
    header: "Статус",
    accessor: "status",
    render: (status) => (
      <span style={{ fontWeight: 500 }}>
        {APPEAL_STATUS_OPTIONS.find((opt) => opt.value === status)?.label || status}
      </span>
    ),
  },
  {
    header: "Причина",
    accessor: "reason",
    render: (reason) => reason ?? "—",
  },
    { header: "Сотрудник", accessor: "worker_col",
    render: (_, row) => {
      const w = row.worker;
      const full = w ? [w.full_name].filter(Boolean).join(" ") : "—";
      return <div>{full}</div>;
    } },
  {
    header: "Сумма заявки",
    accessor: "amount_col",
    render: (_, row) => {
      const amount = row.payment_request?.amount;
      return <span style={{ fontWeight: 600, color: '#2ecc71' }}>{amount ? `${amount} ₽` : "—"}</span>;
    },
  },
  
  {
    header: "Реквизиты оплаты",
    accessor: "payment_request_col",
    render: (_, row) => {
      const pr = row.payment_request || {};
      const details = normalizePaymentDetails(pr.bank_details);
      const merchantId = row.merchant_transaction_id || pr.merchant_order_id || "—";
      const calypsoId = row.calypso_transaction_id || pr.payment_id || "—";
      const providerId = row.provider_transaction_id || row.worker?.id || "—";
      return (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div>
            <div>{`Мерчантский ID: ${merchantId}`}</div>
            <div>{`ID Calypso: ${calypsoId}`}</div>
            <div>{`ID провайдера/сотрудника: ${providerId}`}</div>
            <div style={{ fontSize: 12, color: "#555" }}>{`Банк: ${details.bankName || "N/A"}`}</div>
            <div style={{ fontSize: 12, color: "#555" }}>{`Владелец: ${details.receiverName || "N/A"}`}</div>
            <div style={{ fontSize: 12, color: "#555" }}>{`Реквизит: ${details.displayIdentifier || "N/A"}`}</div>
          </div>
        </div>
      );
    },
  },
  {
    header: "Дата создания",
    accessor: "created_at",
    render: (val) => new Date(val).toLocaleString(),
  },
  {
    header: "Действия",
    accessor: "actions",
    render: (val, row) => (
      <div style={{ display: "flex", gap: "10px" }}>
        <img
          src={editIcon}
          alt="Edit"
          style={{ width: 20, height: 20, cursor: "pointer" }}
          onClick={() => handleEditClick(row)}
          title="Редактировать апелляцию"
        />
        <img
          src={deleteIcon}
          alt="Delete"
          style={{ width: 20, height: 20, cursor: "pointer" }}
          onClick={() => handleDeleteClick(row.appeal_id)}
          title="Удалить апелляцию"
        />
      </div>
    ),
  },
];


  // --- Обработка состояний загрузки и ошибок ---
  if (isLoading) {
    return (
      <div>
        <PrimaryTitle>Апелляций</PrimaryTitle>
        <div>Загрузка апелляций...</div>
      </div>
    );
  }

  if (isError) {
    return (
      <div>
        <PrimaryTitle>Апелляций</PrimaryTitle>
        <div>Ошибка при загрузке апелляций: {error.message || 'Неизвестная ошибка'}</div>
      </div>
    );
  }

  const rows = appeals || [];

  return (
    <div>
      <PrimaryTitle>Апелляций</PrimaryTitle>
      <PrimaryTable
        columns={columns}
        rows={rows}
        // enableFilter={true}
        enablePagination={true}
        rowsPerPageOptions={[10, 20, 50]}
      />

      {/* Кастомное модальное окно */}
      {isEditModalVisible && (
        <div className={classes.modalOverlay}>
          <div className={classes.modalContent}>
            <h3>Редактировать апелляцию</h3>
            {currentAppeal && (
              <div className={classes.modalForm}>
                <p>Мерчантский ID: {currentAppeal.merchant_transaction_id || currentAppeal.payment_request?.merchant_order_id || "—"}</p>
                <p>ID Calypso: {currentAppeal.calypso_transaction_id || currentAppeal.payment_request?.payment_id || "—"}</p>
                <p>ID провайдера/сотрудника: {currentAppeal.provider_transaction_id || currentAppeal.worker?.id || "—"}</p>
                <label>
                  Причина:
                  <PrimaryInput
                    value={currentAppeal.reason || ''}
                    onChange={(e) => setCurrentAppeal({ ...currentAppeal, reason: e.target.value })}
                  />
                </label>
                <label>
                  Статус:
                  <Select
                    value={currentAppeal.status || ''}
                    onChange={(e) => setCurrentAppeal({ ...currentAppeal, status: e.target.value })}
                    options={APPEAL_STATUS_OPTIONS}
                  />
                </label>
                <label>
                  Сумма заявки:
                  <PrimaryInput
                    type="number"
                    step="0.01"
                    placeholder="Введите сумму"
                    value={currentAppeal.amount || ''}
                    onChange={(e) => setCurrentAppeal({ ...currentAppeal, amount: e.target.value })}
                  />
                </label>
                <div className={classes.modalActions}>
                  <PrimaryButton onClick={handleEditSubmit} disabled={isUpdating}>
                    {isUpdating ? 'Сохранение...' : 'Сохранить изменения'}
                  </PrimaryButton>
                  <PrimaryButton onClick={() => { setIsEditModalVisible(false); setCurrentAppeal(null); }} style={{ marginLeft: '10px' }}>
                    Отмена
                  </PrimaryButton>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Appeals;
