import React, { useEffect, useState } from "react";
import classes from "./login.module.scss";
import logopng from "@/assets/icons/logo-calypso-clean.png";

import { PrimaryInput, PrimaryCheckbox, PrimaryButton } from "@/components/ui";
import { useLoginMutation, useLazyGetMeQuery } from "@/api/auth";
import { useNavigate } from "react-router-dom";

const roleToBasePath = (user) => {
  if (!user) return "/id/login";
  if (user.role === "superadmin") return "/superadmin";
  if (user.role === "admin") return "/administration";
  if (user.role === "worker") return "/trader";
  if (user.role === "merchant") return "/merchant";
  if (user.role === "partner") return "/partner";
  return "/id/login";
};

const Login = () => {
  const [login, { isLoading, error }] = useLoginMutation();
  const [fetchMe, { isFetching: isMeFetching, error: meError }] = useLazyGetMeQuery();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("accessToken");
    if (!token) return;

    fetchMe()
      .unwrap()
      .then((meData) => {
        navigate(roleToBasePath(meData), { replace: true });
      })
      .catch((err) => {
        console.error("Не удалось получить профиль после входа:", err);
      });
  }, [fetchMe, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const response = await login({ email, password }).unwrap();

      localStorage.setItem("accessToken", response.access);
      localStorage.setItem("refreshToken", response.refresh);
      if (rememberMe) localStorage.setItem("rememberMe", "1");
      else localStorage.removeItem("rememberMe");

      const meData = await fetchMe().unwrap();
      navigate(roleToBasePath(meData), { replace: true });
    } catch (err) {
      console.error("Ошибка входа:", err);
    }
  };

  return (
    <div className={classes.login}>
      <div className={classes.login_content}>
        <img src={logopng} alt="Логотип" className={classes.logo} />
        <form className={classes.login_form} onSubmit={handleSubmit}>
          <PrimaryInput
            label="Почта"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <PrimaryInput
            label="Пароль"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <PrimaryCheckbox
            label="Запомнить меня"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
          />

          {(error || meError) && (
            <p style={{ color: "red", marginBottom: 10 }}>
              {error ? "Неверная почта или пароль" : "Не удалось получить профиль"}
            </p>
          )}

          <PrimaryButton type="submit" disabled={isLoading || isMeFetching}>
            {isLoading || isMeFetching ? "Входим..." : "Войти"}
          </PrimaryButton>
        </form>
      </div>
    </div>
  );
};

export default Login;
