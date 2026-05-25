import React, { useState, useEffect } from 'react';
import { PrimaryButton, PrimaryInput } from '../../../../components/ui';
import classes from './AddIp.module.scss';

import {
  useGetAllowedIpsQuery,
  useAddAllowedIpMutation,
  useDeleteAllowedIpMutation,
  useUpdateAllowedIpMutation, // <--- Добавляем мутацию для обновления
} from '../../../../api/ip';

import { useGetMeQuery } from '../../../../api/auth';

const AddIp = ({ userId: propUserId }) => {
  const [newIp, setNewIp] = useState('');
  // selectedIpId теперь будет использоваться для хранения ID единственного IP, если он есть
  const [existingIpId, setExistingIpId] = useState(null); // ID существующего IP
  const [existingIpAddress, setExistingIpAddress] = useState(''); // Адрес существующего IP

  const { data: userData, isLoading: isAuthUserLoading, isError: isAuthUserError } = useGetMeQuery(
    undefined,
    { skip: !!propUserId }
  );

  const currentUserId = propUserId || userData?.id;

  const {
    data: ipList, // ipList будет массивом из 0 или 1 элемента
    isLoading: isIpsLoading,
    isError: isIpsError,
  } = useGetAllowedIpsQuery(currentUserId, { skip: !currentUserId });

  // Мутации
  const [addIp, { isLoading: isAdding, isError: addError }] = useAddAllowedIpMutation();
  const [deleteIp, { isLoading: isDeleting, isError: deleteError }] = useDeleteAllowedIpMutation();
  const [updateIp, { isLoading: isUpdating, isError: updateError }] = useUpdateAllowedIpMutation(); // <--- Новая мутация

  // Эффект для инициализации состояния IP при загрузке или изменении ipList
  useEffect(() => {
    console.log(ipList);
    
    if (ipList && ipList.length > 0) {
      const ip = ipList[0];
      setExistingIpId(ip.id);
      setExistingIpAddress(ip.ip_adress); // Используйте ip_adress как в вашей модели
      setNewIp(ip.ip_adress); // Предзаполняем поле ввода существующим IP
    } else {
      setExistingIpId(null);
      setExistingIpAddress('');
      setNewIp(''); // Очищаем поле, если IP нет
    }
  }, [ipList]);

  const handleAddOrUpdateIp = async () => {
    if (!currentUserId) {
      alert('Ошибка: ID пользователя недоступен для добавления/обновления IP.');
      return;
    }
    if (newIp.trim() === '') {
      alert('Пожалуйста, введите IP-адрес.');
      return;
    }

    try {
        console.log(existingIpId);
        
      if (existingIpId) {
        // Если IP уже существует, обновляем его
        await updateIp({ id: existingIpId, ip_adress: newIp }).unwrap();
        alert('IP-адрес успешно обновлен!');
      } else {
        // Если IP нет, добавляем новый
        await addIp({ user: currentUserId, ip_adress: newIp }).unwrap();
        alert('IP-адрес успешно добавлен!');
      }
      // После добавления/обновления данные будут автоматически ревалидированы RTK Query
      // и useEffect обновит состояния existingIpId/Address
    } catch (error) {
      console.error('Ошибка при операции с IP:', error);
      alert(`Не удалось выполнить операцию с IP-адресом: ${error.data?.detail || error.message || 'Неизвестная ошибка'}`);
    }
  };

  const handleDeleteIp = async () => {
    if (!currentUserId) {
      alert('Ошибка: ID пользователя недоступен для удаления IP.');
      return;
    }
    if (!existingIpId) {
      alert('Нет IP-адреса для удаления.');
      return;
    }
    try {
      await deleteIp({ id: existingIpId, userId: currentUserId }).unwrap();
      alert('IP-адрес успешно удален!');
      // Состояния будут сброшены через useEffect после ревалидации данных
    } catch (error) {
      console.error('Ошибка при удалении IP:', error);
      alert(`Не удалось удалить IP-адрес: ${error.data?.detail || error.message || 'Неизвестная ошибка'}`);
    }
  };

  if (!propUserId && isAuthUserLoading) {
    return <p className={classes.infoText}>Загрузка данных текущего пользователя...</p>;
  }

  if (!propUserId && isAuthUserError) {
    return <p className={`${classes.infoText} ${classes.errorText}`}>Ошибка загрузки данных текущего пользователя.</p>;
  }

  if (!currentUserId) {
    return <p className={`${classes.infoText} ${classes.errorText}`}>Не удалось определить ID пользователя.</p>;
  }

  if (isIpsLoading) {
    return <p className={classes.infoText}>Загрузка IP-адресов пользователя...</p>;
  }

  return (
    <div className={classes.addIpContainer}>
      {!propUserId && <h3 className={classes.title}>Управление IP-адресами</h3>}
      {propUserId && <h3 className={classes.title}>IP-адреса пользователя ID: {propUserId}</h3>}

      <div className={classes.section}>
        <p className={classes.label}>
          {existingIpAddress ? 'Изменить текущий IP:' : 'Добавить IP:'}
        </p>
        <div className={classes.inputGroup}>
          <PrimaryInput
            type="text"
            placeholder="Введите IP-адрес"
            value={newIp}
            onChange={(e) => setNewIp(e.target.value)}
            className={classes.miniInputField}
          />
          <PrimaryButton
            onClick={handleAddOrUpdateIp}
            disabled={isAdding || isUpdating}
            className={classes.miniButton}
          >
            {isAdding || isUpdating ? 'Сохранение...' : (existingIpId ? 'Обновить IP' : 'Добавить IP')}
          </PrimaryButton>
        </div>
        {(addError || updateError) && (
          <p className={classes.errorMessage}>Ошибка: {(addError || updateError)?.message}</p>
        )}
      </div>

      <hr className={classes.divider} />

      {/* Секция удаления IP */}
      <div className={classes.section}>
        <p className={classes.label}>
          {existingIpId ? `Текущий IP: ${existingIpAddress}` : 'Нет добавленных IP.'}
        </p>
        <PrimaryButton
          onClick={handleDeleteIp}
          disabled={isDeleting || !existingIpId} // Отключаем, если нет IP для удаления
          className={classes.miniButton}
        >
          {isDeleting ? 'Удаление...' : 'Удалить IP'}
        </PrimaryButton>
        {deleteError && <p className={classes.errorMessage}>Ошибка: {deleteError.message}</p>}
        {isIpsError && <p className={`${classes.infoText} ${classes.errorText}`}>Ошибка получения IP.</p>}
      </div>
    </div>
  );
};

export default AddIp;