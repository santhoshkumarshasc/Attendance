import React from 'react';
import { formatUserFriendlyError } from '../lib/firebase';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: formatUserFriendlyError(error, 'An unexpected application error occurred.'),
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-crimson-grid text-[#2B0B10] flex items-center justify-center p-6">
          <div className="max-w-md w-full crimson-card rounded-[28px] p-8">
            <h1 className="font-display text-2xl font-bold uppercase text-[#6E1420] mb-2">
              Something went wrong
            </h1>
            <p className="text-sm text-[#6E1420]/80 mb-6 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-smooth px-5 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] transition-colors cursor-pointer"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
