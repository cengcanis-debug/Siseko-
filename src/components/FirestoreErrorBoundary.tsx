import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class FirestoreErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  declare state: State;
  declare props: { children: React.ReactNode };
  declare setState: (nextState: State) => void;

  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected ZAtax error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('ZAtax ErrorBoundary caught:', error?.message || error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#070b13] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#0D1527] border border-rose-500/40 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-rose-300 font-bold text-sm">
              <AlertTriangle className="w-5 h-5 text-rose-400" />
              <span>ZAtax Security &amp; Runtime Guard Triggered</span>
            </div>
            <p className="text-xs text-slate-300 font-mono break-words bg-black/40 p-3 rounded-xl border border-white/10">
              {this.state.errorMessage}
            </p>
            <button
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Recover Workspace</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
