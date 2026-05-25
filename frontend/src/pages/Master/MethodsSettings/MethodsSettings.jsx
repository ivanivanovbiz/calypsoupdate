import React, { useEffect, useState } from "react";
import classes from "../MerchantsSettings/MerchantsSettings.module.scss";
import { PrimaryButton } from "@/components/ui";
import PrimaryTable from "@/components/widgets/PrimaryTable/PrimaryTable";
import { Button, Checkbox, Divider, Dropdown, Form, Input, InputNumber, message, Modal, Popconfirm, Select } from "antd";
import { DeleteOutlined, EditOutlined, MoreOutlined } from "@ant-design/icons";
import {
  useCreateMethodMutation,
  useCreateMethodTypeMutation,
  useDeleteMethodMutation,
  useGetMerchantsQuery,
  useGetMethodsQuery,
  useGetMethodTypesQuery,
  useUpdateMerchantMutation,
  useUpdateMethodMutation,
  useUpdateMethodTypeMutation,
} from "@/api/merchants";
import { useGetAdminPartnerMethodsQuery } from "@/api/partner";

const { Option } = Select;

const shorten = (s, L = 6, R = 4) =>
  s && s.length > L + R ? `${s.slice(0, L)}…${s.slice(-R)}` : s || "—";

const MethodsSettings = () => {
  const { data: methods = [], isLoading } = useGetMethodsQuery();
  const { data: methodTypes = [], isLoading: methodTypesLoading } = useGetMethodTypesQuery();
  const { data: merchants = [] } = useGetMerchantsQuery();
  const { data: partnerMethods = [] } = useGetAdminPartnerMethodsQuery();
  const [createMethod] = useCreateMethodMutation();
  const [updateMethod] = useUpdateMethodMutation();
  const [deleteMethod] = useDeleteMethodMutation();
  const [updateMerchant] = useUpdateMerchantMutation();
  const [createMethodType] = useCreateMethodTypeMutation();
  const [updateMethodType] = useUpdateMethodTypeMutation();
  const [isMethodModalOpen, setIsMethodModalOpen] = useState(false);
  const [isTypeModalOpen, setIsTypeModalOpen] = useState(false);
  const [editingMethod, setEditingMethod] = useState(null);
  const [editingMethodType, setEditingMethodType] = useState(null);

  const handleOpenEditMethodModal = (method) => {
    setEditingMethod(method);
    setIsMethodModalOpen(true);
  };

  const handleOpenCreateMethodModal = () => {
    setEditingMethod(null);
    setIsMethodModalOpen(true);
  };

  const handleOpenCreateTypeModal = () => {
    setEditingMethodType(null);
    setIsTypeModalOpen(true);
  };

  const handleOpenEditTypeModal = (type) => {
    setEditingMethodType(type);
    setIsTypeModalOpen(true);
  };

  const columns = [
    { header: "ID", accessor: "id" },
    {
      header: "Типы",
      accessor: "method_types",
      render: (types) => (Array.isArray(types) ? types.join(", ") : "N/A"),
    },
    { header: "Название", accessor: "display_name" },
    { header: "Валюта", accessor: "currency" },
    {
      header: "Маршрут",
      accessor: "partner_methods",
      render: (items) =>
        Array.isArray(items) && items.length
          ? items.map((item) => `${item.partner_name || "—"} / ${item.display_label || item.display_name}`).join(", ")
          : "Авто",
    },
    { header: "Сеть", accessor: "wallet_network" },
    { header: "Адрес", accessor: "wallet_address", render: (v) => <code>{shorten(v)}</code> },
    {
      header: "Действия",
      accessor: "actions",
      render: (_, row) => (
        <Dropdown
          menu={{
            items: [
              { key: "edit", icon: <EditOutlined />, label: "Редактировать" },
              {
                key: "delete",
                danger: true,
                icon: <DeleteOutlined />,
                label: (
                  <Popconfirm
                    title="Удалить метод?"
                    okText="Удалить"
                    cancelText="Отмена"
                    onConfirm={(e) => {
                      e?.stopPropagation();
                      deleteMethod(row.id);
                    }}
                    onCancel={(e) => e?.stopPropagation()}
                  >
                    <span>Удалить</span>
                  </Popconfirm>
                ),
              },
            ],
            onClick: ({ key, domEvent }) => {
              domEvent.stopPropagation();
              if (key === "edit") handleOpenEditMethodModal(row);
            },
          }}
          trigger={["click"]}
          placement="bottomRight"
        >
          <Button type="text" icon={<MoreOutlined />} />
        </Dropdown>
      ),
    },
  ];

  const typeRows = methodTypes.map((type) => {
    const slug = type.slug;
    const merchantMethodsCount = methods.filter((method) =>
      (method.method_types || []).includes(slug)
    ).length;
    const partnerMethodsCount = partnerMethods.filter((method) =>
      (method.method_type_codes || method.method_types || []).includes(slug)
    ).length;

    return {
      slug,
      name: type.name,
      merchantMethodsCount,
      partnerMethodsCount,
      availability: merchantMethodsCount || partnerMethodsCount ? "Доступен" : "Добавлен",
      actions: type,
    };
  });

  const typeColumns = [
    { header: "Алиас", accessor: "slug", render: (value) => <code>{value}</code> },
    { header: "Название", accessor: "name" },
    { header: "Методов", accessor: "merchantMethodsCount" },
    { header: "Методов провайдеров", accessor: "partnerMethodsCount" },
    { header: "Статус", accessor: "availability" },
    {
      header: "Действия",
      accessor: "actions",
      render: (_, row) => (
        <Dropdown
          menu={{
            items: [{ key: "edit", icon: <EditOutlined />, label: "Редактировать" }],
            onClick: ({ key, domEvent }) => {
              domEvent.stopPropagation();
              if (key === "edit") handleOpenEditTypeModal(row);
            },
          }}
          trigger={["click"]}
          placement="bottomRight"
        >
          <Button type="text" icon={<MoreOutlined />} />
        </Dropdown>
      ),
    },
  ];

  return (
    <div className={classes.wrapper}>
      <div className={classes.header}>
        <h2>Методы мерчанта</h2>
        <div className={classes.headerActions}>
          <PrimaryButton type="yellow" onClick={handleOpenCreateTypeModal}>
            + Тип метода
          </PrimaryButton>
          <PrimaryButton type="yellow" onClick={handleOpenCreateMethodModal}>
            + Метод
          </PrimaryButton>
        </div>
      </div>

      <PrimaryTable columns={columns} rows={methods} loading={isLoading} enableFilter enablePagination />

      <section className={classes.tableSection}>
        <h3>Типы методов</h3>
        <PrimaryTable
          columns={typeColumns}
          rows={typeRows}
          loading={methodTypesLoading}
          enableFilter={false}
          enablePagination
        />
      </section>

      <MethodModal
        key={editingMethod?.id || "create"}
        open={isMethodModalOpen}
        method={editingMethod}
        partnerMethods={partnerMethods}
        merchants={merchants}
        onClose={() => setIsMethodModalOpen(false)}
        onSave={async (data) => {
          const payload = {
            ...data,
            method_types: data.method_type || data.method_types || [],
          };
          delete payload.method_type;

          if (editingMethod) {
            await updateMethod({ ...payload, id: editingMethod.id }).unwrap();
          } else {
            await createMethod(payload).unwrap();
          }
          setIsMethodModalOpen(false);
        }}
        onDisconnectMerchant={async (merchant) => {
          const nextMethodIds = (merchant.methods || [])
            .map((item) => item.id)
            .filter((id) => id !== editingMethod.id);
          await updateMerchant({
            merchant_id: merchant.merchant_id,
            method_ids: nextMethodIds,
            method_id: nextMethodIds[0] ?? null,
          }).unwrap();
        }}
      />
      <MethodTypeModal
        key={editingMethodType?.slug || "create"}
        open={isTypeModalOpen}
        methodType={editingMethodType}
        onClose={() => setIsTypeModalOpen(false)}
        onSave={async (data) => {
          if (editingMethodType) {
            await updateMethodType({ ...data, currentSlug: editingMethodType.slug }).unwrap();
          } else {
            await createMethodType(data).unwrap();
          }
          setIsTypeModalOpen(false);
        }}
      />
    </div>
  );
};

export default MethodsSettings;

const MethodModal = ({ open, method, partnerMethods, merchants, onClose, onSave, onDisconnectMerchant }) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const { data: methodTypes = [], isLoading: typesLoading } = useGetMethodTypesQuery();
  const isEdit = !!method;

  const handleOk = () => {
    form
      .validateFields()
      .then((values) => {
        setLoading(true);
        onSave(values)
          .catch((error) => {
            const details = error?.data;
            const text =
              details?.detail ||
              Object.entries(details || {})
                .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : value}`)
                .join("; ") ||
              "Метод не сохранился. Проверьте поля и попробуйте еще раз.";
            message.error(text);
          })
          .finally(() => setLoading(false));
      })
      .catch((info) => console.log("Validate Failed:", info));
  };

  useEffect(() => {
    if (isEdit && open) {
      form.setFieldsValue({
        ...method,
        method_type: method.method_types || [],
        partner_method_ids:
          method.partner_method_ids ||
          (method.partner_methods || []).map((item) => item.id),
      });
    } else if (!open) {
      form.resetFields();
    }
  }, [method, open, form, isEdit]);

  const methodOptions = methodTypes.map((mt) => ({ label: mt.slug, value: mt.slug }));
  const connectedMerchants = isEdit
    ? (merchants || []).filter((merchant) =>
        (merchant.methods || []).some((item) => item.id === method.id)
      )
    : [];

  return (
    <Modal
      open={open}
      className="app-antd-modal"
      title={isEdit ? "Редактировать метод" : "Новый метод"}
      onCancel={onClose}
      onOk={handleOk}
      width={760}
      footer={[
        <Button key="back" onClick={onClose}>Отмена</Button>,
        <Button key="submit" type="primary" loading={loading} onClick={handleOk}>Сохранить</Button>,
      ]}
    >
      <Divider />
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          currency: "RUB",
          rate_provider: "rapira",
          wallet_network: "TRON-TRC20",
          method_type: [],
          partner_method_ids: [],
        }}
      >
        <Form.Item name="method_type" label="Типы методов (значение поля method в запросе)" rules={[{ required: true }]}>
          <Checkbox.Group options={methodOptions} disabled={typesLoading} />
        </Form.Item>
        <Form.Item name="display_name" label="Название метода" rules={[{ required: true }]}>
          <Input placeholder="Например, pulsarc2c" />
        </Form.Item>
        <Form.Item name="currency" label="Валюта"><Input /></Form.Item>
        <Form.Item
          name="partner_method_ids"
          label="Куда маршрутизировать (методы провайдеров)"
          extra="Если пусто, Calypso подберет провайдера автоматически по типу метода, валюте и комиссии."
        >
          <Select
            mode="multiple"
            allowClear
            placeholder="Например, Pulsar / pulsarsbp"
            options={(partnerMethods || []).map((item) => ({
              value: item.id,
              label: `${item.partner_name || "—"} / ${item.display_label || item.display_name || `#${item.id}`} · ${(item.method_type_codes || []).join(", ") || "—"} · ${item.adapter_type}`,
            }))}
          />
        </Form.Item>
        <Form.Item name="wallet_network" label="Сеть кошелька">
          <Select>
            <Option value="TRON-TRC20">TRON (TRC20)</Option>
            <Option value="ETH-ERC20">Ethereum (ERC20)</Option>
            <Option value="BSC-BEP20">BSC (BEP20)</Option>
          </Select>
        </Form.Item>
        <Form.Item name="wallet_address" label="Адрес кошелька">
          <Input placeholder="Для TRON начинается с T..." />
        </Form.Item>
      </Form>
      {isEdit && (
        <>
          <Divider />
          <h3>Подключенные мерчанты</h3>
          {connectedMerchants.length ? (
            <div style={{ display: "grid", gap: 8 }}>
              {connectedMerchants.map((merchant) => (
                <div
                  key={merchant.merchant_id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "10px 12px",
                    border: "1px solid #eee",
                    borderRadius: 8,
                  }}
                >
                  <div>
                    <strong>{merchant.name}</strong>
                    <div style={{ color: "#777", fontSize: 12 }}>{merchant.merchant_id}</div>
                  </div>
                  <Popconfirm
                    title="Отключить мерчанта от метода?"
                    okText="Отключить"
                    cancelText="Отмена"
                    onConfirm={() => onDisconnectMerchant(merchant)}
                  >
                    <Button danger>Отключить</Button>
                  </Popconfirm>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ color: "#777" }}>Нет подключенных мерчантов</div>
          )}
        </>
      )}
    </Modal>
  );
};

const MethodTypeModal = ({ open, methodType, onClose, onSave }) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const isEdit = !!methodType;

  useEffect(() => {
    if (open && isEdit) {
      form.setFieldsValue(methodType);
    } else if (open) {
      form.resetFields();
    } else if (!open) {
      form.resetFields();
    }
  }, [open, form, isEdit, methodType]);

  const handleOk = () => {
    form
      .validateFields()
      .then((values) => {
        setLoading(true);
        onSave({
          ...values,
          slug: String(values.slug || "").trim().toLowerCase(),
        })
          .catch((error) => {
            const details = error?.data;
            const text =
              details?.detail ||
              Object.entries(details || {})
                .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : value}`)
                .join("; ") ||
              "Тип метода не сохранился. Проверьте поля и попробуйте еще раз.";
            message.error(text);
          })
          .finally(() => setLoading(false));
      })
      .catch((info) => console.log("Validate Failed:", info));
  };

  return (
    <Modal
      open={open}
      className="app-antd-modal"
      title={isEdit ? "Редактировать тип метода" : "Новый тип метода"}
      onCancel={onClose}
      onOk={handleOk}
      footer={[
        <Button key="back" onClick={onClose}>Отмена</Button>,
        <Button key="submit" type="primary" loading={loading} onClick={handleOk}>Сохранить</Button>,
      ]}
    >
      <Divider />
      <Form form={form} layout="vertical">
        <Form.Item
          name="slug"
          label="Код (method)"
          rules={[{ required: true, message: "Укажите алиас" }]}
        >
          <Input placeholder="Например, apay" />
        </Form.Item>
        <Form.Item
          name="name"
          label="Название"
          rules={[{ required: true, message: "Укажите название" }]}
        >
          <Input placeholder="Например, APay" />
        </Form.Item>
      </Form>
    </Modal>
  );
};
