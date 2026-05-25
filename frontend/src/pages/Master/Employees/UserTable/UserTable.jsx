import React from "react";
import classes from "./userTable.module.scss";
import { useGetUsersQuery } from "@/api/users";

const UserTable = () => {
  const { data = [], isLoading, error } = useGetUsersQuery();
  console.log(data);
  
  if (isLoading) return <p className={classes.loading}>Загрузка...</p>;
  if (error) return <p className={classes.error}>Ошибка загрузки данных</p>;

  return (
    <div className={classes.container}>
      <div className={classes.top}>
        <select className={classes.dropdown}>
          <option>10 строк</option>
          <option>25 строк</option>
          <option>50 строк</option>
        </select>
        <button className={classes.filterBtn}>Показать фильтры</button>
      </div>

      <div className={classes.tableWrapper}>
        <table className={classes.table}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Имя</th>
              <th>Роль</th>
              <th>Email</th>
              <th>Процент</th>
              <th>Telegram ID</th>
              <th>IP address</th>
            </tr>
          </thead>
          <tbody>
            {data.map((user) => (
              <tr key={user.id}>
                <td>{user.id}</td>
                <td>{user.full_name}</td>
                <td>
                  {user.role}
                  {user.role === "Сотрудник" && user.percent && (
                    <span className={classes.managerTag}>{user.percent}%</span>
                  )}
                </td>
                <td>{user.email}</td>
                <td>{user.percent || "-"}</td>
                <td>{user.telegram_id || "-"}</td>
                <td>{user.telegram_id || "-"}</td> 
              </tr> 
            ))}
          </tbody>
        </table>
      </div>

      <div className={classes.pagination}>
        <button className={classes.navBtn}>Назад</button>
        <span>1</span>
        <button className={classes.navBtn}>Вперед</button>
      </div>
    </div>
  );
};

export default UserTable;
