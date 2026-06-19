import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import HttpApi from 'i18next-http-backend';

i18n
    .use(HttpApi)
    .use(initReactI18next)
    .init({
        supportedLngs: ['ru','kz','uz','en','tr','az','es','ko','pt','hi','tg','ky'],
        load: 'languageOnly',
        cleanCode: true,
        lng: 'ru',
        fallbackLng: 'ru',
        // Логи i18next включаем только в dev-режиме
        debug: import.meta.env.DEV,
        react: {
            useSuspense: false,
        },
        backend: {
            loadPath: '/locales/{{lng}}/translation.json',
        },
    });

export default i18n;
