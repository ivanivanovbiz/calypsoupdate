import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

(window as any).Pusher = Pusher;

// Конфигурация подключения к Soketi
const PUSHER_KEY = import.meta.env.VITE_PUSHER_APP_KEY;
const PUSHER_HOST = import.meta.env.VITE_PUSHER_HOST;
const PUSHER_PORT = import.meta.env.VITE_PUSHER_PORT || 443;
const PUSHER_SCHEME = import.meta.env.VITE_PUSHER_SCHEME || 'https';
const PUSHER_CLUSTER = import.meta.env.VITE_PUSHER_CLUSTER || 'mt1';
const DEBUG = import.meta.env.VITE_PUSHER_DEBUG === 'true';

// Логгер с условным выводом
const log = {
    info: (...args: any[]) => DEBUG && console.log('[WebSocket]', ...args),
    warn: (...args: any[]) => DEBUG && console.warn('[WebSocket]', ...args),
    error: (...args: any[]) => console.error('[WebSocket]', ...args),
};

// Синглтон Echo instance
let echoInstance: Echo<any> | null = null;

/**
 * Создает и возвращает Echo instance для подключения к Soketi
 * Использует синглтон паттерн для переиспользования соединения
 */
export function getEcho(): Echo<any> | null {
    if (echoInstance) {
        return echoInstance;
    }

    if (!PUSHER_KEY || !PUSHER_HOST) {
        log.warn('WebSocket disabled: missing VITE_PUSHER_APP_KEY or VITE_PUSHER_HOST');
        return null;
    }

    try {
        log.info(`Connecting to ${PUSHER_SCHEME}://${PUSHER_HOST}:${PUSHER_PORT}`);
        
        echoInstance = new Echo({
            broadcaster: 'pusher',
            key: PUSHER_KEY,
            cluster: PUSHER_CLUSTER,
            wsHost: PUSHER_HOST,
            wsPort: Number(PUSHER_PORT),
            wssPort: Number(PUSHER_PORT),
            forceTLS: PUSHER_SCHEME === 'https',
            encrypted: PUSHER_SCHEME === 'https',
            disableStats: true,
            enabledTransports: ['ws', 'wss'],
        });

        // Подписываемся на события соединения через Pusher
        const pusher = (echoInstance.connector as any).pusher as Pusher;
        
        pusher.connection.bind('connected', () => {
            log.info('Connected to Soketi');
        });

        pusher.connection.bind('disconnected', () => {
            log.warn('Disconnected from Soketi');
        });

        pusher.connection.bind('error', (error: any) => {
            log.error('Connection error:', error);
        });

        pusher.connection.bind('state_change', (states: { current: string; previous: string }) => {
            log.info(`Connection state: ${states.previous} → ${states.current}`);
        });

    } catch (e) {
        log.error('Failed to initialize Echo:', e);
        echoInstance = null;
    }

    return echoInstance;
}

/**
 * Проверяет, доступен ли WebSocket
 */
export function isWebSocketAvailable(): boolean {
    return !!(PUSHER_KEY && PUSHER_HOST);
}

/**
 * Подписка на канал платежа
 * @param orderId - ID заказа
 * @param onUpdate - callback при обновлении платежа
 * @param onDisconnect - callback при разрыве соединения (для fallback polling)
 * @param onReconnect - callback при восстановлении соединения (для остановки polling)
 * @returns функция отписки или null
 */
export function subscribeToPayment(
    orderId: string,
    onUpdate: (data: any) => void,
    onDisconnect?: () => void,
    onReconnect?: () => void
): (() => void) | null {
    const echo = getEcho();
    if (!echo) {
        log.warn(`Cannot subscribe to payment ${orderId}: Echo not initialized`);
        return null;
    }

    const channelName = `payments.${orderId}`;
    log.info(`Subscribing to channel: ${channelName}`);
    
    const channel = echo.channel(channelName);
    
    // Обработчик события обновления платежа
    channel.listen('.PaymentUpdated', (data: any) => {
        log.info(`Received PaymentUpdated for ${orderId}:`, data);
        onUpdate(data);
    });

    // Логируем события подписки через Pusher channel
    const pusherChannel = (channel as any).subscription;
    if (pusherChannel) {
        pusherChannel.bind('pusher:subscription_succeeded', () => {
            log.info(`Subscribed to ${channelName}`);
        });
        pusherChannel.bind('pusher:subscription_error', (error: any) => {
            log.error(`Subscription error for ${channelName}:`, error);
        });
    }

    // Обработчики состояния соединения
    const pusher = (echo.connector as any).pusher as Pusher;
    
    // При разрыве - переключаемся на polling
    const disconnectHandler = () => {
        log.warn(`Connection lost, switching to fallback polling for ${orderId}`);
        onDisconnect?.();
    };
    
    // При восстановлении - выключаем polling
    const reconnectHandler = () => {
        log.info(`Connection restored, stopping fallback polling for ${orderId}`);
        onReconnect?.();
    };
    
    pusher.connection.bind('disconnected', disconnectHandler);
    pusher.connection.bind('connected', reconnectHandler);

    // Возвращаем функцию отписки
    return () => {
        log.info(`Unsubscribing from channel: ${channelName}`);
        pusher.connection.unbind('disconnected', disconnectHandler);
        pusher.connection.unbind('connected', reconnectHandler);
        echo.leave(channelName);
    };
}

/**
 * Отписка от канала платежа
 * @param orderId - ID заказа
 */
export function unsubscribeFromPayment(orderId: string): void {
    const echo = getEcho();
    if (!echo) {
        return;
    }

    const channelName = `payments.${orderId}`;
    log.info(`Unsubscribing from channel: ${channelName}`);
    echo.leave(channelName);
}

export default getEcho();
