import React, { useEffect, useMemo } from "react";
import { Card, Form, Input, Button, Space, Typography, Alert, Popconfirm, message } from "antd";
import {
  useGetBotTokenQuery,
  useSetBotTokenMutation,
  useClearBotTokenMutation,
  useGetFinanceBotSettingsQuery,
  useSetFinanceBotSettingsMutation,
  useClearFinanceBotSettingsMutation,
} from "@/api/tgbot";
import { PrimaryTitle } from "@/components/ui/typography";

const TOKEN_RE = /^\d{6,}:[A-Za-z0-9_-]{20,}$/;

export default function TelegramBotSettings() {
  const { data, isFetching, refetch } = useGetBotTokenQuery();
  const {
    data: financeData,
    isFetching: isFinanceFetching,
    refetch: refetchFinance,
  } = useGetFinanceBotSettingsQuery();
  const [setToken, { isLoading: isSaving }] = useSetBotTokenMutation();
  const [clearToken, { isLoading: isClearing }] = useClearBotTokenMutation();
  const [setFinanceSettings, { isLoading: isFinanceSaving }] = useSetFinanceBotSettingsMutation();
  const [clearFinanceSettings, { isLoading: isFinanceClearing }] = useClearFinanceBotSettingsMutation();
  const [form] = Form.useForm();
  const [financeForm] = Form.useForm();

  const mask = useMemo(() => data?.token_mask ?? "", [data]);
  const financeMask = useMemo(() => financeData?.token_mask ?? "", [financeData]);

  useEffect(() => {
    financeForm.setFieldsValue({ chat_id: financeData?.chat_id || "" });
  }, [financeData?.chat_id, financeForm]);

  const onSave = async (vals) => {
    try {
      await setToken(vals.token).unwrap();
      message.success("Токен сохранён");
      form.resetFields(["token"]);
      refetch();
    } catch (e) {
      message.error(e?.data?.detail || "Ошибка сохранения");
    }
  };

  const onClear = async () => {
    try {
      await clearToken().unwrap();
      message.success("Токен удалён");
      refetch();
    } catch {
      message.error("Ошибка удаления");
    }
  };

  const onFinanceSave = async (vals) => {
    try {
      await setFinanceSettings({
        token: vals.token,
        chat_id: vals.chat_id,
      }).unwrap();
      message.success("Финансовый бот сохранён");
      financeForm.resetFields(["token"]);
      refetchFinance();
    } catch (e) {
      message.error(e?.data?.detail || "Ошибка сохранения");
    }
  };

  const onFinanceClear = async () => {
    try {
      await clearFinanceSettings().unwrap();
      message.success("Финансовый бот удалён");
      refetchFinance();
    } catch {
      message.error("Ошибка удаления");
    }
  };

  return (
    <div style={{ maxWidth: 720 }}>
      <PrimaryTitle>Настройки</PrimaryTitle>

      <Card title="Telegram бот уведомлений и диспутов">
        {isFetching ? (
          <Alert type="info" message="Загрузка..." />
        ) : (
          <>
            <Typography.Paragraph style={{ marginBottom: 8 }}>
              Текущий токен бота: <Typography.Text code>{mask || "—"}</Typography.Text>
            </Typography.Paragraph>

            <Form form={form} layout="vertical" onFinish={onSave}>
              <Form.Item
                name="token"
                label="Токен бота уведомлений"
                rules={[
                  { required: true, message: "Введите токен" },
                  {
                    validator: (_, v) =>
                      !v || TOKEN_RE.test(v)
                        ? Promise.resolve()
                        : Promise.reject(new Error("Неверный формат токена")),
                  },
                ]}
              >
                <Input.Password placeholder="1234567890:ABC...XYZ" autoComplete="off" />
              </Form.Item>

              <Space>
                <Button type="primary" htmlType="submit" loading={isSaving}>
                  Сохранить
                </Button>
                <Popconfirm
                  title="Удалить токен?"
                  okText="Да"
                  cancelText="Отмена"
                  onConfirm={onClear}
                  disabled={isClearing || !data?.has_token}
                >
                  <Button danger loading={isClearing} disabled={!data?.has_token}>
                    Удалить токен
                  </Button>
                </Popconfirm>
                <Button onClick={() => refetch()}>Обновить</Button>
              </Space>
            </Form>

            <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>
              Сюда можно вставить токен calypsosupportbot. После сохранения backend применит webhook автоматически.
            </Typography.Paragraph>
          </>
        )}
      </Card>

      <Card title="Финансы" style={{ marginTop: 16 }}>
        {isFinanceFetching ? (
          <Alert type="info" message="Загрузка..." />
        ) : (
          <>
            <Typography.Paragraph style={{ marginBottom: 8 }}>
              Текущий токен бота: <Typography.Text code>{financeMask || "—"}</Typography.Text>
            </Typography.Paragraph>
            <Typography.Paragraph style={{ marginBottom: 16 }}>
              ID Telegram-группы: <Typography.Text code>{financeData?.chat_id || "—"}</Typography.Text>
            </Typography.Paragraph>

            <Form
              form={financeForm}
              layout="vertical"
              onFinish={onFinanceSave}
              initialValues={{ chat_id: financeData?.chat_id || "" }}
            >
              <Form.Item
                name="token"
                label="Токен финансового бота"
                rules={[
                  { required: true, message: "Введите токен" },
                  {
                    validator: (_, v) =>
                      !v || TOKEN_RE.test(v)
                        ? Promise.resolve()
                        : Promise.reject(new Error("Неверный формат токена")),
                  },
                ]}
              >
                <Input.Password placeholder="1234567890:ABC...XYZ" autoComplete="off" />
              </Form.Item>

              <Form.Item
                name="chat_id"
                label="ID Telegram-группы для выводов"
                rules={[
                  { required: true, message: "Введите ID группы" },
                  {
                    pattern: /^-?\d{5,}$/,
                    message: "Неверный формат ID группы",
                  },
                ]}
              >
                <Input placeholder="-1003842074710" autoComplete="off" />
              </Form.Item>

              <Space>
                <Button type="primary" htmlType="submit" loading={isFinanceSaving}>
                  Сохранить
                </Button>
                <Popconfirm
                  title="Удалить настройки финансового бота?"
                  okText="Да"
                  cancelText="Отмена"
                  onConfirm={onFinanceClear}
                  disabled={isFinanceClearing || (!financeData?.has_token && !financeData?.chat_id)}
                >
                  <Button
                    danger
                    loading={isFinanceClearing}
                    disabled={!financeData?.has_token && !financeData?.chat_id}
                  >
                    Удалить
                  </Button>
                </Popconfirm>
                <Button onClick={() => refetchFinance()}>Обновить</Button>
              </Space>
            </Form>
          </>
        )}
      </Card>
    </div>
  );
}
