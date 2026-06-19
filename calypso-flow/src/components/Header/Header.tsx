import React, { useContext, useState, useEffect } from 'react';
import './Header.css';
import ThemeSwitcher from "../ThemeSwitcher/ThemeSwitcher.tsx";
import LanguageSwitcher from "../LanguageSwitcher/LanguageSwitcher.tsx";
import { useTranslation } from 'react-i18next';
import { ThemeContext } from '../../providers/ThemeProvider';
import { useAppSelector } from '../../store/hooks';

const Header: React.FC = () => {
    const themeContext = useContext(ThemeContext);
    const { orderData } = useAppSelector((state) => state.transaction);
    const { t } = useTranslation();
    const [lightLogo, setLightLogo] = useState<string>('');
    const [darkLogo, setDarkLogo] = useState<string>('');

    const isDarkMode = themeContext?.isDarkMode || false;

    // Загружаем локальные логотипы
    useEffect(() => {
        const brandStyle = import.meta.env.VITE_STYLE || 'default';
        
        // Импортируем логотипы динамически
        import(`../../assets/brand/${brandStyle}/logo-light.svg`)
            .then(module => setLightLogo(module.default))
            .catch(() => setLightLogo('/src/assets/brand/default/logo-light.svg'));
            
        import(`../../assets/brand/${brandStyle}/logo-dark.svg`)
            .then(module => setDarkLogo(module.default))
            .catch(() => setDarkLogo('/src/assets/brand/default/logo-dark.svg'));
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
            return '';
        }
        
        return isDarkMode ? darkLogo : lightLogo;
    };

    return (
        <>
            {/* Desktop Header */}
            <header className="hidden lg:flex bg-lightBackground dark:bg-darkBackground text-lightText dark:text-darkText">
                <div className="container mx-auto flex items-center justify-between p-5">
                    <div className="logo" style={{ height: '25px', width: '95px' }}>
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
                    <div className="header__payment__status flex items-center">
                        <div className="circle"></div>
                        <p>{t('header.way')}</p>
                        <div className="line"></div>
                        <div
                            className={`${orderData?.state === 'success' || orderData?.state === 'finished'
                                    ? 'circle'
                                    : 'circle-with-hole'
                                }`}
                        ></div>
                        <p>{t('header.payment')}</p>
                        <div
                            className={`${orderData?.state === 'success' || orderData?.state === 'finished'
                                    ? 'line'
                                    : 'line-grey'
                                }`}
                        ></div>
                        <div
                            className={`${orderData?.state === 'success' || orderData?.state === 'finished'
                                    ? 'circle'
                                    : 'circle-grey'
                                }`}
                        ></div>
                        <p>{t('header.success')}</p>
                    </div>
                    <div className="language-theme__switcher flex items-center">
                        <ThemeSwitcher />
                        <LanguageSwitcher />
                    </div>
                </div>
            </header>
            {/* Mobile Header */}
            <header className="lg:hidden bg-lightBackground dark:bg-darkBackground text-lightText dark:text-darkText">
                <div className="container mx-auto flex flex-col items-center p-5">
                    <div className="flex items-baseline justify-between w-full">
                        <ThemeSwitcher />
                        <div className="logo mt-4">
                            {getLogoUrl() && (
                                <img
                                    className='w-[150px] md:w-auto'
                                    src={getLogoUrl()}
                                    alt="Logo"
                                    onError={(e) => {
                                        e.currentTarget.onerror = null;
                                        e.currentTarget.src = defaultLogo;
                                    }}
                                />
                            )}
                        </div>
                        <LanguageSwitcher />
                    </div>
                    <div className="header__payment__status flex items-center mt-4 w-full justify-between">
                        <div className="circle"></div>
                        <div className="line"></div>
                        <div
                            className={`${orderData?.state === 'success' || orderData?.state === 'finished'
                                    ? 'circle'
                                    : 'circle-with-hole'
                                }`}
                        ></div>
                        <div
                            className={`${orderData?.state === 'success' || orderData?.state === 'finished'
                                    ? 'line'
                                    : 'line-grey'
                                }`}
                        ></div>
                        <div
                            className={`${orderData?.state === 'success' || orderData?.state === 'finished'
                                    ? 'circle'
                                    : 'circle-grey'
                                }`}
                        ></div>
                    </div>
                </div>
            </header>
        </>
    );
};

export default Header;
