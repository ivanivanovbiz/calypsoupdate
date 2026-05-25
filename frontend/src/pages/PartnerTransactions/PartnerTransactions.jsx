import React, { useState } from 'react';
import { useGetPartnerTransactionsQuery } from '@/api/partner';
import { PrimaryTitle } from '@/components/ui/typography';
import { PrimaryTable } from '@/components/widgets';
import { statusLabelRu } from '@/utils/statusLabels';
import classes from './partnerTransactions.module.scss';

const PartnerTransactions = () => {
    const [page, setPage] = useState(1);
    const pageSize = 10;

    const { data: transactions, isLoading, isError } = useGetPartnerTransactionsQuery({
        page,
        page_size: pageSize,
        external_status: '',
        payment_request__currency: ''
    });

    const rows = Array.isArray(transactions) ? transactions : (transactions?.results || []);
    const totalCount = Array.isArray(transactions) ? rows.length : (transactions?.count || 0);
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

    const columns = [
        {
            header: 'External ID',
            accessor: 'external_payment_id',
        },
        {
            header: 'Мерчант',
            accessor: 'merchant_name',
        },
        {
            header: 'Сумма',
            accessor: 'amount',
            render: (amount, row) => `${amount} ${row.currency}`
        },
        {
            header: 'Курс',
            accessor: 'rate',
        },
        {
            header: 'Статус',
            accessor: 'external_status',
            render: (status) => {
                let color = '#333';
                if (status === 'paid' || status === 'success') color = '#77B146';
                else if (status === 'rejected' || status === 'canceled') color = '#DC3545';
                else if (status === 'pending') color = '#FFA500';
                return <span style={{ color, fontWeight: 500 }}>{statusLabelRu(status)}</span>;
            }
        },
        {
            header: 'Дата',
            accessor: 'created_at',
            render: (date) => new Date(date).toLocaleString()
        }
    ];

    return (
        <div className={classes.container}>
            <div className={classes.header}>
                <PrimaryTitle>Транзакции</PrimaryTitle>
            </div>

            <div className={classes.responsiveTableWrapper}>
                {isLoading && <div>Загрузка транзакций...</div>}
                {isError && <div>Ошибка загрузки транзакций</div>}
                {!isLoading && !isError && (
                    <PrimaryTable
                        columns={columns}
                        rows={rows}
                        enableFilter={true}
                        enablePagination={true}
                        externalPagination={{
                            currentPage: page,
                            totalPages,
                            totalCount,
                            nextDisabled: !transactions?.next,
                            onPageChange: setPage,
                        }}
                    />
                )}
            </div>
        </div>
    );
};

export default PartnerTransactions;
