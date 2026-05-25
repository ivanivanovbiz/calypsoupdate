import React, { useState, useRef, useEffect } from 'react';
import DatePicker from 'react-datepicker';
import "react-datepicker/dist/react-datepicker.css";
import classes from './DateDropdown.module.scss';
import calendarIcon from '../../../assets/icons/home.svg';
import swipedown from "../../../assets/icons/swipedown.svg";

const DateDropdown = ({ onApplyTodayFilter }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [selected, setSelected] = useState('Сегодня');
  const [showCalendar, setShowCalendar] = useState(false);
  const [startDate, setStartDate] = useState(null);
  const dropdownRef = useRef(null);
  const calendarRef = useRef(null);

  const toggleDropdown = () => {
    setIsOpen(!isOpen);
    if (isOpen) {
      setShowCalendar(false);
    }
  };

  // Закрываем дропдаун и календарь при клике вне них
  const handleClickOutside = (e) => {
    if (
      dropdownRef.current && !dropdownRef.current.contains(e.target) &&
      calendarRef.current && !calendarRef.current.contains(e.target)
    ) {
      setIsOpen(false);
      setShowCalendar(false);
    }
  };

  useEffect(() => {
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <>
      <div className={classes.wrapper} ref={dropdownRef}>
        <button className={classes.toggleButton} onClick={toggleDropdown}>
          <img src={calendarIcon} alt="calendar" />
          <span>{selected}</span>
        </button>

        {isOpen && (
          <div className={classes.dropdown}>
            <div
              className={classes.option}
              onClick={() => {
                setSelected('Сегодня');
                setShowCalendar(false);
              }}
            >
              Сегодня
            </div>

            <div
              className={classes.option1}
              onClick={() => setShowCalendar(true)}
            >
              Настроить промежуток
              <img className={classes.swipedown} src={swipedown} alt="" />
            </div>

            <div className={classes.buttons}>
              <button
                className={classes.reset}
                onClick={() => {
                  onApplyTodayFilter(false);
                  setIsOpen(false);
                  setShowCalendar(false);
                }}
              >
                Сбросить
              </button>
              <button
                className={classes.apply}
                onClick={() => {
                  onApplyTodayFilter(true);
                  setIsOpen(false);
                  setShowCalendar(false);
                }}
              >
                Применить
              </button>
            </div>
          </div>
        )}
      </div>

      {showCalendar && (
        <div
          className={classes.calendarPopup}
          ref={calendarRef}
          style={{
            position: 'absolute',
            top: dropdownRef.current
              ? dropdownRef.current.getBoundingClientRect().bottom + window.scrollY
              : 0,
            left: dropdownRef.current
              ? dropdownRef.current.getBoundingClientRect().right + 180 + window.scrollX
              : 0,
            zIndex: 1000,
          }}
        >
          <DatePicker
            selected={startDate}
            onChange={(date) => setStartDate(date)}
            inline
          />
        </div>
      )}
    </>
  );
};

export default DateDropdown;
