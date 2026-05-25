import React, { useEffect, useMemo, useState } from "react";
import { Modal, Form, Input, InputNumber, Dropdown, Button, Popconfirm, Tag, Switch, Tabs, Select, Divider } from "antd";
import { MoreOutlined, EditOutlined, DeleteOutlined } from "@ant-design/icons";
import classes from "./PartnersSettings.module.scss";
import { PrimaryButton } from "@/components/ui";
import PrimaryTable from "@/components/widgets/PrimaryTable/PrimaryTable";
import {
  useGetAdminPartnersQuery,
  useGetAdminPartnerTransactionsQuery,
  useCreateAdminPartnerMutation,
  useUpdateAdminPartnerMutation,
  useDeleteAdminPartnerMutation,
  useGetAdminPartnerMethodsQuery,
  useCreateAdminPartnerMethodMutation,
  useUpdateAdminPartnerMethodMutation,
  useDeleteAdminPartnerMethodMutation,
  useGetMethodTypesQuery,
} from "@/api/partner";
import { useGetMerchantsQuery } from "@/api/merchants";
import { normalizePaymentDetails } from "@/helpers/paymentDetails";
import { makeStatusOption, statusLabelRu } from "@/utils/statusLabels";

const ADAPTER_OPTIONS = [
  { label: "Standard", value: "standard" },
  { label: "Aggrepay", value: "aggrepay" },
  { label: "Pulsar", value: "pulsar" },
];

const parseJsonField = (value, fieldLabel) => {
  if (!value || typeof value !== "string" || !value.trim()) {
    return undefined;
  }

  try {
    return JSON.parse(value);
  } catch {
    throw new Error(`Поле "${fieldLabel}" должно содержать валидный JSON`);
  }
};

const stringifyJsonField = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value;

  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return "";
  }
};

const cleanPayload = (payload) => {
  const next = { ...payload };
  Object.keys(next).forEach((key) => {
    if (next[key] === undefined || next[key] === "") {
      delete next[key];
    }
  });
  return next;
};

const shortenId = (value, max = 10) => {
  const text = String(value || "");
  return text.length > max ? `${text.slice(0, max)}...` : text;
};

const CompactId = ({ value }) => {
  if (!value) return "—";
  return <span title={String(value)}>{shortenId(value)}</span>;
};

const getMethodTypeNames = (item) => {
  if (Array.isArray(item?.method_type_codes) && item.method_type_codes.length) {
    return item.method_type_codes;
  }

  if (Array.isArray(item?.method_type_names) && item.method_type_names.length) {
    return item.method_type_names;
  }

  if (Array.isArray(item?.method_types_detail) && item.method_types_detail.length) {
    return item.method_types_detail.map((type) => type.name).filter(Boolean);
  }

  return [];
};

const PartnersSettings = () => {
  const [activeTab, setActiveTab] = useState("partners");

  return (
    <div className={classes.wrapper}>
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: "partners", label: "Список провайдеров", children: <PartnersTab /> },
          { key: "methods", label: "Методы провайдеров", children: <MethodsTab /> },
          { key: "transactions", label: "Транзакции провайдеров", children: <TransactionsTab /> },
        ]}
      />
    </div>
  );
};

const PartnersTab = () => {
  const { data: partners = [], isLoading } = useGetAdminPartnersQuery();
  const [createPartner] = useCreateAdminPartnerMutation();
  const [updatePartner] = useUpdateAdminPartnerMutation();
  const [deletePartner] = useDeleteAdminPartnerMutation();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [credsModalData, setCredsModalData] = useState(null);

  const columns = useMemo(
    () => [
      { header: "ID", accessor: "id" },
      { header: "Имя", accessor: "name" },
      {
        header: "Статус",
        accessor: "is_active",
        render: (value) => <Tag color={value ? "green" : "red"}>{value ? "Активен" : "Неактивен"}</Tag>,
      },
      {
        header: "Создан",
        accessor: "created_at",
        render: (value) => new Date(value).toLocaleString(),
      },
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
                    <Popconfirm title="Удалить?" onConfirm={() => deletePartner(row.id)}>
                      <span>Удалить</span>
                    </Popconfirm>
                  ),
                },
              ],
              onClick: ({ key }) => {
                if (key === "edit") {
                  setEditingItem(row);
                  setIsModalOpen(true);
                }
              },
            }}
            trigger={["click"]}
          >
            <Button type="text" icon={<MoreOutlined />} />
          </Dropdown>
        ),
      },
    ],
    [deletePartner]
  );

  return (
    <>
      <div className={classes.header}>
        <h2>Управление провайдерами</h2>
        <PrimaryButton
          type="yellow"
          style={{ width: 170 }}
          onClick={() => {
            setEditingItem(null);
            setIsModalOpen(true);
          }}
        >
          + Новый провайдер
        </PrimaryButton>
      </div>

      <PrimaryTable columns={columns} rows={partners} loading={isLoading} enableFilter enablePagination />

      <PartnerAccountModal
        open={isModalOpen}
        item={editingItem}
        onClose={() => setIsModalOpen(false)}
        onSave={async (data) => {
          if (editingItem) {
            await updatePartner({ id: editingItem.id, ...data });
          } else {
            const response = await createPartner(data).unwrap();
            setCredsModalData(response);
          }
          setIsModalOpen(false);
        }}
      />

      {credsModalData && (
        <Modal
          open
          className="app-antd-modal"
          title="Провайдер создан"
          onOk={() => setCredsModalData(null)}
          onCancel={() => setCredsModalData(null)}
        >
          <Divider />
          <p>Аккаунт провайдера успешно создан.</p>
          <p>
            <strong>Email:</strong> {credsModalData.email}
          </p>
          <p>
            <strong>Пароль:</strong> <code>{credsModalData.password}</code>
          </p>
          <p style={{ color: "red" }}>Сохраните пароль, он больше не будет показан.</p>
        </Modal>
      )}
    </>
  );
};

const MethodsTab = () => {
  const { data: methods = [], isLoading } = useGetAdminPartnerMethodsQuery();
  const { data: partners = [] } = useGetAdminPartnersQuery();
  const { data: methodTypes = [] } = useGetMethodTypesQuery();

  const [createMethod] = useCreateAdminPartnerMethodMutation();
  const [updateMethod] = useUpdateAdminPartnerMethodMutation();
  const [deleteMethod] = useDeleteAdminPartnerMethodMutation();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [search, setSearch] = useState("");

  const filteredMethods = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return methods;

    return methods.filter((method) => {
      const haystack = [
        method.partner_name,
        method.display_label,
        method.display_name,
        method.method_name,
        ...getMethodTypeNames(method),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(needle);
    });
  }, [methods, search]);

  const columns = useMemo(
    () => [
      { header: "ID", accessor: "id" },
      { header: "Провайдер", accessor: "partner_name" },
      {
        header: "Название",
        accessor: "display_label",
        render: (_, row) => row.display_label || row.display_name || "—",
      },
      {
        header: "Методы",
        accessor: "method_type_names",
        render: (_, row) => {
          const names = getMethodTypeNames(row);
          return names.length ? names.join(", ") : "—";
        },
      },
      { header: "Валюта", accessor: "currency" },
      {
        header: "Комиссия%",
        accessor: "commission_pct",
        render: (value) => `${value}%`,
      },
      {
        header: "Статус",
        accessor: "is_active",
        render: (value) => <Tag color={value ? "green" : "red"}>{value ? "Вкл" : "Выкл"}</Tag>,
      },
      {
        header: "Действия",
        accessor: "actions",
        render: (_, row) => (
          <Dropdown
            menu={{
              items: [
                { key: "edit", icon: <EditOutlined />, label: "Настроить" },
                {
                  key: "delete",
                  danger: true,
                  icon: <DeleteOutlined />,
                  label: (
                    <Popconfirm title="Удалить метод?" onConfirm={() => deleteMethod(row.id)}>
                      <span>Удалить</span>
                    </Popconfirm>
                  ),
                },
              ],
              onClick: ({ key }) => {
                if (key === "edit") {
                  setEditingItem(row);
                  setIsModalOpen(true);
                }
              },
            }}
            trigger={["click"]}
          >
            <Button type="text" icon={<MoreOutlined />} />
          </Dropdown>
        ),
      },
    ],
    [deleteMethod]
  );

  return (
    <>
      <div className={classes.header}>
        <h2>Настройка методов</h2>
        <PrimaryButton
          type="yellow"
          style={{ width: 170 }}
          onClick={() => {
            setEditingItem(null);
            setIsModalOpen(true);
          }}
        >
          + Новый метод
        </PrimaryButton>
      </div>

      <div className={classes.filtersBar}>
        <input
          className={classes.control}
          type="search"
          placeholder="Поиск по провайдеру, названию или методу"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      <PrimaryTable columns={columns} rows={filteredMethods} loading={isLoading} enableFilter enablePagination />

      <PartnerMethodModal
        open={isModalOpen}
        item={editingItem}
        partners={partners}
        methodTypes={methodTypes}
        onClose={() => setIsModalOpen(false)}
        onSave={async (data) => {
          if (editingItem) {
            await updateMethod({ id: editingItem.id, ...data });
          } else {
            await createMethod(data);
          }
          setIsModalOpen(false);
        }}
      />
    </>
  );
};

const ORDERING_OPTIONS = [
  { label: "Новые сверху", value: "-created_at" },
  { label: "Старые сверху", value: "created_at" },
  { label: "ID ↑", value: "id" },
  { label: "ID ↓", value: "-id" },
  { label: "Дата заявки ↑", value: "payment_request__created_at" },
  { label: "Дата заявки ↓", value: "-payment_request__created_at" },
  { label: "Сумма ↑", value: "payment_request__amount" },
  { label: "Сумма ↓", value: "-payment_request__amount" },
  { label: "Статус A-Z", value: "external_status" },
  { label: "Статус Z-A", value: "-external_status" },
];

const PARTNER_TRANSACTIONS_PAGE_SIZE = 10;

const TransactionsTab = () => {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [externalStatus, setExternalStatus] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [partnerMethodId, setPartnerMethodId] = useState("");
  const [merchantId, setMerchantId] = useState("");
  const [currency, setCurrency] = useState("");
  const [ordering, setOrdering] = useState("-created_at");

  const { data: partners = [] } = useGetAdminPartnersQuery();
  const { data: methods = [] } = useGetAdminPartnerMethodsQuery();
  const { data: merchants = [] } = useGetMerchantsQuery();

  const queryParams = cleanPayload({
    page,
    page_size: PARTNER_TRANSACTIONS_PAGE_SIZE,
    search,
    external_status: externalStatus,
    partner_method: partnerMethodId,
    "partner_method__partner": partnerId,
    "payment_request__merchant": merchantId,
    "payment_request__currency": currency,
    ordering,
  });

  const { data, isLoading, isError, error } = useGetAdminPartnerTransactionsQuery(queryParams);

  const partnerOptions = useMemo(
    () => partners.map((partner) => ({ label: partner.name, value: String(partner.id) })),
    [partners]
  );
  const merchantOptions = useMemo(
    () => merchants.map((merchant) => ({ label: merchant.name, value: String(merchant.merchant_id) })),
    [merchants]
  );
  const filteredMethodOptions = useMemo(() => {
    const selectedPartnerId = partnerId ? String(partnerId) : "";
    return methods
      .filter((method) => !selectedPartnerId || String(method.partner) === selectedPartnerId)
      .map((method) => ({ label: method.display_label || method.display_name, value: String(method.id) }));
  }, [methods, partnerId]);
  const currencyOptions = useMemo(() => {
    const values = new Set();
    methods.forEach((method) => {
      if (method?.currency) values.add(method.currency);
    });
    return [...values].sort().map((value) => ({ label: value, value }));
  }, [methods]);

  useEffect(() => {
    setPage(1);
  }, [search, externalStatus, partnerId, partnerMethodId, merchantId, currency, ordering]);

  useEffect(() => {
    if (!partnerId) return;
    const exists = methods.some(
      (method) => String(method.id) === String(partnerMethodId) && String(method.partner) === String(partnerId)
    );
    if (!exists) {
      setPartnerMethodId("");
    }
  }, [partnerId, partnerMethodId, methods]);

  const rows = Array.isArray(data) ? data : data?.results || [];
  const totalCount = data?.count || rows.length;
  const nextPageExists = Boolean(data?.next);
  const totalPages = Math.max(1, Math.ceil(totalCount / PARTNER_TRANSACTIONS_PAGE_SIZE));

  const columns = [
    { header: "ID", accessor: "id", render: (value) => <CompactId value={value} /> },
    { header: "External ID", accessor: "external_payment_id", render: (value) => <CompactId value={value} /> },
    { header: "Провайдер", accessor: "partner_name", render: (value) => value || "—" },
    { header: "Метод", accessor: "partner_method_name", render: (value) => value || "—" },
    { header: "Мерчант", accessor: "merchant_name", render: (value) => value || "—" },
    {
      header: "Сумма",
      accessor: "amount",
      render: (amount, row) => `${amount ?? "—"} ${row.currency || ""}`.trim(),
    },
    { header: "Курс", accessor: "rate", render: (value) => value ?? "—" },
    {
      header: "Статус",
      accessor: "external_status",
      render: (value) => {
        let color = "#333";
        if (["paid", "success", "completed"].includes(value)) color = "#77B146";
        else if (["rejected", "canceled", "failed"].includes(value)) color = "#DC3545";
        else if (["pending", "processing"].includes(value)) color = "#FFA500";
        return <span style={{ color, fontWeight: 500 }}>{statusLabelRu(value)}</span>;
      },
    },
    {
      header: "Реквизиты",
      accessor: "external_bank_details",
      render: (value) => {
        const details = normalizePaymentDetails(value);
        return (
          <div>
            <div>{details.receiverName || "—"}</div>
            <div>{details.displayIdentifier || "—"}</div>
            {details.bankName && <div>{details.bankName}</div>}
          </div>
        );
      },
    },
    {
      header: "Создано",
      accessor: "created_at",
      render: (value) => (value ? new Date(value).toLocaleString() : "—"),
    },
    { header: "ID заявки", accessor: "payment_request_id", render: (value) => <CompactId value={value} /> },
  ];

  return (
    <>
      <div className={classes.header}>
        <h2>Транзакции провайдеров</h2>
      </div>

      <div className={classes.filtersBar}>
        <Input
          allowClear
          placeholder="Поиск по external ID / заявке / провайдеру / методу / мерчанту"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select
          allowClear
          placeholder="Статус"
          value={externalStatus || undefined}
          onChange={(value) => setExternalStatus(value || "")}
          options={["pending", "processing", "paid", "success", "rejected", "canceled"].map(makeStatusOption)}
        />
        <Select
          allowClear
          placeholder="Провайдер"
          value={partnerId || undefined}
          onChange={(value) => setPartnerId(value || "")}
          options={partnerOptions}
        />
        <Select
          allowClear
          placeholder="Метод провайдера"
          value={partnerMethodId || undefined}
          onChange={(value) => setPartnerMethodId(value || "")}
          options={filteredMethodOptions}
        />
        <Select
          allowClear
          placeholder="Мерчант"
          value={merchantId || undefined}
          onChange={(value) => setMerchantId(value || "")}
          options={merchantOptions}
        />
        <Select
          allowClear
          placeholder="Валюта"
          value={currency || undefined}
          onChange={(value) => setCurrency(value || "")}
          options={currencyOptions}
        />
        <Select value={ordering} onChange={setOrdering} options={ORDERING_OPTIONS} />
        <Button
          onClick={() => {
            setSearch("");
            setExternalStatus("");
            setPartnerId("");
            setPartnerMethodId("");
            setMerchantId("");
            setCurrency("");
            setOrdering("-created_at");
            setPage(1);
          }}
        >
          Сбросить
        </Button>
      </div>

      {isLoading && <div>Загрузка транзакций...</div>}
      {isError && <div>Ошибка загрузки: {error?.data?.detail || error?.error || "Неизвестная ошибка"}</div>}
      {!isLoading && !isError && (
        <>
          <PrimaryTable
            columns={columns}
            rows={rows}
            enableFilter={false}
            enablePagination
            rowKey="id"
            externalPagination={{
              currentPage: page,
              totalPages,
              totalCount,
              nextDisabled: !nextPageExists,
              onPageChange: setPage,
            }}
          />
        </>
      )}
    </>
  );
};

const PartnerAccountModal = ({ open, item, onClose, onSave }) => {
  const [form] = Form.useForm();
  const adapterType = Form.useWatch("adapter_type", form);

  useEffect(() => {
    if (open) {
      const config = item?.adapter_config || {};
      form.setFieldsValue(
        item
          ? {
              ...item,
              pulsar_merchant_id: config.merchantId || config.merchant_id,
              pulsar_payin_endpoint: config.endpoints?.create_payment || "/api/v2/payments",
              adapter_config_raw: stringifyJsonField(config),
            }
          : {
              is_active: true,
              adapter_type: "standard",
              pulsar_payin_endpoint: "/api/v2/payments",
            }
      );
    }
  }, [open, item, form]);

  const handleSubmit = async () => {
    const values = await form.validateFields();
    let adapterConfig = parseJsonField(values.adapter_config_raw, "Расширенный конфиг провайдера") || {};

    if (values.adapter_type === "pulsar") {
      adapterConfig = cleanPayload({
        ...adapterConfig,
        merchantId: values.pulsar_merchant_id,
        endpoints: cleanPayload({
          ...(adapterConfig.endpoints || {}),
          create_payment: values.pulsar_payin_endpoint || "/api/v2/payments",
        }),
      });
    }

    const payload = cleanPayload({
      ...values,
      full_name: values.full_name || values.name,
      adapter_config: adapterConfig,
    });

    delete payload.pulsar_merchant_id;
    delete payload.pulsar_payin_endpoint;
    delete payload.adapter_config_raw;

    await onSave(payload);
  };

  return (
    <Modal
      open={open}
      className="app-antd-modal"
      title={item ? "Редактировать аккаунт" : "Новый провайдер"}
      onCancel={onClose}
      onOk={handleSubmit}
    >
      <Divider />
      <Form form={form} layout="vertical">
        <Form.Item name="name" label="Название провайдера" rules={[{ required: true }]}>
          <Input placeholder="Например, Aggrepay" />
        </Form.Item>
        <Form.Item name="adapter_type" label="Тип интеграции" rules={[{ required: true }]}>
          <Select options={ADAPTER_OPTIONS} />
        </Form.Item>
        {!item && (
          <>
            <Form.Item name="email" label="Email" rules={[{ required: true, type: "email" }]}>
              <Input placeholder="partner@gmail.com" />
            </Form.Item>
            <Form.Item name="full_name" label="ФИО владельца">
              <Input placeholder="Иван Иванов" />
            </Form.Item>
          </>
        )}
        {adapterType === "pulsar" && (
          <>
            <Form.Item name="api_url" label="Base URL" rules={[{ required: true, type: "url" }]}>
              <Input placeholder="https://pulsar.cash" />
            </Form.Item>
            <Form.Item name="pulsar_merchant_id" label="Merchant ID" rules={[{ required: true }]}>
              <Input placeholder="yqqgkf4w8tzfdk0c2ye9u7dd" />
            </Form.Item>
            <Form.Item name="api_key" label="Token" rules={[{ required: true }]}>
              <Input.Password />
            </Form.Item>
            <Form.Item name="callback_secret" label="Secret Key" rules={[{ required: true }]}>
              <Input.Password />
            </Form.Item>
            <Form.Item name="pulsar_payin_endpoint" label="Payin endpoint" rules={[{ required: true }]}>
              <Input placeholder="/api/v2/payments" />
            </Form.Item>
          </>
        )}
        {adapterType !== "pulsar" && (
          <>
            <Form.Item name="api_url" label="Base URL">
              <Input placeholder="https://api.provider.com" />
            </Form.Item>
            <Form.Item name="api_key" label="API Key / Token">
              <Input.Password />
            </Form.Item>
            <Form.Item name="callback_secret" label="Secret Key">
              <Input.Password />
            </Form.Item>
            <Form.Item
              name="adapter_config_raw"
              label="Расширенный конфиг провайдера (JSON)"
              extra="Для новых интеграций, пока под них не сделана отдельная форма."
            >
              <Input.TextArea rows={4} />
            </Form.Item>
          </>
        )}
        <Form.Item name="dispute_telegram_chat_id" label="ID чата Telegram для диспутов">
          <Input placeholder="-100..." />
        </Form.Item>
        <Form.Item name="review_telegram_chat_id" label='ID Telegram для статуса "На проверке"'>
          <Input placeholder="-100..." />
        </Form.Item>
        <Form.Item name="provider_bot_business_chat_id" label='ID чата ProviderBot "Бизнес чат"'>
          <Input placeholder="-100..." />
        </Form.Item>
        <Form.Item name="is_active" label="Активен" valuePropName="checked">
          <Switch />
        </Form.Item>
      </Form>
    </Modal>
  );
};

const PartnerMethodModal = ({ open, item, partners, methodTypes, onClose, onSave }) => {
  const [form] = Form.useForm();
  const adapterType = Form.useWatch("adapter_type", form);
  const selectedPartnerId = Form.useWatch("partner", form);

  useEffect(() => {
    if (!open) return;

    if (item) {
      const config = item.adapter_config || {};
      form.setFieldsValue({
        ...item,
        method_type_slugs:
          item.method_type_slugs ||
          item.method_type_codes ||
          (item.method_types_detail || []).map((type) => type.slug),
        adapter_type: item.adapter_type || item.adapter || "standard",
        pulsar_method_type: config.methodType || config.method_type || (item.method_type_codes || [])[0],
        adapter_config: stringifyJsonField(config),
        requisites_mapping: stringifyJsonField(item.requisites_mapping),
        response_mapping: stringifyJsonField(item.response_mapping),
      });
      return;
    }

    form.setFieldsValue({
      is_active: true,
      currency: "RUB",
      commission_pct: 0,
      method_type_slugs: [],
      adapter_type: "standard",
    });
  }, [open, item, form]);

  useEffect(() => {
    if (!selectedPartnerId || item) return;
    const partner = partners.find((entry) => String(entry.id) === String(selectedPartnerId));
    if (partner?.adapter_type) {
      form.setFieldsValue({
        adapter_type: partner.adapter_type,
      });
    }
  }, [selectedPartnerId, partners, form, item]);

  const handleSubmit = async () => {
    const values = await form.validateFields();
    let adapterConfig = parseJsonField(values.adapter_config, "Расширенный конфиг метода") || {};
    if (values.adapter_type === "pulsar") {
      adapterConfig = cleanPayload({
        ...adapterConfig,
        methodType: values.pulsar_method_type,
      });
    }

    const payload = cleanPayload({
      ...values,
      adapter_config: adapterConfig,
      requisites_mapping: parseJsonField(values.requisites_mapping, "Маппинг реквизитов"),
      response_mapping: parseJsonField(values.response_mapping, "Маппинг ответа"),
    });
    delete payload.pulsar_method_type;

    await onSave(payload);
  };

  return (
    <Modal
      open={open}
      className="app-antd-modal"
      title={item ? "Настройка метода" : "Добавить новый метод"}
      onCancel={onClose}
      onOk={handleSubmit}
      width={760}
    >
      <Divider />
      <Form form={form} layout="vertical">
        <Form.Item name="partner" label="Провайдер" rules={[{ required: true }]}>
          <Select placeholder="Выберите провайдера">
            {partners.map((partner) => (
              <Select.Option key={partner.id} value={partner.id}>
                {partner.name}
              </Select.Option>
            ))}
          </Select>
        </Form.Item>
        <Form.Item name="display_name" label="Название метода" rules={[{ required: true }]}>
          <Input placeholder="Например, Aggrepay C2C RUB" />
        </Form.Item>
        <Form.Item name="method_type_slugs" label="Типы методов" rules={[{ required: true, type: "array" }]}>
          <Select mode="multiple" placeholder="Выберите поддерживаемые типы">
            {methodTypes.map((type) => (
              <Select.Option key={type.slug} value={type.slug}>
                {type.slug}
              </Select.Option>
            ))}
          </Select>
        </Form.Item>
        <Form.Item name="currency" label="Валюта" rules={[{ required: true }]}>
          <Input placeholder="RUB" />
        </Form.Item>
        <Form.Item name="commission_pct" label="Комиссия %" rules={[{ required: true }]}>
          <InputNumber min={0} max={100} style={{ width: "100%" }} step="0.01" />
        </Form.Item>
        <Form.Item name="adapter_type" label="Тип адаптера" rules={[{ required: true }]}>
          <Select options={ADAPTER_OPTIONS} />
        </Form.Item>
        <Form.Item name="priority" label="Приоритет маршрутизации">
          <InputNumber min={0} style={{ width: "100%" }} />
        </Form.Item>
        <Form.Item name="min_amount" label="Минимальная сумма">
          <InputNumber min={0} style={{ width: "100%" }} />
        </Form.Item>
        <Form.Item name="max_amount" label="Максимальная сумма">
          <InputNumber min={0} style={{ width: "100%" }} />
        </Form.Item>
        <Form.Item name="api_url" label="URL метода (необязательно)">
          <Input placeholder="Обычно берется из настроек провайдера" />
        </Form.Item>
        {adapterType !== "pulsar" && (
          <>
            <Form.Item name="api_key" label="API Key / Token метода">
              <Input.Password />
            </Form.Item>
            <Form.Item name="callback_secret" label="Secret Key метода">
              <Input.Password />
            </Form.Item>
          </>
        )}
        <Form.Item name="timeout_sec" label="Таймаут запроса, сек">
          <InputNumber min={1} style={{ width: "100%" }} />
        </Form.Item>
        {adapterType === "pulsar" ? (
          <Form.Item
            name="pulsar_method_type"
            label="Метод, который отправляем в Pulsar"
            rules={[{ required: true }]}
            extra="Например: c2c или sbp. Callback URL мерчанта сюда не передается."
          >
            <Input placeholder="sbp" />
          </Form.Item>
        ) : (
          <>
            <Form.Item
              name="adapter_config"
              label="Расширенный конфиг метода (JSON)"
              extra="Для новых интеграций, пока под них не сделана отдельная форма."
            >
              <Input.TextArea rows={5} placeholder='{"path":"/payin/create"}' />
            </Form.Item>
            <Form.Item
              name="requisites_mapping"
              label="Маппинг реквизитов (JSON)"
              extra="Какие поля локальных реквизитов передавать провайдеру."
            >
              <Input.TextArea rows={5} placeholder='{"card_number":"address","receiver_name":"recipient","bank_name":"bankCode"}' />
            </Form.Item>
            <Form.Item
              name="response_mapping"
              label="Маппинг ответа провайдера (JSON)"
              extra="Позволяет описать нестандартные поля ответа провайдера."
            >
              <Input.TextArea rows={5} placeholder='{"rocketpay_id":"rocketpay_id","card_number":"address","amount":"amount_to_pay"}' />
            </Form.Item>
          </>
        )}
        <Form.Item name="is_active" label="Статус метода" valuePropName="checked">
          <Switch />
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default PartnersSettings;
