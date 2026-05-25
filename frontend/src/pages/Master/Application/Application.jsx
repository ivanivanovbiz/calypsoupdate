import React from "react";
import classes from "./application.module.scss";
import { BlockTitle, PrimaryTitle } from "../../../components/ui/typography";
import PrimaryTable from "../../../components/widgets/PrimaryTable/PrimaryTable";

import { toast } from 'react-toastify'; // Импортируем toast
import 'react-toastify/dist/ReactToastify.css'; // Импортируем стили react-toastify

// Импортируем ваши хуки RTK Query из правильного места (walletApi)
import {
  useGetUsdtTransactionRequestsQuery,
  useUpdateUsdtTransactionRequestMutation,
} from '../../../api/application'; // <-- Убедитесь, что путь к вашему API-файлу правильный
import { makeStatusOption, statusLabelRu } from '@/utils/statusLabels';

// --- ПРОСТАЯ ВЕРСИЯ КОМПОНЕНТА Button (ВРЕМЕННО) ---
const Button = ({ onClick, children, disabled, style = {} }) => (
    <button
        onClick={onClick}
        disabled={disabled}
        style={{
            padding: '8px 15px',
            fontSize: '14px',
            cursor: disabled ? 'not-allowed' : 'pointer',
            backgroundColor: disabled ? '#ccc' : '#007bff',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            ...style
        }}
    >
        {children}
    </button>
);
// --- КОНЕЦ ПРОСТОЙ ВЕРСИИ Button ---

// --- ПРОСТАЯ ВЕРСИЯ КОМПОНЕНТА Dropdown (ВРЕМЕННО) ---
const Dropdown = ({ options, selectedValue, onSelect, placeholder, disabled }) => {
    return (
        <select
            value={selectedValue || ''}
            onChange={(e) => onSelect(e.target.value)}
            disabled={disabled}
            style={{
                marginLeft: '10px',
                padding: '5px',
                borderRadius: '4px',
                border: '1px solid #ccc',
                backgroundColor: disabled ? '#f0f0f0' : 'white',
                cursor: disabled ? 'not-allowed' : 'pointer',
            }}
        >
            {placeholder && <option value="" disabled>{placeholder}</option>}
            {options.map((option) => (
                <option key={option.value} value={option.value}>
                    {option.label}
                </option>
            ))}
        </select>
    );
};
// --- КОНЕЦ ПРОСТОЙ ВЕРСИИ Dropdown ---


// Опции статусов для выпадающего списка
const STATUS_OPTIONS = [
    "pending",
    "success",
    "failed",
].map(makeStatusOption);

const Application = () => {
    // Используем хук для получения данных
    const {
        data: usdtTransactions,
        isLoading,
        isError,
        error,
        refetch,
    } = useGetUsdtTransactionRequestsQuery();
    console.log(usdtTransactions, 'dad');
    
    // Получаем хук мутации для обновления статуса
    const [updateTransactionStatus, { isLoading: isUpdatingStatus }] =
        useUpdateUsdtTransactionRequestMutation();

    console.log(isUpdatingStatus, 'dad');

    // Функция для обработки изменения статуса
    const handleChangeStatus = async (transactionId, newStatus) => {
        try {
          if(status === 'success'){
            await updateTransactionStatus({ id: transactionId, status: newStatus }).unwrap();
          }else{

            await updateTransactionStatus({ id: transactionId, status: newStatus, }).unwrap();
          }
            toast.success(`Статус заявки ${transactionId} успешно обновлен на "${STATUS_OPTIONS.find(opt => opt.value === newStatus)?.label || newStatus}"!`);
        } catch (err) {
            console.error("Не удалось обновить статус:", err);
            toast.error(`Ошибка при обновлении статуса заявки ${transactionId}: ${err?.data?.detail || err.message || 'Неизвестная ошибка'}`);
        }
    };

    // Обновляем колонки, чтобы они соответствовали структуре данных из API
    const columns = [
        {
            header: "Статус",
            accessor: "status",
            render: (status, row) => {
                let statusColor = "#77B146"; 
                let statusText = status;
                if (status === 'pending') {
                    statusColor = "#FFC107";
                    statusText = statusLabelRu(status);
                } else if (status === 'success') {
                    statusColor = "#28A745";
                    statusText = statusLabelRu(status);
                } else if (status === 'failed') {
                    statusColor = "#6C757D";
                    statusText = statusLabelRu(status);
                }

                return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ color: statusColor, fontWeight: 500 }}>
                            {statusText}
                        </span>
                        <Dropdown
                            options={STATUS_OPTIONS}
                            selectedValue={status}
                            onSelect={(newStatus) => handleChangeStatus(row.id, newStatus)}
                            placeholder="Изменить"
                            disabled={isUpdatingStatus || ['success'].includes(status)} 
                        />
                    </div>
                );
            },
        },
        {
            header: "Сумма заявки",
            accessor: "amount", 
            render: (amount) => (
                <>
                    {amount} USDT
                </>
            ),
        },
        {
            header: "Адрес назначения",
            accessor: "target_address",
            render: (address) => (
                <div style={{ wordBreak: 'break-all', maxWidth: '150px' }}>
                    {address?.substring(0,10) + '...' || 'Не указан'}
                </div>
            ),
        },
        {
            header: "Дата создания",
            accessor: "created_at", 
            render: (timestamp) => new Date(timestamp).toLocaleString(),
        },
        {
            header: "ID заявки",
            accessor: "id", 
        },
        {
            header: "Пользователь",
            accessor: "sender_full_name",
            render: (sender_full_name) => (
                sender_full_name ? (  sender_full_name || `ID: ${sender_full_name}`) : 'Система/Неизвестно'
            ),
        },
        // {
        //     header: "Отправитель (если есть)",
        //     accessor: "sender_info",
        //     render: (senderInfo) => (
        //         senderInfo ? (senderInfo.full_name || `ID: ${senderInfo.id}`) : 'Внешний'
        //     ),
        // },
        {
            header: "TX Hash",
            accessor: "tx_hash",
            render: (txHash) => (
                txHash ? (
                    <a 
                        href={`https://nile.tronscan.org/#/transaction/${txHash}`} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        style={{ wordBreak: 'break-all' }}
                    >
                        {txHash.substring(0, 8)}...{txHash.substring(txHash.length - 8)}
                    </a>
                ) : 'Нет'
            ),
        },
    ];

    if (isLoading) {
        return (
            <div className={classes.loadingContainer}>
                <p>Загрузка данных о транзакциях...</p>
            </div>
        );
    }

    if (isError) {
        return (
            <div className={classes.errorContainer}>
                <p>Ошибка при загрузке данных: {error?.message || JSON.stringify(error)}</p>
                <Button onClick={() => refetch()}>Повторить загрузку</Button>
            </div>
        );
    }

    const dataRows = usdtTransactions || [];

    return (
        <div className={classes.applicationContainer}>
            <div className={classes.section}>
                <PrimaryTitle>Заявки</PrimaryTitle>
                <PrimaryTable
                    columns={columns}
                    rows={dataRows}
                    enableFilter={true}
                    enablePagination={true}
                    rowsPerPageOptions={[10, 20, 50]}
                />
            </div>
            <div className={classes.section}>
                <BlockTitle>История заявок</BlockTitle>
                <PrimaryTable
                    columns={columns}
                    rows={dataRows}
                    enableFilter={true}
                    enablePagination={true}
                    rowsPerPageOptions={[10, 20, 50]}
                />
            </div>
        </div>
    );
};

export default Application;
