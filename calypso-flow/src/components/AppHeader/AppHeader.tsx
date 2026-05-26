import { useContext, useState, useEffect } from "react";
import { ThemeContext } from "../../providers/ThemeProvider";
import LanguageSwitcher from "../LanguageSwitcher/LanguageSwitcher";

interface AppHeaderProps {
  logo?: string;
  onLogoError?: () => void;
}

const AppHeader = ({ logo, onLogoError }: AppHeaderProps) => {
  const themeContext = useContext(ThemeContext);
  const [lightLogo, setLightLogo] = useState<string>("");
  const [darkLogo, setDarkLogo] = useState<string>("");

  if (!themeContext) {
    throw new Error("AppHeader must be used within a ThemeProvider");
  }

  const { isDarkMode } = themeContext;
  

  // Загружаем локальные логотипы
  useEffect(() => {
    const brandStyle = import.meta.env.VITE_STYLE || "default";

    // Импортируем логотипы динамически
    import(`../../assets/brand/${brandStyle}/logo-light.svg`)
      .then((module) => setLightLogo(module.default))
      .catch(() => setLightLogo("/src/assets/brand/default/logo-light.svg"));

    import(`../../assets/brand/${brandStyle}/logo-dark.svg`)
      .then((module) => setDarkLogo(module.default))
      .catch(() => setDarkLogo("/src/assets/brand/default/logo-dark.svg"));
  }, []);

  const getLogoUrl = () => {
    if (logo) {
      return logo;
    }

    // Если локальные логотипы еще не загрузились, показываем пустую строку
    if (!lightLogo || !darkLogo) {
      return "";
    }

    return isDarkMode ? darkLogo : lightLogo;
  };

  const defaultLogo = isDarkMode ? darkLogo : lightLogo;

  return (
    <div className="flex items-center mb-large pt-large max-w-[440px] mx-auto px-8 md:px-9">
      <div className="logo mr-auto" style={{ height: "25px", width: "95px" }}>
        {getLogoUrl() && (
          <img
            src={getLogoUrl()}
            alt="Logo"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = defaultLogo;
              onLogoError?.();
            }}
          />
        )}
      </div>
      <LanguageSwitcher />
    </div>
  );
};

export default AppHeader;
