import { Lock } from 'lucide-react';

export function App() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface text-on-surface p-6">
      <div className="max-w-md w-full rounded-[28px] bg-surface-container-low border border-outline-variant/60 p-8 text-center space-y-5 shadow-sm">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-primary-container text-on-primary-container flex items-center justify-center">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">Picortex</h1>
          <p className="text-sm text-on-surface-variant">End-to-End Encrypted Markdown Workspace</p>
        </div>
      </div>
    </div>
  );
}
