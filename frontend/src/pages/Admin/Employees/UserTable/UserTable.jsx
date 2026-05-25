import React, { useState, useMemo } from "react";
import classes from "./userTable.module.scss";
import { useGetUsersQuery } from "@/api/users";
import AddIp from "../AddIp/AddIp";
import EditUserModal from "../../../../components/widgets/EditUserModal/EditUserModal";
import PrimaryTable from "../../../../components/widgets/PrimaryTable/PrimaryTable";
import { ru } from "date-fns/locale";
import { parseISO, format } from "date-fns";
import { useGetMeQuery } from "../../../../api/auth";
import editIcon from "../../../../assets/icons/edit-button-svgrepo-com.svg";
const roleKey = (role) => String(role || "").trim().toLowerCase();
const workerRoles = new Set(["worker", "сотрудник"]);
const adminRoles = new Set(["admin", "superadmin", "админ", "администратор"]);

const isWorkerRole = (role) => workerRoles.has(roleKey(role));
const isAdminRole = (role) => adminRoles.has(roleKey(role));

const UserTable = ({ roleGroup = "workers" }) => {
  // ── hooks всегда на верхнем уровне и в одном и том же порядке ───────────────
  const { data: users = [], isLoading, error } = useGetUsersQuery();
  const [editingUser, setEditingUser] = useState(null);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const { data: me } = useGetMeQuery();
  const isAdmin = adminRoles.has(roleKey(me?.role));

  const visibleUsers = useMemo(
    () =>
      users.filter((user) =>
        roleGroup === "admins" ? isAdminRole(user.role) : isWorkerRole(user.role)
      ),
    [users, roleGroup]
  );

  // форматтеры лучше не вызывать хуки внутри, только функции
  const columns = useMemo(() => [
    { header: "ID", accessor: "id" },
    { header: "Имя", accessor: "full_name" },
    {
      header: "Роль",
      accessor: "role",
      render: (value, row) => (
        <>
          {value}
          {value === "Сотрудник" && row.percent && (
            <span className={classes.managerTag}>{row.percent}%</span>
          )}
        </>
      ),
    },
    { header: "Email", accessor: "email" },
    { header: "Процент", accessor: "percent", render: (v) => v || "-" },
    { header: "Telegram ID", accessor: "telegram_id", render: (v) => v || "-" },
    {
      header: "Последний вход",
      accessor: "last_login",
      render: (v) => (v ? format(parseISO(v), "dd.MM.yyyy HH:mm", { locale: ru }) : "-"),
    },
    {
      header: "Блок",
      accessor: "is_active",
      render: (v) => (v ? "Активный" : "Не активный"),
    },
    {
      header: "Действия",
      accessor: "actions",
      render: (_, row) => (
        <img src={editIcon} alt="Edit" className={classes.editIcon} onClick={() => setEditingUser(row)} style={{width: 20,height: 20}}/>
        // <button className={classes.actionButton} onClick={() => setEditingUser(row)}>
        //   Редактировать
        // </button>
      ),
    },
  ], [classes.managerTag]);

  const roleOptions = useMemo(() => {
    const set = new Set(visibleUsers.map((u) => u.role).filter(Boolean));
    return Array.from(set);
  }, [visibleUsers]);

  const activeOptions = ["Активный", "Не активный"];
  const toActiveLabel = (boolVal) => (boolVal ? "Активный" : "Не активный");

  const filterConfig = useMemo(
    () => [
      "id",
      "full_name",
      { role: roleOptions.length ? roleOptions : ["Админ", "Сотрудник", "Модератор"] },
      "email",
      "telegram_id",
      { is_active: activeOptions },
    ],
    [roleOptions]
  );

  const normalizedRows = useMemo(
    () =>
      visibleUsers.map((u) => ({
        ...u,
        is_active: toActiveLabel(Boolean(u.is_active)),
      })),
    [visibleUsers]
  );

  // ── только один return, без ранних выходов ──────────────────────────────────
  return (
    <div className={classes.container}>
      {isLoading && <p className={classes.loading}>Загрузка...</p>}
      {error && <p className={classes.error}>Ошибка загрузки данных</p>}

      {!isLoading && !error && (
        <PrimaryTable
          columns={columns}
          rows={normalizedRows}
          filterConfig={filterConfig}
          enableFilter={true}
          enablePagination={true}
        />
      )}

      {editingUser && (
        <EditUserModal
          user={editingUser}
          isAdmin={isAdmin}
          onClose={() => setEditingUser(null)}
          onSave={(updatedUser) => {
            console.log("Сохраняем:", updatedUser);
            setEditingUser(null);
          }}
        />
      )}

      {selectedUserId && (
        <div className={classes.modalOverlay}>
          <div className={classes.modalContent}>
            <button
              className={classes.closeModalButton}
              onClick={() => setSelectedUserId(null)}
            >
              &times;
            </button>
            <AddIp userId={selectedUserId} />
          </div>
        </div>
      )}
    </div>
  );
};

export default UserTable;
