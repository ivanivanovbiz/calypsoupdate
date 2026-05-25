import React, { useState } from 'react';
import { PrimaryTitle } from '../../../components/ui/typography';
import classes from './bankdetails.module.scss';
import BankDetailsPage from '../../../components/widgets/BankDetailsPage/BankDetailsPage';
import { PrimaryInput } from '../../../components/ui';
import Pagination from '../../../components/widgets/Pagination/Pagination';
import AddCardModal from '../../../components/widgets/AddCardModal/AddCardModal';
import AddAccountModal from '../../../components/widgets/AddAccountModal/AddAccountModal';
import { useGetBankDetailsQuery } from '../../../api/bank_details';
const cardList = [
  {
    id: '101',
    name: 'Сорокин Павел',
    limit: 14120,
    turnover: 14608,
    rest: -488.82,
    activity: '18 мая 2025 22:23',
    phone: '+7 999 609 23 47',
  },
  {
    id: '102',
    name: 'Иванов Алексей',
    limit: 10000,
    turnover: 7200,
    rest: 2800,
    activity: '19 мая 2025 10:45',
    phone: '+7 900 123 45 67',
  },
  {
    id: '103',
    name: 'Петров Николай',
    limit: 8000,
    turnover: 6000,
    rest: 2000,
    activity: '17 мая 2025 09:10',
    phone: '+7 901 555 33 44',
  },
  {
    id: '104',
    name: 'Сидоров Андрей',
    limit: 9000,
    turnover: 4000,
    rest: 5000,
    activity: '20 мая 2025 13:22',
    phone: '+7 902 333 11 22',
  },
  {
    id: '105',
    name: 'Кузнецова Мария',
    limit: 11000,
    turnover: 10500,
    rest: 500,
    activity: '18 мая 2025 22:23',
    phone: '+7 903 987 65 43',
  },
  {
    id: '106',
    name: 'Тест Пользователь',
    limit: 1000,
    turnover: 200,
    rest: 800,
    activity: '20 мая 2025 09:00',
    phone: '+7 901 000 00 00',
  },
  {
    id: '107',
    name: 'Новый Клиент',
    limit: 12000,
    turnover: 6000,
    rest: 6000,
    activity: '21 мая 2025 11:11',
    phone: '+7 904 111 22 33',
  },
];

export const BankDetails = () => {
  const [selectedOption, setSelectedOption] = useState('6 строк');
  const [currentPage, setCurrentPage] = useState(1);
  const [employeeId, setEmployeeId] = useState('');
  const [isCardModalOpen, setIsCardModalOpen] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);

  const itemsPerPage = parseInt(selectedOption) || 6;

  const filteredList = cardList.filter((card) =>
    card.id.includes(employeeId.trim())
  );

  const totalPages = Math.ceil(filteredList.length / itemsPerPage);
  const start = (currentPage - 1) * itemsPerPage;
  const end = start + itemsPerPage;
  const currentCards = filteredList.slice(start, end);

  const { data, isLoading, isError, error } = useGetBankDetailsQuery()
  console.log(data);
  

  return (
    <div className={classes.pageWrapper}>
      <div className={classes.header}>
        <PrimaryTitle>Реквизиты</PrimaryTitle>
      </div>

      <div className={classes.filters}>
        <div style={{ flexGrow: 1, minWidth: '200px' }}>
          <PrimaryInput
            className={classes.setInput}
            placeholder="ID сотрудника"
            value={employeeId}
            onChange={(e) => {
              setEmployeeId(e.target.value);
              setCurrentPage(1);
            }}
          />
        </div>
      </div>


      <BankDetailsPage currentCards={data ? data.results : []} />

      <div className={classes.pagination}>
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={(page) => {
            if (page >= 1 && page <= totalPages) {
              setCurrentPage(page);
            }
          }}
        />
      </div>

      {isCardModalOpen && <AddCardModal onClose={() => setIsCardModalOpen(false)} />}
      {isAccountModalOpen && <AddAccountModal onClose={() => setIsAccountModalOpen(false)} />}
    </div>
  );
};

export default BankDetails;
