import { Component, type ErrorInfo, type ReactNode } from 'react';
import { IconAlertTriangle } from './Icons';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-boundary-screen" role="alert">
          <div className="error-boundary-card">
            <div className="error-boundary-icon" aria-hidden="true">
              <IconAlertTriangle size={28} />
            </div>
            <h1 className="error-boundary-title">เกิดข้อผิดพลาดที่ไม่คาดคิด</h1>
            <p className="error-boundary-desc">
              ขออภัย ระบบไม่สามารถแสดงหน้านี้ได้ในขณะนี้ กรุณาลองโหลดหน้าเว็บใหม่อีกครั้ง
            </p>
            {import.meta.env.DEV && this.state.message && (
              <pre className="error-boundary-detail">{this.state.message}</pre>
            )}
            <button type="button" className="form-submit-btn" onClick={this.handleReload}>
              โหลดหน้าเว็บใหม่
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
