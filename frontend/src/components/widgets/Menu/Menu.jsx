/* src/components/layout/Menu.jsx */
import React, { useState } from "react";
import { Link } from "react-router-dom";
import classes from "./menu.module.scss";

const Menu = ({ items, rates, collapsed = false }) => {
  const [isOpen, setIsOpen] = useState(false); // мобильное бургер-меню

  const toggleMenu = () => setIsOpen(!isOpen);
  const closeMenu = () => setIsOpen(false);

  return (
    <>
      {/* Бургер — виден только на мобилке через CSS */}
      <button
        className={classes.burger}
        onClick={toggleMenu}
        aria-label="Toggle menu"
        aria-expanded={isOpen}
      >
        <span className={isOpen ? classes.burgerLineActive : classes.burgerLine}></span>
        <span className={isOpen ? classes.burgerLineActive : classes.burgerLine}></span>
        <span className={isOpen ? classes.burgerLineActive : classes.burgerLine}></span>
      </button>

      <nav
        id="app-sidebar-nav"
        className={`${classes.menu} ${isOpen ? classes.open : ""} ${
          collapsed ? classes.collapsed : ""
        }`}
      >
        <ul>
          {items.map((item) => (
            <li key={item.id || item.path} onClick={closeMenu}>
              <Link to={item.path} title={item.name}>
                <img src={item.icon} alt="" aria-hidden="true" />
                {!collapsed && <span className={classes.label}>{item.name}</span>}
              </Link>
            </li>
          ))}
        </ul>

        {/* Курсы валют — оставим только в мобильном меню, как было */}
        {rates && (
          <div className={classes.mobileRates}>
            <h4>Курсы валют</h4>
            <p>
              USDT: <strong>{rates.usdt ?? "–"}</strong>
            </p>
            <p>
              TRX: <strong>{rates.trx ?? "–"}</strong>
            </p>
          </div>
        )}
      </nav>
    </>
  );
};

export default Menu;
