import React, { useState, useRef, useEffect, useContext } from "react";
import { useTranslation } from "react-i18next";
import LanguageIcon from "../../assets/icons/LanguageIcon";
import CheckLanIcon from "../../assets/icons/CheckLanIcon.tsx";
import { ThemeContext } from "../../providers/ThemeProvider.tsx";
import "./LanguageSwitcher.css";

const LanguageSwitcher: React.FC = () => {
  const { i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const changeLanguage = (lng: string) => {
    i18n.changeLanguage(lng);
    setIsOpen(false); // Close menu after selecting language
  };

  const toggleDropdown = () => {
    setIsOpen(!isOpen);
  };

  const handleClickOutside = (event: MouseEvent) => {
    if (
      dropdownRef.current &&
      !dropdownRef.current.contains(event.target as Node)
    ) {
      setIsOpen(false);
    }
  };

  useEffect(() => {
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);
  const themeContext = useContext(ThemeContext);

  if (!themeContext) {
    throw new Error("ThemeSwitcher must be used within a ThemeProvider");
  }

  const { isDarkMode } = themeContext;

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [isDarkMode]);
  const currentLang = (i18n.language || "ru").toLowerCase();
  const currentLabel = currentLang.toUpperCase();

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={toggleDropdown}
        className="flex items-center bg-transparent border-none text-lightText dark:text-darkText cursor-pointer gap-1"
      >
        <LanguageIcon className="text-accent" />
        <span className="text-[13px] font-extrabold">{currentLabel}</span>
      </button>
      {isOpen && (
        <ul className="absolute top-full mt-2 right-0 z-50 bg-lightBackground dark:bg-base-dark text-lightText dark:text-darkText details-block w-[132px]  rounded-2xl">
          <li
            onClick={() => changeLanguage("ru")}
            className="px-3 py-2 cursor-pointer hover:bg-whiteDefault transition-all rounded-t-2xl border-whiteDefault border-2 dark:border-darkBorder dark:hover:bg-darkBorder border-b active:bg-gray-200 flex items-center justify-between"
          >
            <span className="font-bold">RU</span>
            {i18n.language === "ru" && (
              <div className="h-2.5">
                {" "}
                <CheckLanIcon darkTheme={isDarkMode} />
              </div>
            )}
          </li>
          <li
            onClick={() => changeLanguage("kz")}
            className="px-3 py-2 cursor-pointer border-whiteDefault border-x-2 border-b border-t-0 dark:border-darkBorder transition-all hover:bg-whiteDefault dark:hover:bg-darkBorder active:bg-gray-200 flex items-center justify-between"
          >
            <span className="font-bold">KZ</span>
            {i18n.language === "kz" && (
              <div className="h-2.5">
                {" "}
                <CheckLanIcon darkTheme={isDarkMode} />
              </div>
            )}
          </li>
          <li
            onClick={() => changeLanguage("tr")}
            className="px-3 py-2 cursor-pointer  border-whiteDefault border-x-2 border-b border-t-0 dark:border-darkBorder transition-all hover:bg-whiteDefault dark:hover:bg-darkBorder active:bg-gray-200 flex items-center justify-between"
          >
            <span className="font-bold">TR</span>
            {i18n.language === "tr" && (
              <div className="h-2.5">
                {" "}
                <CheckLanIcon darkTheme={isDarkMode} />
              </div>
            )}
          </li>
          <li
            onClick={() => changeLanguage("es")}
            className="px-3 py-2 cursor-pointer  border-whiteDefault border-x-2 border-b border-t-0 dark:border-darkBorder transition-all hover:bg-whiteDefault dark:hover:bg-darkBorder active:bg-gray-200 flex items-center justify-between"
          >
            <span className="font-bold">ES</span>
            {i18n.language === "es" && (
              <div className="h-2.5">
                {" "}
                <CheckLanIcon darkTheme={isDarkMode} />
              </div>
            )}
          </li>
          <li
            onClick={() => changeLanguage("az")}
            className="px-3 py-2 cursor-pointer  border-whiteDefault border-x-2 border-b border-t-0 dark:border-darkBorder transition-all hover:bg-whiteDefault dark:hover:bg-darkBorder active:bg-gray-200 flex items-center justify-between"
          >
            <span className="font-bold">AZ</span>
            {i18n.language === "az" && (
              <div className="h-2.5">
                {" "}
                <CheckLanIcon darkTheme={isDarkMode} />
              </div>
            )}
          </li>
          <li
            onClick={() => changeLanguage("ko")}
            className="px-3 py-2 cursor-pointer  border-whiteDefault border-x-2 border-b border-t-0 dark:border-darkBorder transition-all hover:bg-whiteDefault dark:hover:bg-darkBorder active:bg-gray-200 flex items-center justify-between"
          >
            <span className="font-bold">KO</span>
            {i18n.language === "ko" && (
              <div className="h-2.5">
                {" "}
                <CheckLanIcon darkTheme={isDarkMode} />
              </div>
            )}
          </li>
          <li
            onClick={() => changeLanguage("uz")}
            className="px-3 py-2 cursor-pointer  border-whiteDefault border-x-2 border-b border-t-0 dark:border-darkBorder transition-all hover:bg-whiteDefault dark:hover:bg-darkBorder active:bg-gray-200 flex items-center justify-between"
          >
            <span className="font-bold">UZ</span>
            {i18n.language === "uz" && (
              <div className="h-2.5">
                {" "}
                <CheckLanIcon darkTheme={isDarkMode} />
              </div>
            )}
          </li>
          <li
            onClick={() => changeLanguage("pt")}
            className="px-3 py-2 cursor-pointer  border-whiteDefault border-x-2 border-b border-t-0 dark:border-darkBorder transition-all hover:bg-whiteDefault dark:hover:bg-darkBorder active:bg-gray-200 flex items-center justify-between"
          >
            <span className="font-bold">PT</span>
            {i18n.language === "pt" && (
              <div className="h-2.5">
                {" "}
                <CheckLanIcon darkTheme={isDarkMode} />
              </div>
            )}
          </li>
          <li
            onClick={() => changeLanguage("hi")}
            className="px-3 py-2 cursor-pointer  border-whiteDefault border-x-2 border-b border-t-0 dark:border-darkBorder transition-all hover:bg-whiteDefault dark:hover:bg-darkBorder active:bg-gray-200 flex items-center justify-between"
          >
            <span className="font-bold">HI</span>
            {i18n.language === "hi" && (
              <div className="h-2.5">
                {" "}
                <CheckLanIcon darkTheme={isDarkMode} />
              </div>
            )}
          </li>
          <li
            onClick={() => changeLanguage("tg")}
            className="px-3 py-2 cursor-pointer  border-whiteDefault border-x-2 border-b border-t-0 dark:border-darkBorder transition-all hover:bg-whiteDefault dark:hover:bg-darkBorder active:bg-gray-200 flex items-center justify-between"
          >
            <span className="font-bold">TG</span>
            {i18n.language === "tg" && (
              <div className="h-2.5">
                {" "}
                <CheckLanIcon darkTheme={isDarkMode} />
              </div>
            )}
          </li>
          <li
            onClick={() => changeLanguage("ky")}
            className="px-3 py-2 cursor-pointer  border-whiteDefault border-x-2 border-b border-t-0 dark:border-darkBorder transition-all hover:bg-whiteDefault dark:hover:bg-darkBorder active:bg-gray-200 flex items-center justify-between"
          >
            <span className="font-bold">KY</span>
            {i18n.language === "ky" && (
              <div className="h-2.5">
                {" "}
                <CheckLanIcon darkTheme={isDarkMode} />
              </div>
            )}
          </li>
          <li
            onClick={() => changeLanguage("en")}
            className="px-3 py-2 cursor-pointer rounded-b-2xl border-whiteDefault border-2 border-t-0 dark:border-darkBorder transition-all hover:bg-whiteDefault dark:hover:bg-darkBorder active:bg-gray-200 flex items-center justify-between"
          >
            <span className="font-bold">EN</span>
            {i18n.language === "en" && (
              <div className="h-2.5">
                {" "}
                <CheckLanIcon darkTheme={isDarkMode} />
              </div>
            )}
          </li>
        </ul>
      )}
    </div>
  );
};

export default LanguageSwitcher;
