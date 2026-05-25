import React, { useState, useEffect } from 'react';
import { Spin, Modal, message, Button, Divider } from 'antd'; // Added Modal and message for better UI
import { LoadingOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
// Предполагается, что PrimaryTable, PrimaryTitle и typography - ваши кастомные компоненты
// Если они также используют UI-библиотеки, вам нужно будет их адаптировать.
import PrimaryTable from '../../components/widgets/PrimaryTable/PrimaryTable'; 
import { PrimaryTitle } from '../../components/ui/typography'; 
import { useGetPaymentRequestsQuery, useConfirmPaymentRequestMutation, useRejectPaymentRequestMutation } from '../../api/payment';
import { useGetMeQuery } from '../../api/auth';
import { normalizePaymentDetails } from '@/helpers/paymentDetails';
import { statusLabelRu } from '@/utils/statusLabels';
// Импортируем CSS-модуль
import styles from './PaymentRequest.module.scss'; // Создайте этот файл

const PaymentRequests = () => {
  const [highlightedIds, setHighlightedIds] = useState(new Set());
  const [prevData, setPrevData] = useState([]);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  
  // Ensure spinner shows for at least 1 second to be noticeable
  const [showSpinner, setShowSpinner] = useState(false);

  // Polling every 10 seconds
  const {
    data: paymentRequests,
    isLoading,
    isFetching,
    isError,
    error,
  } = useGetPaymentRequestsQuery(
    { page, page_size: pageSize },
    { pollingInterval: 10000 }
  );

  useEffect(() => {
    if (isFetching) {
      setShowSpinner(true);
    } else {
      // 1.5 seconds delay
      const timer = setTimeout(() => setShowSpinner(false), 1500);
      return () => clearTimeout(timer);
    }
  }, [isFetching]);
  
  const paymentRows = Array.isArray(paymentRequests) ? paymentRequests : (paymentRequests?.results || []);
  const totalCount = Array.isArray(paymentRequests) ? paymentRows.length : (paymentRequests?.count || 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  // Logic to find new/updated items
  useEffect(() => {
    if (paymentRows.length > 0) {
      if (prevData.length > 0) {
        const newIds = new Set();
        const prevMap = new Map(prevData.map(r => [r.payment_id, r]));

        paymentRows.forEach(row => {
          const prevRow = prevMap.get(row.payment_id);
          // Highlight if new row or status changed
          if (!prevRow) {
             newIds.add(row.payment_id);
          } else if (prevRow.status !== row.status) {
             newIds.add(row.payment_id);
          }
        });

        if (newIds.size > 0) {
          setHighlightedIds(newIds);
          // Remove highlight after 2 seconds
          const timer = setTimeout(() => {
             setHighlightedIds(new Set());
          }, 2000);
          return () => clearTimeout(timer);
        }
      }
      setPrevData(paymentRows);
    }
  }, [paymentRows]);

  const [confirmPayment, { isLoading: isConfirming }] = useConfirmPaymentRequestMutation();
  const [, { isLoading: isRejecting }] = useRejectPaymentRequestMutation();
  const { data: me } = useGetMeQuery();
  console.log(me,'me');
  
  const meProcent = +me?.percent || 0;
  console.log(meProcent,'meProcent');
  const handleConfirm = async (paymentId) => {
    try {
      await confirmPayment(paymentId).unwrap();
      message.success('Заявка успешно подтверждена!');
    } catch (err) {
      console.error("Не удалось подтвердить заявку:", err);
      // Check for expired error code
      if (err.status === 400 && err.data?.code === 'expired') {
        Modal.confirm({
            className: 'app-antd-modal',
            title: 'Срок заявки истек',
            icon: <ExclamationCircleOutlined />,
            content: (
              <>
                <Divider />
                <p>Время на оплату заявки истекло. Вы уверены, что хотите подтвердить её?</p>
              </>
            ),
            okText: 'Подтвердить все равно',
            cancelText: 'Отмена',
            onOk: async () => {
                try {
                    await confirmPayment({ id: paymentId, force_expired: true }).unwrap();
                    message.success('Заявка успешно подтверждена (принудительно)!');
                } catch (forceErr) {
                    console.error("Ошибка принудительного подтверждения:", forceErr);
                    message.error('Ошибка принудительного подтверждения: ' + (forceErr.data?.detail || 'Неизвестная ошибка'));
                }
            }
        });
        return;
      }
      message.error('Ошибка при подтверждении: ' + (err.data?.detail || 'Неизвестная ошибка'));
    }
  };

  const handleReconfirm = (paymentId) => {
    console.log('handleReconfirm called with paymentId:', paymentId);
    Modal.confirm({
      className: 'app-antd-modal',
      title: 'Точно?',
      icon: <ExclamationCircleOutlined />,
      content: (
        <>
          <Divider />
          <p>Срок данной заявки истек</p>
        </>
      ),
      okText: 'Подтвердить',
      cancelText: 'Отмена',
      onOk: async () => {
        console.log('Modal confirmed, sending request...');
        try {
          await confirmPayment({ id: paymentId, force_expired: true }).unwrap();
          message.success('Заявка успешно подтверждена!');
        } catch (err) {
          console.error("Ошибка подтверждения:", err);
          message.error('Ошибка подтверждения: ' + (err.data?.detail || 'Неизвестная ошибка'));
        }
      }
    });
  };

  // Важно: `PrimaryTable` должен быть готов принимать колонки и строки в своем формате.
  // Если `PrimaryTable` - это просто обертка над HTML <table>, то вам нужно будет 
  // адаптировать `columns` и `rows` к его пропсам.
  const columns = [
    {
      header: "ID", // Используйте 'header' как у вас было
      accessor: "payment_id", // Используйте 'accessor' как у вас было
    },
    {
      header: "Сумма",
      accessor: "amount",
      render: (amount,row) => <div>{amount}₽ <br /> {(amount / row.rate).toFixed(2)} usdt</div>, // Форматируем сумму с валютой
      // render: (amount,row) => <div style={{display:'flex',alignItems:'center',gap:4}}>{amount}₽ <span className={styles.dollar}>{(amount / row.rate).toFixed(2)} usdt</span></div>, // Форматируем сумму с валютой
    },
        {
      header: "Метод",
      accessor: "method",
      // render: (method) => <div>{method}</div>,
    },
    {
      header: "Реквизит",
      accessor: "bank_details",
      render: (bank_details) => {
        const details = normalizePaymentDetails(bank_details);
        return (
          <div>
            <div>{details.receiverName || '—'}</div>
            <div>{details.displayIdentifier || '—'}</div>
            {details.bankName && <div>{details.bankName}</div>}
          </div>
        );
      },
    },
    // {
    //   header: "Описание",
    //   accessor: "description",
    //   render: (description) => description || '—',
    // },
    {
      header: "Создана",
      accessor: "created_at",
      render: (created_at) =>
        created_at ? new Date(created_at).toLocaleString() : 'N/A',
    },
        {
      header: "Прибыль",
      accessor: "profit",
      render: (_,row) => (row.amount && row.rate ? `${((row.amount / row.rate) * (meProcent / 100)).toFixed(2)} usdt` : 'N/A'),
    },
    // {
    //   header: "Подтверждена",
    //   accessor: "confirmed_at",
    //   render: (confirmed_at) =>
    //     confirmed_at ? new Date(confirmed_at).toLocaleString() : '—',
    // },
    {
      header: "Статус",
      accessor: "status",
      render: (status) => {
        let statusClassName = ''; // Класс для стилизации статуса
        let statusText = '';

        switch (status) {
          case "pending":
            statusClassName = styles.statusPending;
            statusText = statusLabelRu(status);
            break;
          case "confirmed":
            statusClassName = styles.statusConfirmed;
            statusText = statusLabelRu(status);
            break;
          case "rejected":
            statusClassName = styles.statusRejected;
            statusText = statusLabelRu(status);
            break;
          case "dispute":
            statusClassName = styles.statusDispute; 
            statusText = statusLabelRu(status);
            break;
          default:
            statusClassName = styles.statusDefault;
            statusText = statusLabelRu(status);
        }
        return <span className={statusClassName}>{statusText}</span>;
      },
    },
    {
      header: "Действия",
      accessor: "actions",
      render: (_, row) => ( 
        <div className={styles.actionsContainer}> {/* Контейнер для кнопок */}
          {row.status === 'pending' ? (
            <Button
              type="primary"
              onClick={() => handleConfirm(row.payment_id)} 
              loading={isConfirming || isRejecting}
            >
              Подтвердить
            </Button>
          ) : (
            <Button
              type="primary"
              onClick={() => handleReconfirm(row.payment_id)} 
              loading={isConfirming || isRejecting}
            >
              Переподтвердить
            </Button>
          )}
        </div>
      ),
    },
  ];

  if (isLoading) {
    return (
      <div className={styles.pageContainer}>
        <PrimaryTitle>Заявки на оплату</PrimaryTitle>
        <div>Загрузка...</div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className={styles.pageContainer}>
        <PrimaryTitle>Заявки на оплату</PrimaryTitle>
        <div className={styles.errorMessage}>Ошибка при загрузке: {error?.message || JSON.stringify(error)}</div>
      </div>
    );
  }



  return (
    <div className={styles.pageContainer}>
      <PrimaryTitle>Заявки на оплату</PrimaryTitle>
      
      <PrimaryTable
        columns={columns}
        rows={paymentRows}
        enableFilter={true}
        enablePagination={true}
        rowKey="payment_id"
        highlightedIds={highlightedIds}
        externalPagination={{
          currentPage: page,
          totalPages,
          totalCount,
          nextDisabled: !paymentRequests?.next,
          onPageChange: setPage,
        }}
        extraControls={
          showSpinner && (
             <div style={{ marginLeft: 16, display: 'flex', alignItems: 'center' }}>
                <Spin indicator={<LoadingOutlined style={{ fontSize: 24, color: '#1890ff' }} spin />} />
             </div>
          )
        }
      />
    </div>
  );
};

export default PaymentRequests;
