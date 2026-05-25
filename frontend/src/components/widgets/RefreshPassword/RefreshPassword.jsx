import React from "react";
import classes from "./refreshPassword.module.scss";
import { BlockTitle, PrimaryParagraph } from "@/components/ui/typography";
import { PrimaryButton, PrimaryInput } from "@/components/ui";
const RefreshPassword = () => {
  return (
    <div className={classes.refreshPassword}>
      <BlockTitle>Обновить пароль</BlockTitle>
      <PrimaryParagraph style={{ marginBottom: 30 }}>
        Используйте длинный случайный пароль для защиты аккаунта
      </PrimaryParagraph>
      <form>
        <PrimaryInput label="Новый пароль" />
        <PrimaryInput label="Подтвердите пароль" />
        <PrimaryButton>
            Сохранить
        </PrimaryButton>
      </form>
    </div>
  );
};

export default RefreshPassword;
