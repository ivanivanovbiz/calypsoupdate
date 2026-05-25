import React from 'react';
import { Tag, Card, Descriptions, Badge, Empty, Space, Typography, Avatar } from 'antd';
import { UserOutlined, ApiOutlined, GlobalOutlined, PercentageOutlined } from '@ant-design/icons';
import { useGetPartnerMeQuery } from '@/api/partner';
import classes from './partnerProfile.module.scss';

const { Title, Text } = Typography;

const PartnerProfile = () => {
    const { data: partner, isLoading, isError } = useGetPartnerMeQuery();

    if (isLoading) return <div className={classes.loading}>Загрузка профиля...</div>;
    if (isError) return <div className={classes.error}>Ошибка загрузки профиля</div>;

    return (
        <div className={classes.container}>
            <Title level={2} className={classes.mainTitle}>Профиль провайдера</Title>
            
            <Card className={classes.profileCard} bordered={false}>
                <div className={classes.profileHeader}>
                    <Avatar size={64} icon={<UserOutlined />} className={classes.avatar} />
                    <div className={classes.headerText}>
                        <Title level={3} style={{ margin: 0 }}>{partner?.name}</Title>
                        <Badge status={partner?.is_active ? "success" : "error"} text={partner?.is_active ? "Активен" : "Приостановлен"} />
                    </div>
                </div>

                <Descriptions title="Основная информация" bordered column={{ xxl: 2, xl: 2, lg: 2, md: 1, sm: 1, xs: 1 }} style={{ marginTop: 24 }}>
                    <Descriptions.Item label="Название">{partner?.name}</Descriptions.Item>
                    <Descriptions.Item label="ФИО владельца">{partner?.full_name || 'Не указано'}</Descriptions.Item>
                    <Descriptions.Item label="Email">{partner?.email}</Descriptions.Item>
                    <Descriptions.Item label="ID провайдера"><code>{partner?.id}</code></Descriptions.Item>
                </Descriptions>
            </Card>

            <div className={classes.methodsSection}>
                <Title level={4} style={{ marginBottom: 20 }}>Ваши методы интеграции</Title>
                
                {(partner?.methods || []).length === 0 ? (
                    <Empty description="У вас пока нет настроенных методов." />
                ) : (
                    <div className={classes.methodsGrid}>
                        {partner.methods.map(m => (
                            <Card 
                                key={m.id} 
                                className={classes.methodCard} 
                                title={
                                    <Space>
                                        <ApiOutlined />
                                        <span>{m.display_name}</span>
                                    </Space>
                                }
                                extra={<Tag color={m.is_active ? "green" : "red"}>{m.is_active ? "Активен" : "Выкл"}</Tag>}
                                hoverable
                            >
                                <div className={classes.methodInfo}>
                                    <p><GlobalOutlined /> <strong>Валюта:</strong> <Text strong>{m.currency}</Text></p>
                                    <p><PercentageOutlined /> <strong>Комиссия:</strong> <Text type="danger" strong>{m.commission_pct}%</Text></p>
                                    <div className={classes.typesRow}>
                                        {(m.method_types_detail || []).map(t => (
                                            <Tag key={t.slug} color="blue">{t.name}</Tag>
                                        ))}
                                    </div>
                                    <div className={classes.apiUrl}>
                                        <Text type="secondary" size="small">API Endpoint:</Text>
                                        <pre>{m.api_url}</pre>
                                    </div>
                                </div>
                            </Card>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default PartnerProfile;
