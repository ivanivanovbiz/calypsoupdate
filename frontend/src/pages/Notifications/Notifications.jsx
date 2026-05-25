import React from "react";
import {
  PrimaryTitle,
  BlockTitle,
  PrimaryParagraph,
} from "../../components/ui/typography";
import { PrimaryButton } from "../../components/ui";
import classes from "./Notifications.module.scss";

import { useGetMeQuery } from '../../api/auth'

const Notifications = () => {
  const { data: userData, isLoading, isError } = useGetMeQuery();

  // Base URL for the Telegram bot
  const TELEGRAM_BOT_BASE_URL = "https://t.me/adfsvddsf_bot?start=";

  if (isLoading) {
    return (
      <div>
        <PrimaryTitle>Уведомления</PrimaryTitle>
        <p>Загрузка данных пользователя...</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div>
        <PrimaryTitle>Уведомления</PrimaryTitle>
        <p>Не удалось загрузить данные пользователя. Попробуйте позже.</p>
      </div>
    );
  }

  const userIdForTelegram = userData?.telegram_id || userData?.id; 

  // Construct the full Telegram link
  const fullTelegramLink = userIdForTelegram
    ? `${TELEGRAM_BOT_BASE_URL}${userIdForTelegram}`
    : TELEGRAM_BOT_BASE_URL; 

  return (
    <div>
        <PrimaryTitle>Уведомления</PrimaryTitle>
      <a href={fullTelegramLink} target="_blank" rel="noopener noreferrer" className={classes.link}>

        <div className={classes.notifications_block}>
          <b>
            <BlockTitle>Телеграм</BlockTitle>
          </b>
          <PrimaryParagraph>
            Авторизуйтесь через телеграм, чтобы связать аккаунты.
          </PrimaryParagraph>
          <PrimaryButton>Войти через Telegram</PrimaryButton>
        </div>
      </a>
    </div>
  );
};

export default Notifications;