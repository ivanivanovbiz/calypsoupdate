import React from 'react';
import { ProfileInfo } from '@/components/widgets';
import { useGetAuthLogsQuery } from '@/api/logs';
import { PrimaryTitle } from '../../components/ui/typography';
import classes from './profile.module.scss';
import PrimaryTable from '../../components/widgets/PrimaryTable/PrimaryTable';
import { statusLabelRu } from '@/utils/statusLabels';

const Profile = () => {
  const { data: authLogs, isLoading, isError, error } = useGetAuthLogsQuery();

  const handleSave = (updatedData) => {
    console.log('Сохраняемые данные:', updatedData);

    // Здесь можно вызвать API или mutation
  };

  const columns = [
    {
      header: 'Время',
      accessor: 'timestamp',
      render: (timestamp) =>
        timestamp ? new Date(timestamp).toLocaleString() : 'N/A',
    },
    {
      header: 'IP-адрес',
      accessor: 'ip_address',
      render: (ip_address) => ip_address || 'N/A',
    },
    {
      header: 'Устройство',
      accessor: 'device',
      render: (device) => device || 'N/A',
    },
    {
      header: 'Браузер',
      accessor: 'browser',
      render: (browser) => browser || 'N/A',
    },
    {
      header: 'ОС',
      accessor: 'os',
      render: (os) => os || 'N/A',
    },
    {
      header: 'Статус',
      accessor: 'status',
      render: (status) => {
        let statusColor = '#333';
        if (status === 'success') statusColor = '#77B146';
        else if (status === 'fail') statusColor = '#DC3545';
        return (
          <span style={{ color: statusColor, fontWeight: 500 }}>{statusLabelRu(status)}</span>
        );
      },
    },
  ];

  return (
    <div>
      <div className={classes.owner_info}>
        <ProfileInfo onSave={handleSave} />
      </div>

      <PrimaryTitle>Логи аутентификации</PrimaryTitle>

      <div className={classes.responsiveTableWrapper}>
        {isLoading && <div>Загрузка логов аутентификации...</div>}
        {isError && (
          <div>
            Ошибка при загрузке логов: {error?.message || JSON.stringify(error)}
          </div>
        )}
        {!isLoading && !isError && (
          <PrimaryTable
            columns={columns}
            rows={authLogs}
            enableFilter={true}
            enablePagination={true}
            rowsPerPageOptions={[10, 20, 50]}
          />
        )}
      </div>
    </div>
  );
};

export default Profile;
