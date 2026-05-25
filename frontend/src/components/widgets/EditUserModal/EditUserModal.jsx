import React, { useState, useEffect, useRef } from "react";
import classes from "./EditUserModal.module.scss";
import { PrimaryCheckbox, PrimaryButton } from "../../ui";
import {
  useEditUserMutation,
  useRegeneratePasswordMutation,
} from "@/api/users";
import { useGetMethodTypesQuery } from "@/api/merchants";

const roles = [
  { label: "Сотрудник", value: "worker" },
  { label: "Админ",     value: "admin"  },
];

const getMethodTypeSlug = (type) =>
  String(type?.slug ?? type?.code ?? type?.value ?? type?.id ?? "").toLowerCase();



const EditUserModal = ({ user, onClose, onSaved, isAdmin }) => {
  const [editUser, { isLoading, error }] = useEditUserMutation();
  const [regenPass, { isLoading: genLoading }] = useRegeneratePasswordMutation();
  const { data: methodTypes = [] } = useGetMethodTypesQuery();

  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    role: isAdmin ? "" : "worker",
    percent: "",
    telegram_id: "",
    is_active: false,
    password: "",
    deposit_target_usdt: 0,
    usdt_deposit: 0,
    usdt_collateral: 0,
    allowed_method_type_ids: [],
  });

  const [depositAdjustmentAmount, setDepositAdjustmentAmount] = useState("");
  const [adjustmentAmount, setAdjustmentAmount] = useState("");

  const [generatedPwd, setGeneratedPwd] = useState("");
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (user) {
      console.log("Editing user:", user);
      setFormData({
        full_name: user.full_name ?? "",
        email: user.email ?? "",
        role: isAdmin ? user.role ?? "worker" : "worker",
        percent: user.percent ?? "",
        telegram_id: user.telegram_id ?? "",
        is_active: user.is_active ?? false,
        deposit_target_usdt: user.deposit_target_usdt ?? 0,
        usdt_deposit: user.usdt_deposit ?? 0,
        usdt_collateral: user.usdt_collateral ?? 0,
        allowed_method_type_ids:
          user.allowed_method_type_ids ??
          (user.allowed_method_types || [])
            .map((item) => item.slug ?? item.code ?? item.id)
            .filter(Boolean),
        password: "",
      });
      setDepositAdjustmentAmount("");
      setAdjustmentAmount("");
    }
  }, [user, isAdmin]);

  useEffect(() => {
    const hide = (e) =>
      dropdownRef.current &&
      !dropdownRef.current.contains(e.target) &&
      setDropdownOpen(false);
    document.addEventListener("mousedown", hide);
    return () => document.removeEventListener("mousedown", hide);
  }, []);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((p) => ({ ...p, [name]: type === "checkbox" ? checked : value }));
  };

  const handleRoleSelect = (value) => {
    setFormData((p) => ({ ...p, role: value }));
    setDropdownOpen(false);
  };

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
  
  const handleAdjustDeposit = (operation) => {
    const amount = parseFloat(depositAdjustmentAmount);
    if (isNaN(amount) || amount <= 0) {
      alert("Введите корректную положительную сумму для рабочего депозита.");
      return;
    }

    const currentDeposit = parseFloat(formData.usdt_deposit) || 0;
    let newDeposit;

    if (operation === 'add') {
      newDeposit = currentDeposit + amount;
    } else { // 'withdraw'
      if (amount > currentDeposit) {
        alert("Сумма уменьшения не может превышать текущий рабочий депозит.");
        return;
      }
      newDeposit = currentDeposit - amount;
    }
    setFormData(p => ({ ...p, usdt_deposit: newDeposit.toFixed(6) }));
    setDepositAdjustmentAmount("");
  };
  const handleAdjustTarget = (operation) => {
    const amount = parseFloat(adjustmentAmount);
    if (isNaN(amount) || amount <= 0) {
      alert("Введите корректную положительную сумму.");
      return;
    }

    const currentTarget = parseFloat(formData.deposit_target_usdt) || 0;
    let newTarget;

    if (operation === 'add') {
      newTarget = currentTarget + amount;
    } else { // 'withdraw'
      if (amount > currentTarget) {
        alert("Сумма уменьшения не может превышать текущую цель.");
        return;
      }
      newTarget = currentTarget - amount;
    }

    setFormData(p => ({ ...p, deposit_target_usdt: newTarget.toFixed(6) }));
    setAdjustmentAmount("");
  };

  const handleGenerate = async () => {
    try {
      const { password } = await regenPass(user.id).unwrap();
      setGeneratedPwd(password);
      setShowPwdModal(true);
    } catch {
      /* можно добавить toast/alert об ошибке */
    }
  };

  const handleSave = async () => {
    const payload = {
      id: user.id,
      full_name: formData.full_name,
      email: formData.email,
      role: isAdmin ? formData.role : "worker",
      percent: formData.percent === "" ? null : Number(formData.percent),
      telegram_id: formData.telegram_id || null,
      is_active: Boolean(formData.is_active),
      deposit_target_usdt:
        formData.deposit_target_usdt === "" ? 0 : Number(formData.deposit_target_usdt),
      usdt_deposit:
        formData.usdt_deposit === "" ? 0 : Number(formData.usdt_deposit),
      allowed_method_type_ids:
        (isAdmin ? formData.role : "worker") === "worker" ? formData.allowed_method_type_ids : [],
      ...(formData.password && { password: formData.password }),
    };
    try {
      await editUser(payload).unwrap();
      onSaved?.();
      onClose();
    } catch {
      /* error уже выводится ниже */
    }
  };

  /* ============ JSX ============ */
  return (
    <div className={classes.overlay}>
      <div className={classes.modal}>
        <h2 className={classes.title}>Редактировать пользователя</h2>

        <label className={classes.label}>
          ФИО:
          <input
            name="full_name"
            value={formData.full_name}
            onChange={handleChange}
            className={classes.input}
          />
        </label>

        <label className={classes.label}>
          Email:
          <input
            type="email"
            name="email"
            value={formData.email}
            onChange={handleChange}
            className={classes.input}
          />
        </label>

        <label className={classes.label}>
          Telegram ID:
          <input
            name="telegram_id"
            value={formData.telegram_id}
            onChange={handleChange}
            className={classes.input}
          />
        </label>

        {isAdmin ? (
          <label className={classes.label} ref={dropdownRef}>
            Роль:
            <div
              className={classes.dropdownToggle}
              onClick={() => setDropdownOpen(!dropdownOpen)}
              tabIndex={0}
              role="button"
              onKeyDown={(e) => ["Enter", " "].includes(e.key) && setDropdownOpen(!dropdownOpen)}
            >
              {roles.find((r) => r.value === formData.role)?.label || "Выберите роль"}
              <span className={classes.arrow}>▾</span>
            </div>
            {dropdownOpen && (
              <ul className={classes.dropdownMenu}>
                {roles.map(({ label, value }) => (
                  <li key={value} onClick={() => handleRoleSelect(value)}>
                    {label}
                  </li>
                ))}
              </ul>
            )}
          </label>
        ) : (
          <label className={classes.label}>
            Роль:
            <div className={classes.readonlyField}>worker</div>
          </label>
        )}

        <label className={classes.label}>
          Процент:
          <input
            type="number"
            name="percent"
            min={0}
            max={100}
            value={formData.percent}
            onChange={handleChange}
            className={classes.input}
          />
        </label>

        {(isAdmin ? formData.role : "worker") === "worker" && (
          <div className={classes.methodTypesSection}>
            <div className={classes.methodTypesTitle}>Разрешенные типы методов</div>
            <div className={classes.methodTypesHint}>
              Если список пустой, сотрудник может работать со всеми методами.
            </div>
            <div className={classes.methodTypesList}>
              {methodTypes.map((type) => {
                const slug = getMethodTypeSlug(type);
                const checked = formData.allowed_method_type_ids.includes(slug);
                return (
                  <label key={slug} className={classes.methodTypeItem}>
                    <input
                      className={classes.methodTypeCheckbox}
                      style={{
                        width: 16,
                        minWidth: 16,
                        maxWidth: 16,
                        height: 16,
                        margin: 0,
                        padding: 0,
                      }}
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleMethodTypeToggle(slug)}
                    />
                    <span>{slug}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div className={classes.adjustmentSection}>
          <div className={classes.balanceDisplay}>
            <span>
              Рабочий депозит: <strong>{Number(formData.usdt_deposit).toFixed(2)} USDT</strong>
            </span>
          </div>
          <label className={classes.label}>
            Изменить рабочий депозит на сумму (+/-):
            <div className={classes.adjustmentControls}>
              <input
                type="number"
                value={depositAdjustmentAmount}
                onChange={(e) => setDepositAdjustmentAmount(e.target.value)}
                placeholder="0.00"
                className={classes.input}
              />
              <br />
              <br />
              <div style={{ display: 'flex', gap: '5px' }}>
                <PrimaryButton onClick={() => handleAdjustDeposit('add')} type="button">+</PrimaryButton>
                <PrimaryButton onClick={() => handleAdjustDeposit('withdraw')} type="button" style={{ marginLeft: '5px', background: '#a83232' }}>-</PrimaryButton>
              </div>
            </div>
          </label>
        </div>


        <div className={classes.adjustmentSection}>
          <div className={classes.balanceDisplay}>
            <span>
              Требуемый залог (цель): <strong>{Number(formData.deposit_target_usdt).toFixed(2)} USDT</strong>
            </span>
            <span>
              Внесенный залог (факт): <strong>{Number(formData.usdt_collateral).toFixed(2)} USDT</strong>
            </span>
          </div>
          <label className={classes.label}>
            Изменить цель на сумму (+/-):
            <div className={classes.adjustmentControls}>
              <input
                type="number"
                value={adjustmentAmount}
                onChange={(e) => setAdjustmentAmount(e.target.value)}
                placeholder="0.00"
                className={classes.input}
              />
              <br />
              <br />
              <div style={{ display: 'flex', gap: '5px' }}>
              <PrimaryButton onClick={() => handleAdjustTarget('add')} type="button">
                +
              </PrimaryButton>
              <PrimaryButton onClick={() => handleAdjustTarget('withdraw')} type="button" style={{ marginLeft: '5px', background: '#a83232' }}>
                -
              </PrimaryButton>
              </div>

            </div>
          </label>
        </div>

        <label className={classes.checkboxLabel}>
          <PrimaryCheckbox
            name="is_active"
            label="Активность"
            checked={formData.is_active}
            onChange={handleChange}
          />
        </label>

        <label className={classes.label}>
          <p>Новый пароль</p>
          <br />
          <PrimaryButton type="button" onClick={handleGenerate} disabled={genLoading}>
            {genLoading ? "..." : "Сгенерировать"}
          </PrimaryButton>
        </label>

        {error && (
          <p className={classes.error}>
            {error?.data?.detail || "Не удалось сохранить изменения"}
          </p>
        )}

        <div className={classes.buttons}>
          <button onClick={handleSave} className={classes.saveButton} disabled={isLoading}>
            {isLoading ? "Сохранение..." : "Сохранить"}
          </button>
          <button onClick={onClose} className={classes.cancelButton}>
            Отмена
          </button>
        </div>
      </div>

      {showPwdModal && (
        <div className={classes.pwdOverlay}>
          <div className={classes.pwdModal}>
            <h3>Новый пароль</h3>
            <p className={classes.pwd}>{generatedPwd}</p>
            <PrimaryButton
              onClick={() => {
                setFormData((p) => ({ ...p, password: generatedPwd }));
                setShowPwdModal(false);
              }}
            >
              OK
            </PrimaryButton>
          </div>
        </div>
      )}
    </div>
  );
};
export default EditUserModal;
