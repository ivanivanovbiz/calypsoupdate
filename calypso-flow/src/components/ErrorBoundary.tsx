import React from 'react';

type ErrorBoundaryState = {
  hasError: boolean;
  message?: string;
  stack?: string;
  componentStack?: string;
};

class ErrorBoundary extends React.Component<React.PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message, stack: error?.stack };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    this.setState({
      hasError: true,
      message: error?.message || undefined,
      stack: error?.stack || undefined,
      componentStack: info?.componentStack || undefined,
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            background: '#0b0b0b',
            color: '#f87171',
            minHeight: '100vh',
            padding: '24px',
            fontFamily:
              'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
            whiteSpace: 'pre-wrap',
          }}
        >
          {`[react error]\n${this.state.message || 'Unknown error'}\n\n${this.state.stack || ''}\n\n${this.state.componentStack || ''}`}
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
