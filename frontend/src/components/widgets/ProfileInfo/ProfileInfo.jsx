import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import classes from "./profileInfo.module.scss";
import { BlockTitle, PrimaryParagraph } from "@/components/ui/typography";
import { PrimaryButton, PrimaryInput } from "@/components/ui";

const ProfileInfo = () => {
  const user = useSelector((state) => state.auth.user);

  const [full_name, setFullName] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || "");
      setEmail(user.email || "");
    }
  }, [user]);

  const handleSubmit = (e) => {
    e.preventDefault();
    console.log("Обновить данные:", { full_name, email });
  };

  return (
    <div className={classes.profileInfo}>
      <BlockTitle>Информация о профиле</BlockTitle>
      <PrimaryParagraph style={{ marginBottom: 30 }}>
        Обновите информацию о профиле и адрес электронной почты своей учетной
        записи
      </PrimaryParagraph>

      <form onSubmit={handleSubmit}>
        <PrimaryInput label="Имя" value={full_name} onChange={(e) => setFullName(e.target.value)} />
        <PrimaryInput label="Почта" value={email} onChange={(e) => setEmail(e.target.value)} />
        <PrimaryButton>Сохранить</PrimaryButton>
      </form>
    </div>
  );
};

export default ProfileInfo;
