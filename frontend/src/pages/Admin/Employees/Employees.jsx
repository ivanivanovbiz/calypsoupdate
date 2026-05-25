import React, { useState } from "react";
import { PrimaryTitle } from "../../../components/ui/typography";
import { PrimaryButton } from "../../../components/ui/";
import classes from "./employees.module.scss";
import UserTable from "./UserTable/UserTable";
import AddEmployees from "./AddEmployees/AddEmployees";
import plus from "../../../assets/icons/whiteplus.svg"
import { useGetMeQuery } from "../../../api/auth";

export const Employees = () => {
  const [isModal, setIsModal] = React.useState(false);
  const [isModalPass, setIsModalPass] = useState(false)
  const [password, setPassword] = useState('')
  const [activeGroup, setActiveGroup] = useState("workers");
  const {data} = useGetMeQuery()
  const isAdmin = data?.role === 'superadmin'
  
  return (
    <div>
      <div className={classes.header}>
        <PrimaryTitle>Пользователи</PrimaryTitle>
        <PrimaryButton className={classes.hideOnMobile}
          style={{ width: 300 }} onClick={() => setIsModal(true)}>
            <img src={plus} alt="" />
          <span>Добавить {isAdmin? "пользователя":"сотрудника" }</span>
          
        </PrimaryButton>
      </div>

      <div className={classes.roleTabs} role="tablist" aria-label="Тип пользователей">
        <button
          type="button"
          className={`${classes.roleTab} ${activeGroup === "workers" ? classes.roleTabActive : ""}`}
          onClick={() => setActiveGroup("workers")}
        >
          Сотрудники
        </button>
        <button
          type="button"
          className={`${classes.roleTab} ${activeGroup === "admins" ? classes.roleTabActive : ""}`}
          onClick={() => setActiveGroup("admins")}
        >
          Администраторы
        </button>
      </div>

      <UserTable roleGroup={activeGroup} />
      {
        isModalPass ?
          <div className={classes.employees_success} >
            <div className={classes.employees_success_content}>
              <div className={classes.employees_success_close} onClick={() => setIsModalPass(false)}>Закрыть</div>
              Работник добавлен <br /> <br />
              Пароль: <span>{password}</span>
            </div>
          </div>
          : ''
      }
      {
        isModal && <AddEmployees setIsModal={setIsModal} setIsModalPass={setIsModalPass} setPassword={setPassword} isAdmin={isAdmin} />
      }
    </div>
  );
};

// export  Employees;
