import { Component } from "react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || "Unexpected rendering error." };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="sc-surface mx-auto my-12 max-w-lg p-6 text-center">
          <h2 className="text-[17px] font-semibold text-[var(--sc-ink)]">Something went wrong</h2>
          <p className="mt-2 text-[13px] text-[var(--sc-muted)]">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="sc-btn sc-btn-primary mt-5"
          >
            Reload application
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
