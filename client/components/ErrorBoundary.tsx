import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Prevents rendering exceptions inside dynamic telemetry panels from blanking the UI.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Unexpected rendering error.',
    };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[AeroShield UI ErrorBoundary]', error.message, info.componentStack);
  }

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <section className="card error-banner" role="alert" aria-live="assertive">
          <h2 className="subsection-heading">
            {this.props.fallbackTitle ?? 'Something went wrong displaying this section'}
          </h2>
          <p>{this.state.message}</p>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
            }}
          >
            Try recovering panel
          </button>
        </section>
      );
    }

    return this.props.children;
  }
}
