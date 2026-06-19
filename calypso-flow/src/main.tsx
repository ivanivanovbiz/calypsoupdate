import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import './i18n';
import ErrorBoundary from './components/ErrorBoundary';

const showRuntimeError = (title: string, message: string) => {
    if (typeof document === 'undefined') return;
    let container = document.getElementById('runtime-error-overlay');
    if (!container) {
        container = document.createElement('div');
        container.id = 'runtime-error-overlay';
        container.style.position = 'fixed';
        container.style.inset = '0';
        container.style.zIndex = '9999';
        container.style.background = '#0b0b0b';
        container.style.color = '#f87171';
        container.style.padding = '24px';
        container.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
        container.style.overflow = 'auto';
        container.style.whiteSpace = 'pre-wrap';
        document.body.appendChild(container);
    }
    container.textContent = `[${title}]\n${message}`;
};

if (typeof window !== 'undefined') {
    window.addEventListener('error', (event) => {
        const msg = event.error?.stack || event.message || String(event.error || event);
        showRuntimeError('runtime error', msg);
    });
    window.addEventListener('unhandledrejection', (event) => {
        const msg = (event.reason && (event.reason.stack || event.reason.message)) || String(event.reason || event);
        showRuntimeError('unhandled rejection', msg);
    });
}

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
root.render(
    <React.StrictMode>
        <ErrorBoundary>
            <App />
        </ErrorBoundary>
    </React.StrictMode>
);
