import React from 'react';
import { AlertCircle, CheckCircle2, Loader2, Search, Shield } from 'lucide-react';
import type { WorkspaceSection } from '../../app/hooks/useGlobalShortcuts';
import type { VaultSaveStatus } from '../../app/hooks/useVault';

interface AppHeaderProps {
  activeSection: WorkspaceSection;
  saveStatus: VaultSaveStatus;
  totalEncryptedFiles: number;
  onOpenPalette: () => void;
  onOpenInspector: () => void;
}

const SECTION_META: Record<WorkspaceSection, { title: string; subtitle: string }> = {
  journal: {
    title: 'Morning Pages',
    subtitle: 'Daily distraction-free stream • 750-word target',
  },
  notes: {
    title: 'Notes',
    subtitle: 'Atomic Markdown & bi-directional knowledge base',
  },
  tasks: {
    title: 'Tasks',
    subtitle: 'Action items, subtasks & natural-language scheduling',
  },
  calendar: {
    title: 'Calendar',
    subtitle: 'Unified timeline for scheduled tasks & events',
  },
  graph: {
    title: 'Knowledge Graph',
    subtitle: 'Interactive force-directed map of your vault',
  },
};

export function AppHeader({
  activeSection,
  saveStatus,
  totalEncryptedFiles,
  onOpenPalette,
  onOpenInspector,
}: AppHeaderProps): React.ReactElement {
  const meta = SECTION_META[activeSection];

  return (
    <header className="grid h-13 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-outline-variant/40 bg-surface px-4 select-none">
      {/* Left: Active Pillar Title */}
      <div className="min-w-0 justify-self-start">
        <div className="flex items-center gap-2">
          <h1 className="truncate text-sm font-semibold tracking-tight text-on-surface">
            {meta.title}
          </h1>
          <span className="hidden rounded-full bg-primary-container/70 px-2 py-0.5 text-[10px] font-medium text-on-primary-container sm:inline-block">
            AES-256-GCM
          </span>
        </div>
        <p className="truncate text-xs text-on-surface-variant">{meta.subtitle}</p>
      </div>

      {/* Center: Command Palette Trigger (Locked at exact horizontal center) */}
      <button
        type="button"
        onClick={onOpenPalette}
        className="flex h-8 w-72 max-w-xs items-center justify-between gap-2 justify-self-center rounded-full border border-outline-variant/60 bg-surface-container-low px-3.5 text-xs text-on-surface-variant transition-colors hover:border-primary/60 hover:bg-surface-container sm:w-80"
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate">Jump to note, task, or command...</span>
        </span>
        <kbd className="shrink-0 rounded bg-surface-container-highest px-1.5 py-0.5 font-mono text-[10px] text-on-surface-variant">
          Ctrl+Shift+P
        </kbd>
      </button>

      {/* Right: Fixed-Width Encryption & Persistence Status Pill */}
      <div className="flex shrink-0 items-center gap-2 justify-self-end">
        <button
          type="button"
          onClick={onOpenInspector}
          title="Open E2EE Ciphertext Inspector (Ctrl+Shift+E)"
          className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant/50 bg-surface-container-low px-3 py-1 text-xs font-medium text-on-surface-variant transition-colors hover:border-primary/50 hover:text-on-surface"
        >
          {saveStatus === 'saving' ? (
            <>
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
              <span className="hidden w-[62px] text-left md:inline-block">Sealing...</span>
            </>
          ) : saveStatus === 'error' ? (
            <>
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-500" />
              <span className="hidden w-[62px] text-left text-red-500 md:inline-block">
                Save Error
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="hidden w-[62px] text-left md:inline-block">Encrypted</span>
            </>
          )}
          <span className="mx-0.5 text-outline-variant">•</span>
          <Shield className="h-3 w-3 shrink-0 text-primary" />
          <span className="min-w-[14px] text-right font-mono text-[11px] tabular-nums">
            {totalEncryptedFiles}
          </span>
        </button>
      </div>
    </header>
  );
}
