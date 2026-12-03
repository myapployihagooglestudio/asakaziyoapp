import React from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface FeatureErrorBoundaryProps {
  featureName: string;
  children: React.ReactNode;
  onGoHome?: () => void;
  fallbackHint?: string;
}

interface FeatureErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Resilient React ErrorBoundary that prevents any feature section (Hifz, Community, Media, Admin)
 * from collapsing into a blank/black screen upon unexpected runtime, data, or rendering errors.
 */
export class FeatureErrorBoundary extends React.Component<
  FeatureErrorBoundaryProps,
  FeatureErrorBoundaryState
> {
  constructor(props: FeatureErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: unknown): FeatureErrorBoundaryState {
    const msg =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
        ? error
        : 'Kutilmagan interfeys xatoligi yuz berdi.';
    return {
      hasError: true,
      errorMessage: msg,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[ASAKA ZIYO ErrorBoundary:${this.props.featureName}]`, error, info.componentStack);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="my-6 mx-auto max-w-xl rounded-3xl bg-white dark:bg-[#0B1713] border border-amber-500/35 p-6 sm:p-8 shadow-xl space-y-4 text-center"
        >
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[#091813] dark:text-[#F7F4EC]">
              {this.props.featureName} boʻlimida vaqtinchalik xatolik
            </h2>
            <p className="text-xs sm:text-sm text-[#4A625A] dark:text-[#9BB0A8] leading-relaxed">
              {this.props.fallbackHint ||
                'Maʼlumotlarni koʻrsatishda kutilmagan xato yuz berdi. Sizning saqlangan maʼlumotlaringiz xavfsiz holatda.'}
            </p>
            {this.state.errorMessage && (
              <p className="text-[11px] font-mono text-rose-600 dark:text-rose-300 bg-rose-500/10 rounded-xl px-3 py-2 break-words">
                {this.state.errorMessage}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#064E3B] dark:bg-[#C8A85E] text-[#F7F4EC] dark:text-[#040B08] text-xs font-bold hover:brightness-105 transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Qayta yuklash</span>
            </button>
            {this.props.onGoHome && (
              <button
                type="button"
                onClick={this.props.onGoHome}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#064E3B]/20 dark:border-white/15 text-[#091813] dark:text-[#F7F4EC] text-xs font-semibold hover:bg-[#064E3B]/5 dark:hover:bg-white/5 transition cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Bosh sahifa</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
