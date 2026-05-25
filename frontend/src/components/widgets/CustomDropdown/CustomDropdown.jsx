import React, { useState, useRef, useEffect } from 'react';
import classes from './CustomDropdown.module.scss';
import swipedown from "../../../assets/icons/swipedown.svg"

const CustomDropdown = ({ options, selected, onSelect }) => {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);

    const toggleDropdown = () => setIsOpen(!isOpen);

    const handleOptionClick = (option) => {
        onSelect(option);
        setIsOpen(false);
    };

    const handleClickOutside = (e) => {
        if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
            setIsOpen(false);
        }
    };

    useEffect(() => {
        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    return (
        <div className={classes.dropdownWrapper} ref={dropdownRef}>
            <button className={classes.dropdownButton} onClick={toggleDropdown}>
                <span className={classes.dropspan}>{selected}</span>
                <img
                    src={swipedown}
                    alt="arrow"
                    className={`${classes.dropdownArrow} ${isOpen ? classes.open : ''}`}
                />
            </button>


            {isOpen && (
                <div className={classes.dropdownMenu}>
                    {options.map((option, index) => (
                        <div
                            key={index}
                            className={`${classes.dropdownItem} ${selected === option ? classes.selected : ''}`}
                            onClick={() => handleOptionClick(option)}
                        >
                            {option}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default CustomDropdown;
