import React, { useState, useEffect } from 'react';
import { PrimaryTitle } from '../../components/ui/typography';
import classes from "./bankdetails.module.scss";
import BankDetailsPage from '../../components/widgets/BankDetailsPage/BankDetailsPage/';
import wallet from "../../assets/icons/whitewallet.svg"
import plus from "../../assets/icons/whiteplus.svg"
import CustomDropdown from '../../components/widgets/CustomDropdown/CustomDropdown';
import Pagination from '../../components/widgets/Pagination/Pagination';
import DateDropdown from '../../components/widgets/DateDropdown/DateDropdown';
import AddCardModal from '../../components/widgets/AddCardModal/AddCardModal';
import AddAccountModal from '../../components/widgets/AddAccountModal/AddAccountModal';
import { useGetBankDetailsQuery } from '../../api/bank_details';

const options = ['3 строки', '6 строк', '10 строк', '15 строк', '20 строк', '25 строк'];

const BankDetails = () => {
  const [selectedOption, setSelectedOption] = useState('6 строк');
  const [currentPage, setCurrentPage] = useState(1);
  const [isCardModalOpen, setIsCardModalOpen] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);

  const { data, isLoading, isError, error } = useGetBankDetailsQuery();

  // Берём напрямую данные из API
  const cards = data?.results || [];



  const itemsPerPage = Number(selectedOption.split(' ')[0]) || 6;
  const totalPages = Math.ceil(cards.length / itemsPerPage);

  const start = (currentPage - 1) * itemsPerPage;
  const end = start + itemsPerPage;

  // Выбираем карточки для текущей страницы
  const currentCards = cards.slice(start, end);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedOption]);

  return (
    <div className={classes.pageWrapper}>
      <div className={classes.header}>
        <PrimaryTitle>Реквизиты</PrimaryTitle>
        <div className={classes.buttons}>
          <button
            className={classes.addAccount}
            onClick={() => setIsAccountModalOpen(true)}
          >
            <img src={wallet} alt="wallet icon" className={classes.icon} />
            <span className={classes.buttonText}>Добавить счёт</span>
          </button>

          {/* <button
            className={classes.addCard}
            onClick={() => setIsCardModalOpen(true)}
          >
            <img src={plus} alt="plus icon" className={classes.icon} />
            <span className={classes.buttonText}>Добавить карту</span>
          </button> */}
        </div>
      </div>

      <div className={classes.filters}>
        <div className={classes.leftFilters}>
          <DateDropdown />
        </div>

        <div className={classes.rightFilters}>
          <CustomDropdown
            options={options}
            selected={selectedOption}
            onSelect={(option) => setSelectedOption(option)}
          />
          <button className={classes.filterTextBtn}>Показать фильтры</button>
        </div>
      </div>

      {isLoading && <p>Загрузка...</p>}
      {isError && <p style={{ color: 'red' }}>Ошибка загрузки данных: {error?.message || 'Unknown error'}</p>}

      {!isLoading && !isError && (
        <>
          <BankDetailsPage currentCards={currentCards} />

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
        </>
      )}

      {isCardModalOpen && <AddCardModal onClose={() => setIsCardModalOpen(false)} />}
      {isAccountModalOpen && <AddAccountModal onClose={() => setIsAccountModalOpen(false)} />}
    </div>
  );
};

export default BankDetails;
