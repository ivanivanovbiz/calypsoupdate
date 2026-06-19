import { useAppSelector } from "../../store/hooks";
import { ThemeContext } from "../../providers/ThemeProvider.tsx";
import { useContext, useState, useEffect } from "react";

interface FooterProps {
  hideLogo?: boolean;
}

const Footer = ({ hideLogo = false }: FooterProps = {}) => {
  const { orderData } = useAppSelector((state) => state.transaction);
  const themeContext = useContext(ThemeContext);
  const [lightLogo, setLightLogo] = useState<string>("");
  const [darkLogo, setDarkLogo] = useState<string>("");

  const showLogo = import.meta.env.VITE_SHOW_LOGO;



  if (!themeContext) {
    throw new Error("Footer must be used within a ThemeProvider");
  }

  const { isDarkMode } = themeContext;

  // Загружаем локальные логотипы
  useEffect(() => {
    const loadLogos = async () => {
      try {
        const brandStyle = import.meta.env.VITE_STYLE || "default";
        const lightLogoModule = await import(
          `../../assets/brand/${brandStyle}/logo-light.svg`
        );
        const darkLogoModule = await import(
          `../../assets/brand/${brandStyle}/logo-dark.svg`
        );

        setLightLogo(lightLogoModule.default);
        setDarkLogo(darkLogoModule.default);
      } catch {
        // Ошибки загрузки логотипов в продакшене подавляются без логов в консоль
      }
    };

    loadLogos();
  }, []);

  // Default logo fallback
  const defaultLogo = isDarkMode ? darkLogo : lightLogo;

  // Function to get logo URL
  const getLogoUrl = () => {
    // Проверяем, пришел ли `logo_url` с бэка
    // Если есть, можно показывать его; если нет – показываем старую логику
    if (orderData?.logo_url) {
      return orderData.logo_url;
    }

    // Если локальные логотипы еще не загрузились, показываем пустую строку
    if (!lightLogo || !darkLogo) {
      return "";
    }

    return isDarkMode ? darkLogo : lightLogo;
  };

  return (
    <div className="footer mt-2 mb-6 gap-4 grid">
      <div
        className={`${showLogo === 'show' && !hideLogo ? 'block' : 'hidden'} logo mx-auto !mt-10`}
        style={{ height: "25px", width: "95px" }}
      >
        {getLogoUrl() && (
          <img
            src={getLogoUrl()}
            alt="Logo"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = defaultLogo;
            }}
          />
        )}
      </div>

     <div className="flex items-center justify-center gap-3">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 0L14.908 8.292L24 12L14.908 15.708L12 24L9.092 15.708L0 12L9.092 8.292L12 0Z" fill="#1D4ED8"/>
          <path d="M12 3L13.416 8.784L18 10.2L13.416 11.616L12 17.4L10.584 11.616L6 10.2L10.584 8.784L12 3Z" fill="#FFFFFF"/>
        </svg>
        <span className="text-[14px] font-semibold text-gray-light dark:text-gray-dark">
          PCI DSS Compliant
        </span>
      </div>


    </div>
  );
};

export default Footer;
