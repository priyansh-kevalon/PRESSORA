import { Component } from "react";

/**
 * Top-level React error boundary for graceful UI recovery.
 */
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || "An unexpected UI error occurred.",
    };
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: "" });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-stone-50 px-6">
          <div className="max-w-md rounded-xl border border-stone-200 bg-white p-8 shadow-sm">
            <p className="text-xs font-semibold tracking-widest text-rose-700 uppercase">
              Application Error
            </p>
            <h1 className="mt-2 font-serif text-2xl font-bold text-stone-900">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-stone-600">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="mt-6 rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-stone-800"
            >
              Try again
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
