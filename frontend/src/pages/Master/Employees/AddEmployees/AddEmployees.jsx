import React, { useState } from "react";
import "./AddEmployees.module.scss";
import classes from "./AddEmployees.module.scss";
import LineInput from "../../../../components/ui/LineInput/LineInput";
import { PrimaryButton } from "../../../../components/ui";
import { useCreateUserAdminMutation } from "@/api/users";
import { useGetMethodTypesQuery } from "@/api/merchants";

const getMethodTypeSlug = (type) =>
  String(type?.slug ?? type?.code ?? type?.value ?? type?.id ?? "").toLowerCase();

const AddEmployees = ({ setIsModal }) => {
  const { data: methodTypes = [] } = useGetMethodTypesQuery();
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    role: "admin",
    percent: "",
    allowed_method_type_ids: [],
  });
  const [createUserAdmin, { isLoading }] = useCreateUserAdminMutation();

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
    try {
      const response = await createUserAdmin(formData).unwrap();
      alert(`Работник добавлен\nПароль: ${response.password}`);
      setFormData({
        full_name: "",
        email: "",
        role: "admin",
        percent: "",
        allowed_method_type_ids: [],
      });
    } catch (err) {
      alert("Ошибка при добавлении работника");
    }
  };

  return (
    <div className={classes.container}>
      <div className={classes.overlay}></div>
      <div className={classes.content}>
        <div className={classes.header}>
          <h2>Добавить работника</h2>
          <div className={classes.closeBtn}>Закрыть</div>
        </div>
        <form onSubmit={handleSubmit}>
          <LineInput
            placeholder="ФИО"
            value={formData.full_name}
            onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
          />
          <LineInput
            placeholder="Email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          />
          <LineInput
            placeholder="Percent"
            value={formData.percent}
            onChange={(e) => setFormData({ ...formData, percent: e.target.value })}
          />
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
          <PrimaryButton type="submit" disabled={isLoading}>
            {isLoading ? "Добавление..." : "Добавить"}
          </PrimaryButton>
        </form>
      </div>
    </div>
  );
};

export default AddEmployees;
