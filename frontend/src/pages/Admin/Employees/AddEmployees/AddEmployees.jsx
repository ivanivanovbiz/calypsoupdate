import React, { useState } from "react";
import classes from "./AddEmployees.module.scss";
import LineInput from "../../../../components/ui/LineInput/LineInput";
import { PrimaryButton } from "../../../../components/ui";
import { useCreateUserAdminMutation } from "@/api/users";
import PrimarySelect from "../../../../components/ui/PrimarySelect/PrimarySelect";
import { useGetMethodTypesQuery } from "@/api/merchants";

const ROLE_OPTIONS = [
  { value: "admin", label: "Администратор" },
  { value: "worker", label: "Работник" },
];

const getMethodTypeSlug = (type) =>
  String(type?.slug ?? type?.code ?? type?.value ?? type?.id ?? "").toLowerCase();

const AddEmployees = ({ setIsModal, setIsModalPass, setPassword, isAdmin }) => {
  const { data: methodTypes = [] } = useGetMethodTypesQuery();
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    role: "worker",
    percent: "",
    allowed_method_type_ids: [],
  });

  const [createUserAdmin, { isLoading, error }] = useCreateUserAdminMutation();

  const handleMethodTypeToggle = (slug) => {
    setFormData((prev) => {
      const current = Array.isArray(prev.allowed_method_type_ids) ? prev.allowed_method_type_ids : [];
      return {
        ...prev,
        allowed_method_type_ids: current.includes(slug)
          ? current.filter((item) => item !== slug)
          : [...current, slug],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const { full_name, email, percent } = formData;
    if (!full_name || !email || !percent) {
      alert("Пожалуйста, заполните все поля");
      return;
    }

    try {
      const response = await createUserAdmin(formData).unwrap();
      setPassword(response.password);
      setFormData({
        full_name: "",
        email: "",
        role: "worker",
        percent: "",
        allowed_method_type_ids: [],
      });
      setIsModalPass(true);
      setIsModal(false);
    } catch (err) {
      console.error("Registration error:", err);
      alert(`Ошибка при добавлении работника: ${err?.data?.detail || JSON.stringify(err)}`);
    }
  };

  return (
    <div className={classes.container}>
      <div className={classes.overlay} onClick={() => setIsModal(false)} />
      <div className={classes.content}>
        <div className={classes.header}>
          <h2>Добавить работника</h2>
          <div className={classes.closeBtn} onClick={() => setIsModal(false)}>
            ×
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <LineInput
            placeholder="ФИО"
            value={formData.full_name}
            onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
          />

          <LineInput
            placeholder="Email"
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          />

          {isAdmin ? (
            <PrimarySelect
              value={formData.role}
              options={ROLE_OPTIONS}
              onChange={(e) => setFormData({ ...formData, role: e.target.value })}
            />
          ) : null}

          <LineInput
            placeholder="Процент (%)"
            type="number"
            value={formData.percent}
            onChange={(e) => setFormData({ ...formData, percent: e.target.value })}
          />

          {(isAdmin ? formData.role : "worker") === "worker" && (
            <div className={classes.methodTypesSection}>
              <div className={classes.methodTypesTitle}>Разрешенные типы методов</div>
              <div className={classes.methodTypesHint}>
                Если ничего не выбрать, сотрудник сможет работать со всеми методами.
              </div>
              <div className={classes.methodTypesList}>
                {methodTypes.map((type) => {
                  const slug = getMethodTypeSlug(type);
                  return (
                    <label key={slug} className={classes.methodTypeItem}>
                      <input
                        className={classes.methodTypeCheckbox}
                        type="checkbox"
                        checked={formData.allowed_method_type_ids.includes(slug)}
                        onChange={() => handleMethodTypeToggle(slug)}
                      />
                      <span>{slug}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <PrimaryButton type="submit" disabled={isLoading}>
            {isLoading ? "Добавление..." : "Добавить"}
          </PrimaryButton>
        </form>

        {error && (
          <p className={classes.error}>
            Ошибка: {error?.data?.detail || "Не удалось добавить работника"}
          </p>
        )}
      </div>
    </div>
  );
};

export default AddEmployees;
