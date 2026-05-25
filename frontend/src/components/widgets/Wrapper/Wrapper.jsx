import React, { useState } from "react";
import {
  WorkerSideBar,
  WorkerHeader,
  MasterSideBar,
} from "@/components/widgets/";
import { Outlet, Navigate } from "react-router-dom";
import classes from "./wrapper.module.scss";
import { useGetMeQuery } from "@/api/auth";
import { useSelector } from "react-redux";

const Wrapper = () => {
  const accessToken = localStorage.getItem("accessToken");
  const user = useSelector((state) => state.auth.user);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const toggleMobileMenu = () => setMobileMenuOpen((prev) => !prev);
  const closeMobileMenu = () => setMobileMenuOpen(false);

  const { data: me, isFetching, isError } = useGetMeQuery(undefined, {
    skip: !accessToken,
  });

  const resolvedUser = user || me;

  if (!accessToken) {
    return <Navigate to="/id/login" replace />;
  }

  if (isFetching) {
    return <div>Загрузка...</div>;
  }

  if (isError) {
    return <Navigate to="/id/login" replace />;
  }

  if (!resolvedUser || !resolvedUser.role) {
    return <div>Загрузка данных пользователя...</div>;
  }

  if (resolvedUser.role === "superadmin" || resolvedUser.role === "admin") {
    return (
      <div className={classes.wrapper}>
        <WorkerHeader onToggleSidebar={toggleMobileMenu} />
        <div className={classes.main}>
          <MasterSideBar
            mobileOpen={mobileMenuOpen}
            onClose={closeMobileMenu}
          />
          {mobileMenuOpen && (
            <div className={classes.overlay} onClick={closeMobileMenu} />
          )}
          <div className={classes.content}>
            <Outlet />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={classes.wrapper}>
      <WorkerHeader onToggleSidebar={toggleMobileMenu} />
      <div className={classes.main}>
        <WorkerSideBar
          mobileOpen={mobileMenuOpen}
          onClose={closeMobileMenu}
        />
        {mobileMenuOpen && (
          <div className={classes.overlay} onClick={closeMobileMenu} />
        )}
        <div className={classes.content}>
          <Outlet />
        </div>
      </div>
    </div>
  );
};

export default Wrapper;
