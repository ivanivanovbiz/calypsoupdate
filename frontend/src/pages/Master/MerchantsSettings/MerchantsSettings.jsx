import React, { useEffect, useMemo, useState } from "react";
import classes from "./MerchantsSettings.module.scss"; // Возвращаем импорт ваших стилей
import { PrimaryButton } from "@/components/ui"; // Возвращаем вашу кнопку
import PrimaryTable from "@/components/widgets/PrimaryTable/PrimaryTable"; // ВОЗВРАЩАЕМ ВАШУ ТАБЛИЦУ
import { Modal, Form, Table, Input, Select, InputNumber, Checkbox, Dropdown, Button, Popconfirm, Tag, Typography, Switch, Divider, message } from 'antd';
import {
  MoreOutlined, KeyOutlined, EditOutlined, DeleteOutlined, CheckCircleOutlined, CloseCircleOutlined, CheckOutlined, CloseOutlined
} from '@ant-design/icons';

// RTK Query Hooks
import {
  useGetMerchantsQuery, useCreateMerchantMutation, useDeleteMerchantMutation, useUpdateMerchantMutation,
  useGetMerchantTokensQuery, useCreateTokenMutation,
  useGetMethodsQuery,
} from "@/api/merchants";
import { useGetUsersQuery } from "@/api/users";
import { useGetAdminPartnersQuery, useGetAdminPartnerMethodsQuery } from "@/api/partner";
import {
  useGetMerchantPayoutsQuery, useApproveMerchantPayoutMutation, useRejectMerchantPayoutMutation,
} from "@/api/merchantpay";
import { statusLabelRu } from "@/utils/statusLabels";

const { Option } = Select;
const { Title } = Typography;

const getMerchantMethodId = (merchant) => {
  if (!merchant) return null;
  if (merchant.method_id !== undefined && merchant.method_id !== null) {
    return merchant.method_id;
  }
  if (merchant.method && typeof merchant.method === "object") {
    return merchant.method.id ?? null;
  }
  if (merchant.method !== undefined && merchant.method !== null) {
    return merchant.method;
  }
  return null;
};

const getMethodPartnerIds = (method) =>
  method.partner_method_ids || (method.partner_methods || []).map((item) => item.id) || [];

const normalizeMerchantMethodSettings = ({ values, methods, selectedMethodIds }) => {
  const selectedIds = new Set((selectedMethodIds || []).map((id) => String(id)));
  const currentSettings = values.method_settings || {};
  const nextSettings = { ...currentSettings };

  methods
    .filter((method) => selectedIds.has(String(method.id)))
    .forEach((method) => {
      (method.method_types || []).forEach((slug) => {
        const methodOrder = methods
          .filter((item) => selectedIds.has(String(item.id)) && (item.method_types || []).includes(slug))
          .findIndex((item) => String(item.id) === String(method.id));
        const slugSettings = nextSettings[slug] || {};
        const slugMethods = slugSettings.methods || {};
        const methodKey = String(method.id);
        const existing = slugMethods[methodKey] || {};

        nextSettings[slug] = {
          ...slugSettings,
          methods: {
            ...slugMethods,
            [methodKey]: {
              enabled: existing.enabled !== undefined ? existing.enabled : true,
              partner_method_ids:
                existing.partner_method_ids !== undefined
                  ? existing.partner_method_ids
                  : getMethodPartnerIds(method),
              route_priority:
                existing.route_priority !== undefined
                  ? existing.route_priority
                  : methodOrder + 1,
              rate_provider: existing.rate_provider || method.rate_provider || "rapira",
              rate_markup_pct:
                existing.rate_markup_pct !== undefined
                  ? existing.rate_markup_pct
                  : null,
              payin_fee_pct:
                existing.payin_fee_pct !== undefined
                  ? existing.payin_fee_pct
                  : method.payin_fee_pct || "0.00",
              min_amount:
                existing.min_amount !== undefined
                  ? existing.min_amount
                  : null,
              max_amount:
                existing.max_amount !== undefined
                  ? existing.max_amount
                  : null,
              requisite_ttl_minutes:
                existing.requisite_ttl_minutes !== undefined
                  ? existing.requisite_ttl_minutes
                  : null,
            },
          },
        };
      });
    });

  return nextSettings;
};

/* ─────────────────────────────────── Helpers ─────────────────────────────────── */
const formatApiError = (error, fallback) => {
  const details = error?.data;
  if (details?.detail) return details.detail;
  if (details && typeof details === "object") {
    return Object.entries(details)
      .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : value}`)
      .join("; ");
  }
  return error?.message || fallback;
};

/* ───────────────────────────────────────────────────────────────────────────── */

const MerchantsSettings = () => {
  const { data: merchants = [], isLoading: merchantsLoading } = useGetMerchantsQuery();
  const { data: methods = [] } = useGetMethodsQuery();
  const { data: payouts = [], isLoading: payoutsLoading } = useGetMerchantPayoutsQuery();
  const { data: users = [] } = useGetUsersQuery();
  const { data: partners = [] } = useGetAdminPartnersQuery();
  const { data: partnerMethods = [] } = useGetAdminPartnerMethodsQuery();
  const sortedPayouts = useMemo(
    () =>
      [...payouts].sort(
        (a, b) =>
          new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      ),
    [payouts]
  );

  const [approvePayout] = useApproveMerchantPayoutMutation();
  const [rejectPayout] = useRejectMerchantPayoutMutation();
  const [createMerchant] = useCreateMerchantMutation();
  const [updateMerchant] = useUpdateMerchantMutation();
  const [deleteMerchant] = useDeleteMerchantMutation();

  /* UI-state */
  const [isMerchantModalOpen, setIsMerchantModalOpen] = useState(false);
  const [editingMerchant, setEditingMerchant] = useState(null);
  const [credsModalData, setCredsModalData] = useState(null);
  const [isTokenModalOpen, setIsTokenModalOpen] = useState(false);
  const [selectedMerchantForTokens, setSelectedMerchantForTokens] = useState(null);

  const handleOpenTokenModal = (merchant) => {
    setSelectedMerchantForTokens(merchant);
    setIsTokenModalOpen(true);
  };
  
  const handleOpenEditMerchantModal = (merchant) => {
    setEditingMerchant(merchant);
    setIsMerchantModalOpen(true);
  };
  
  const handleOpenCreateMerchantModal = () => {
    setEditingMerchant(null);
    setIsMerchantModalOpen(true);
  }

  const getMerchantActionMenu = (row) => ({
    items: [
      { key: 'keys', icon: <KeyOutlined />, label: 'API-ключи' },
      { key: 'edit', icon: <EditOutlined />, label: 'Редактировать' },
      {
        key: 'delete',
        danger: true,
        icon: <DeleteOutlined />,
        label: (
          <Popconfirm
            title="Удалить мерчанта?"
            okText="Удалить" cancelText="Отмена"
            onConfirm={(e) => { e?.stopPropagation(); deleteMerchant(row.merchant_id); }}
            onCancel={(e) => e?.stopPropagation()}
          >
            <span>Удалить</span>
          </Popconfirm>
        ),
      },
    ],
    onClick: ({ key, domEvent }) => {
      domEvent.stopPropagation();
      if (key === 'keys') handleOpenTokenModal(row);
      if (key === 'edit') handleOpenEditMerchantModal(row);
    },
  });

  // ИЗМЕНЕНИЕ: Возвращаем структуру колонок для PrimaryTable
  const columns = useMemo(() => [
    { header: "ID", accessor: "merchant_id" },
    { header: "Имя", accessor: "name" },
    { header: "Баланс", accessor: "balance", render: (v) => `${v} USDT` },
    {
      header: "Методы",
      accessor: "methods",
      render: (items) =>
        Array.isArray(items) && items.length
          ? Array.from(new Set(items.flatMap((method) => method.method_types || []))).join(", ")
          : "—",
    },
    {
      header: "TTL",
      accessor: "requisite_ttl_minutes",
      render: (v) => (v ? `${v} мин` : "—"),
    },
    {
      header: "Статус",
      accessor: "is_active",
      render: (v) => (
        <Tag color={v ? "green" : "red"}>{v ? "Активен" : "Неактивен"}</Tag>
      ),
    },
    {
      header: "Действия",
      accessor: "actions",
      render: (_, row) => (
        <Dropdown menu={getMerchantActionMenu(row)} trigger={['click']} placement="bottomRight">
          <Button type="text" icon={<MoreOutlined />} />
        </Dropdown>
      ),
    },
  ], [getMerchantActionMenu]);
  
  const getPayoutMenu = (row) => ({
      items: [
          { key: "approve", icon: <CheckOutlined />, label: "Подтвердить" },
          {
              key: "reject", danger: true, icon: <CloseOutlined />,
              label: (
                  <Popconfirm title="Отклонить выплату?" okText="Отклонить" cancelText="Отмена"
                      onConfirm={(e) => { e?.stopPropagation(); rejectPayout({ payoutId: row.payout_id }); }}
                      onCancel={(e) => e?.stopPropagation()}
                  >
                      <span>Отклонить</span>
                  </Popconfirm>
              ),
          },
      ],
      onClick: ({ key, domEvent }) => {
          domEvent.stopPropagation();
          if (key === "approve") { approvePayout(row.payout_id); }
      },
  });

  // ИЗМЕНЕНИЕ: Возвращаем структуру колонок для PrimaryTable
  const payoutColumns = [
    { header: "ID", accessor: "payout_id" },
    { header: "Название", accessor: "merchant_name", render: (v) => v || "—" },
    { header: "Мерчант ID", accessor: "merchant" },
    { header: "Сумма", accessor: "amount" },
    { header: "Кошелек", accessor: "wallet_address", render: (v) => v || "—" },
    { header: "Статус", accessor: "status", render: statusLabelRu },
    { header: "Создано", accessor: "created_at", render: (v) => new Date(v).toLocaleString() },
    {
      header: "Действия",
      accessor: "actions",
      render: (_, row) => row.status === "pending" ? (
          <Dropdown menu={getPayoutMenu(row)} trigger={["click"]} placement="bottomRight">
              <Button type="text" icon={<MoreOutlined />} />
          </Dropdown>
      ) : (
          row.status === "approved" ? <CheckCircleOutlined style={{color: 'green'}}/> : <CloseCircleOutlined style={{color: 'red'}}/>
      ),
    },
  ];

  const workerOptions = useMemo(
    () =>
      users
        .filter((user) => user?.role === "worker")
        .map((user) => ({
          label: user.full_name || user.email || `ID ${user.id}`,
          value: user.id,
        })),
    [users]
  );

  const partnerOptions = useMemo(
    () =>
      partners.map((partner) => ({
        label: partner.name || `ID ${partner.id}`,
        value: partner.id,
      })),
    [partners]
  );

  return (
    // ИЗМЕНЕНИЕ: Возвращаем вашу оригинальную разметку и классы
    <div className={classes.wrapper}>
      <div className={classes.header}>
        <h2>Мерчанты</h2>
        <PrimaryButton type="yellow" style={{ width: 170 }} onClick={handleOpenCreateMerchantModal}>
          + Мерчант
        </PrimaryButton>
      </div>
      
      {/* ИЗМЕНЕНИЕ: Возвращаем PrimaryTable */}
      <PrimaryTable
        columns={columns}
        rows={merchants}
        loading={merchantsLoading}
        enableFilter
        enablePagination
      />
      <br />
      <br />

      <section className={classes.tableSection}>
        <h3>Заявки на вывод</h3>
        <br />
        {/* ИЗМЕНЕНИЕ: Возвращаем PrimaryTable */}
        <PrimaryTable
          columns={payoutColumns}
          rows={sortedPayouts}
          loading={payoutsLoading}
          enablePagination
        />
      </section>

      {/* --- Модальные окна остаются на Ant Design для лучшего UX --- */}
      <MerchantModal
        key={editingMerchant?.merchant_id || 'create'}
        open={isMerchantModalOpen}
        methods={methods}
        partnerMethods={partnerMethods}
        workerOptions={workerOptions}
        partnerOptions={partnerOptions}
        merchant={editingMerchant}
        onClose={() => setIsMerchantModalOpen(false)}
        onSave={async (data) => {
          const methodIds = data.method_ids || (data.method_id ? [data.method_id] : []);
          const payload = {
            ...data,
            method_ids: methodIds,
            method_id: data.method_id || methodIds[0],
          };
          try {
            if (editingMerchant) {
              await updateMerchant({ ...payload, merchant_id: editingMerchant.merchant_id }).unwrap();
            } else {
              const res = await createMerchant(payload).unwrap();
              setCredsModalData(res);
            }
            setIsMerchantModalOpen(false);
          } catch (error) {
            message.error(formatApiError(error, "Мерчант не сохранился. Проверьте поля и попробуйте еще раз."));
            throw error;
          }
        }}
      />
      {credsModalData && <CredsModal creds={credsModalData} onClose={() => setCredsModalData(null)} />}
      {selectedMerchantForTokens && (
          <TokenModal
              open={isTokenModalOpen}
              merchant={selectedMerchantForTokens}
              onClose={() => setIsTokenModalOpen(false)}
          />
      )}
    </div>
  );
};

export default MerchantsSettings;

/* ────────────────────────── MODALS (on Ant Design) ────────────────────────── */

const MerchantModal = ({ open, methods, partnerMethods, workerOptions, partnerOptions, merchant, onClose, onSave }) => {
  const [form] = Form.useForm();
  const isEdit = !!merchant;
  const selectedMethodIds = Form.useWatch("method_ids", form) || [];

  useEffect(() => {
    // Устанавливаем значения только если есть объект merchant для редактирования
    if (isEdit && open) {
      form.setFieldsValue({
        ...merchant,
        method_id: getMerchantMethodId(merchant),
        method_ids:
          merchant.method_ids ||
          (merchant.methods || []).map((method) => method.id) ||
          (getMerchantMethodId(merchant) ? [getMerchantMethodId(merchant)] : []),
        method_settings: merchant.method_settings || {},
        assigned_worker_ids: merchant.assigned_worker_ids || [],
        assigned_partner_ids: merchant.assigned_partner_ids || [],
      });
    } else {
      form.resetFields();
    }
  }, [merchant, open, form, isEdit]);

  const handleOk = () => {
    form.validateFields().then(async () => {
      const values = form.getFieldsValue(true);
      const methodIds = values.method_ids || [];
      await onSave({
        ...values,
        method_settings: normalizeMerchantMethodSettings({
          values,
          methods,
          selectedMethodIds: methodIds,
        }),
      });
    }).catch(info => {
      if (info?.errorFields?.length) {
        form.scrollToField(info.errorFields[0].name, { block: "center" });
        message.error("Заполните обязательные поля.");
        return;
      }
      console.log('Validate Failed:', info);
    });
  };

  return (
    <Modal
      open={open}
      className="app-antd-modal"
      title={isEdit ? "Редактировать мерчанта" : "Новый мерчант"}
      onCancel={onClose}
      onOk={handleOk}
      width={920}
    >
      <Divider />
      <Form
        form={form}
        layout="vertical"
        scrollToFirstError
        initialValues={{
          method_id: null,
          is_active: true,
          assigned_worker_ids: [],
          assigned_partner_ids: [],
          method_ids: [],
          method_settings: {},
        }}
      >
        <Form.Item name="name" label="Имя" rules={[{ required: true }]}>
          <Input />
        </Form.Item>
        {/* <Form.Item name="email" label="Email (логин)" rules={[{ required: true, type: 'email' }]}>
          <Input />
        </Form.Item> */}
        <Form.Item name="email" label="Email" rules={isEdit ? [{ type: 'email' }] : [{ required: true, type: 'email' }]}>
          <Input />
        </Form.Item>
        <Form.Item name="full_name" label="Полное имя / Название" rules={isEdit ? [] : [{ required: true }]}>
          <Input />
        </Form.Item>
        <Form.Item name="balance" label="Баланс">
          <InputNumber min={0} style={{ width: '100%' }} addonAfter="USDT" disabled={!isEdit} />
        </Form.Item>
        {isEdit && (
          <Form.Item name="is_active" label="Статус" valuePropName="checked">
            <Switch checkedChildren="Вкл" unCheckedChildren="Выкл" />
          </Form.Item>
        )}
        <Form.Item name="callback_url" label="Callback URL" rules={[{ type: 'url' }]}>
          <Input />
        </Form.Item>
        <Form.Item name="success_url" label="Success URL" rules={[{ type: 'url' }]}>
          <Input placeholder="Если пусто, берем successUri из запроса мерчанта" />
        </Form.Item>
        <Form.Item name="fail_url" label="Fail URL" rules={[{ type: 'url' }]}>
          <Input placeholder="Если пусто, берем failUri из запроса мерчанта" />
        </Form.Item>
        <Form.Item name="flow_url" label="Flow URL" rules={[{ type: 'url' }]}>
          <Input placeholder="Например, https://flow.calypso..." />
        </Form.Item>
        <Form.Item name="dispute_telegram_chat_id" label="ID Telegram-чата для диспутов">
          <Input placeholder="-100..." />
        </Form.Item>
        {isEdit && (
          <Form.Item
            name="requisite_ttl_minutes"
            label="Время жизни реквизита"
            rules={[
              {
                type: "number",
                min: 1,
                max: 1440,
                message: "TTL должен быть от 1 до 1440 минут",
              },
            ]}
          >
            <InputNumber min={1} max={1440} style={{ width: '100%' }} addonAfter="мин" />
          </Form.Item>
        )}
        <Form.Item name="secret_key" label="Секретный ключ">
          <Input.Password />
        </Form.Item>
        <Form.Item name="method_ids" label="Привязанные методы" rules={[{ required: true }]}>
          <Select mode="multiple" placeholder="Выберите методы мерчанта…">
            {methods.map((m) => <Option key={m.id} value={m.id}>{m.display_name} ({(m.method_types || []).join(", ")})</Option>)}
          </Select>
        </Form.Item>
        <MerchantMethodSettingsTable
          form={form}
          methods={methods.filter((method) => selectedMethodIds.includes(method.id))}
          partnerMethods={partnerMethods}
        />
        <Form.Item name="assigned_worker_ids" label="Привязанные сотрудники">
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="Выберите сотрудников"
            options={workerOptions}
          />
        </Form.Item>
        <Form.Item name="assigned_partner_ids" label="Привязанные провайдеры">
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="Выберите провайдеров"
            options={partnerOptions}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};

const MerchantMethodSettingsTable = ({ form, methods, partnerMethods }) => {
  const [activeSlug, setActiveSlug] = useState("");
  const groups = useMemo(() => {
    const bySlug = new Map();

    methods.forEach((method) => {
      (method.method_types || []).forEach((slug) => {
        if (!bySlug.has(slug)) {
          bySlug.set(slug, {
            slug,
            methods: [],
          });
        }
        bySlug.get(slug).methods.push(method);
      });
    });

    return Array.from(bySlug.values());
  }, [methods]);

  useEffect(() => {
    if (!groups.length) return;
    if (!groups.some((group) => group.slug === activeSlug)) {
      setActiveSlug(groups[0].slug);
    }
  }, [activeSlug, groups]);

  if (!groups.length) return null;

  const selectedGroup = groups.find((group) => group.slug === activeSlug) || groups[0];

  const getProviderOptions = (merchantMethod) => {
    const linkedIds = merchantMethod.partner_method_ids || (merchantMethod.partner_methods || []).map((method) => method.id);
    const source = linkedIds?.length
      ? partnerMethods.filter((method) => linkedIds.includes(method.id))
      : partnerMethods.filter((method) => (method.method_type_codes || []).includes(selectedGroup.slug));

    return source.map((method) => ({
      value: method.id,
      label: `${method.partner_name || "—"} / ${method.display_label || method.display_name || `#${method.id}`} · ${method.adapter_type}`,
    }));
  };

  const methodRows = selectedGroup.methods.map((method, index) => ({
    key: method.id,
    index,
    method,
  }));

  const seedMethodSetting = (slug, method, index) => {
    const path = ["method_settings", slug, "methods", String(method.id)];
    const existing = form.getFieldValue(path) || {};
    form.setFieldValue(path, {
      enabled: existing.enabled !== undefined ? existing.enabled : true,
      partner_method_ids:
        existing.partner_method_ids !== undefined
          ? existing.partner_method_ids
          : getMethodPartnerIds(method),
      route_priority: existing.route_priority !== undefined ? existing.route_priority : index + 1,
      rate_provider: existing.rate_provider || method.rate_provider || "rapira",
      rate_markup_pct: existing.rate_markup_pct !== undefined ? existing.rate_markup_pct : null,
      payin_fee_pct:
        existing.payin_fee_pct !== undefined
          ? existing.payin_fee_pct
          : method.payin_fee_pct || "0.00",
      min_amount: existing.min_amount !== undefined ? existing.min_amount : null,
      max_amount: existing.max_amount !== undefined ? existing.max_amount : null,
      requisite_ttl_minutes:
        existing.requisite_ttl_minutes !== undefined
          ? existing.requisite_ttl_minutes
          : null,
    });
  };

  useEffect(() => {
    groups.forEach((group) => {
      group.methods.forEach((method, index) => seedMethodSetting(group.slug, method, index));
    });
  }, [groups, form]);

  const settingsColumns = [
    {
      title: "Метод",
      dataIndex: "method",
      width: 180,
      render: (method) => (
        <div>
          <strong>{method.display_name}</strong>
          <div style={{ color: "#888", fontSize: 12 }}>{selectedGroup.slug}</div>
        </div>
      ),
    },
    {
      title: "Вкл",
      width: 80,
      render: (_, row) => (
        <Form.Item name={["method_settings", selectedGroup.slug, "methods", String(row.method.id), "enabled"]} valuePropName="checked" preserve style={{ marginBottom: 0 }}>
          <Switch />
        </Form.Item>
      ),
    },
    {
      title: "Каскад провайдеров",
      width: 360,
      render: (_, row) => (
        <Form.Item
          name={["method_settings", selectedGroup.slug, "methods", String(row.method.id), "partner_method_ids"]}
          extra="Порядок выбранных методов — порядок опроса."
          preserve
          style={{ marginBottom: 0 }}
        >
          <Select mode="multiple" allowClear placeholder="Авто, если пусто" options={getProviderOptions(row.method)} />
        </Form.Item>
      ),
    },
    {
      title: "Место в каскаде",
      width: 150,
      render: (_, row) => (
        <Form.Item name={["method_settings", selectedGroup.slug, "methods", String(row.method.id), "route_priority"]} preserve style={{ marginBottom: 0 }}>
          <InputNumber min={1} max={999} step={1} style={{ width: "100%" }} />
        </Form.Item>
      ),
    },
    {
      title: "Курс мерчу",
      width: 160,
      render: (_, row) => (
        <Form.Item name={["method_settings", selectedGroup.slug, "methods", String(row.method.id), "rate_provider"]} preserve style={{ marginBottom: 0 }}>
          <Select>
            <Option value="rapira">Rapira</Option>
            <Option value="rapirared">Rapira Red</Option>
            <Option value="rapiragreen">Rapira Green</Option>
            <Option value="bybit">Bybit</Option>
            <Option value="hybrid">Hybrid</Option>
          </Select>
        </Form.Item>
      ),
    },
    {
      title: "Надбавка %",
      width: 120,
      render: (_, row) => (
        <Form.Item name={["method_settings", selectedGroup.slug, "methods", String(row.method.id), "rate_markup_pct"]} preserve style={{ marginBottom: 0 }}>
          <InputNumber
            stringMode
            step="0.01"
            min={-100}
            parser={(value) => value?.replace(",", ".")}
            placeholder="+%"
            style={{ width: "100%" }}
          />
        </Form.Item>
      ),
    },
    {
      title: "Комиссия мерча %",
      width: 150,
      render: (_, row) => (
        <Form.Item name={["method_settings", selectedGroup.slug, "methods", String(row.method.id), "payin_fee_pct"]} preserve style={{ marginBottom: 0 }}>
          <InputNumber min={0} max={100} stringMode step="0.01" style={{ width: "100%" }} />
        </Form.Item>
      ),
    },
    {
      title: "Мин сумма",
      width: 130,
      render: (_, row) => (
        <Form.Item name={["method_settings", selectedGroup.slug, "methods", String(row.method.id), "min_amount"]} preserve style={{ marginBottom: 0 }}>
          <InputNumber min={0} stringMode step="0.01" placeholder="без мин" style={{ width: "100%" }} />
        </Form.Item>
      ),
    },
    {
      title: "Макс сумма",
      width: 130,
      render: (_, row) => (
        <Form.Item name={["method_settings", selectedGroup.slug, "methods", String(row.method.id), "max_amount"]} preserve style={{ marginBottom: 0 }}>
          <InputNumber min={0} stringMode step="0.01" placeholder="без макс" style={{ width: "100%" }} />
        </Form.Item>
      ),
    },
    {
      title: "TTL, мин",
      width: 140,
      render: (_, row) => (
        <Form.Item name={["method_settings", selectedGroup.slug, "methods", String(row.method.id), "requisite_ttl_minutes"]} preserve style={{ marginBottom: 0 }}>
          <InputNumber min={1} max={1440} placeholder="общий" style={{ width: "100%" }} />
        </Form.Item>
      ),
    },
  ];

  return (
    <div style={{ marginBottom: 24 }}>
      <Title level={4}>Настройки методов мерчанта</Title>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        {groups.map((group) => (
          <Button
            key={group.slug}
            type={group.slug === selectedGroup.slug ? "primary" : "default"}
            onClick={() => setActiveSlug(group.slug)}
          >
            {group.slug}
          </Button>
        ))}
      </div>
      <Table
        size="small"
        pagination={false}
        columns={settingsColumns}
        dataSource={methodRows}
        scroll={{ x: 1500 }}
      />
    </div>
  );
};

const CredsModal = ({ creds, onClose }) => (
  <Modal
    open={!!creds}
    className="app-antd-modal"
    title="Учётные данные созданы"
    onOk={onClose}
    onCancel={onClose}
    footer={[<Button key="ok" type="primary" onClick={onClose}>OK</Button>]}
  >
  <Divider />
    <p><strong>Merchant ID:</strong> <code>{creds.merchant_id}</code></p>
    <p><strong>Secret Key:</strong> <code>{creds.secret_key}</code></p>
    <p><strong>Email:</strong> {creds.email}</p>
    <p><strong>Пароль:</strong> <code>{creds.password}</code></p>
    <p style={{color: 'red'}}>Сохраните пароль. Он больше не будет показан.</p>
  </Modal>
);

const TokenModal = ({ open, merchant, onClose }) => {
  const { data: tokens = [], refetch } = useGetMerchantTokensQuery(merchant?.merchant_id, { skip: !merchant });
  const [createToken, { isLoading }] = useCreateTokenMutation();

  const handleGenerate = async () => {
    const tokenNumber = tokens.length + 1;
    await createToken({
      merchantId: merchant.merchant_id,
      name: `${merchant.name || "merchant"}-token-${tokenNumber}`,
    }).unwrap();
    refetch();
  };
  
  const tokenColumns = [
      {title: 'Merchant ID', key: 'merchant_id', render: () => <code>{merchant?.merchant_id}</code>},
      {title: 'Токен', dataIndex: 'key', key: 'key', render: (k) => <code>{k}</code>},
  ];

  return (
    <Modal
      open={open}
      className="app-antd-modal"
      width={700}
      style={{ maxWidth: '100%' }}
      title={`API-ключи для «${merchant?.name}»`}
      onCancel={onClose}
      footer={<Button onClick={onClose}>Закрыть</Button>}
    >
      <Divider />
      <Table size="small" columns={tokenColumns} dataSource={tokens} rowKey="key" pagination={false} />
      <Button
        type="primary"
        loading={isLoading}
        onClick={handleGenerate}
        style={{ marginTop: 24 }}
      >
        Сгенерировать токен
      </Button>
    </Modal>
  );
};
