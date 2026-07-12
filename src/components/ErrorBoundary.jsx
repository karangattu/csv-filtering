import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

/**
 * Catches render errors so a single panel/view failure does not white-screen the app.
 * Use `resetKeys` to auto-reset when upstream data/identity changes.
 */
export class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, errorInfo: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, errorInfo) {
        this.setState({ errorInfo });
        if (typeof this.props.onError === 'function') {
            this.props.onError(error, errorInfo);
        }
        console.error('[ErrorBoundary]', error, errorInfo?.componentStack);
    }

    componentDidUpdate(prevProps) {
        if (!this.state.hasError) return;
        const keys = this.props.resetKeys;
        if (!keys || !prevProps.resetKeys) return;
        const changed = keys.some((key, i) => key !== prevProps.resetKeys[i]);
        if (changed) {
            this.reset();
        }
    }

    reset = () => {
        this.setState({ hasError: false, error: null, errorInfo: null });
        if (typeof this.props.onReset === 'function') {
            this.props.onReset();
        }
    };

    render() {
        if (this.state.hasError) {
            if (typeof this.props.fallback === 'function') {
                return this.props.fallback({
                    error: this.state.error,
                    reset: this.reset,
                });
            }
            if (this.props.fallback) {
                return this.props.fallback;
            }

            const title = this.props.title || 'Something went wrong';
            const compact = Boolean(this.props.compact);

            return (
                <div
                    role="alert"
                    className={
                        compact
                            ? 'rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 p-4'
                            : 'rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 p-8 text-center'
                    }
                >
                    <div className={`flex ${compact ? 'items-start gap-3' : 'flex-col items-center gap-3'}`}>
                        <div className="bg-red-100 dark:bg-red-900/40 p-2 rounded-full shrink-0">
                            <AlertTriangle className="text-red-600 dark:text-red-400" size={compact ? 18 : 28} />
                        </div>
                        <div className={compact ? 'flex-1 min-w-0' : ''}>
                            <h3 className="font-semibold text-red-800 dark:text-red-200 text-sm sm:text-base">
                                {title}
                            </h3>
                            <p className="text-sm text-red-700/80 dark:text-red-300/80 mt-1">
                                {this.props.message ||
                                    'This section crashed while rendering. Your data is still in memory — try again or switch views.'}
                            </p>
                            {this.state.error?.message && (
                                <p className="mt-2 text-xs font-mono text-red-600/70 dark:text-red-400/70 break-all">
                                    {this.state.error.message}
                                </p>
                            )}
                            <button
                                type="button"
                                onClick={this.reset}
                                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors"
                            >
                                <RefreshCw size={14} />
                                Try again
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}
