import React, { useEffect } from 'react';
import {
  GitBranch,
  Minus,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { FONT_SCALE_STEP, MAX_FONT_SCALE, MIN_FONT_SCALE } from '../../app/hooks/useFontScale';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  fontScale: number;
  onChangeFontScale: (scale: number) => void;
  onResetFontScale: () => void;
  vaultDir: string;
  itemCounts: {
    notes: number;
    journals: number;
    tasks: number;
    events: number;
  };
}

export function SettingsModal({
  open,
  onClose,
  theme,
  onToggleTheme,
  fontScale,
  onChangeFontScale,
  onResetFontScale,
  vaultDir,
  itemCounts,
}: SettingsModalProps): React.ReactElement | null {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const scalePercent = Math.round(fontScale * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Picortex Settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-2xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-outline-variant/60 bg-surface-container-low shadow-2xl"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-outline-variant/40 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-on-surface">Settings & Preferences</h2>
            <p className="text-xs text-on-surface-variant">
              Appearance, typography scaling, and local vault posture
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-7 w-7 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-surface-container-highest hover:text-on-surface"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <section className="rounded-2xl border border-outline-variant/40 bg-surface p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                  <Monitor className="h-3.5 w-3.5 text-primary" />
                  Appearance
                </h3>
                <p className="mt-1 text-xs text-on-surface">
                  Current theme: <span className="font-semibold capitalize">{theme}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleTheme}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-outline-variant/60 bg-surface-container px-3 py-1.5 text-xs font-semibold text-on-surface transition hover:bg-surface-container-highest"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                    Switch to Light
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-primary" />
                    Switch to Dark
                  </>
                )}
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-outline-variant/40 bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                  Typography Scale
                </h3>
                <p className="mt-1 text-xs text-on-surface-variant">
                  Applies to Notes, Journal, Tasks & Calendar. On Knowledge Graph,{' '}
                  <kbd className="rounded bg-surface-container-highest px-1 py-0.5 font-mono text-[10px]">
                    Ctrl/Cmd + +/-
                  </kbd>{' '}
                  zooms the canvas.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-primary/15 px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-primary">
                {scalePercent}%
              </span>
            </div>

            <div className="mt-3.5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onChangeFontScale(fontScale - FONT_SCALE_STEP)}
                disabled={fontScale <= MIN_FONT_SCALE}
                aria-label="Decrease font size"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-outline-variant/60 bg-surface-container text-on-surface hover:bg-surface-container-highest disabled:opacity-40"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>

              <input
                type="range"
                min={MIN_FONT_SCALE}
                max={MAX_FONT_SCALE}
                step={FONT_SCALE_STEP}
                value={fontScale}
                onChange={(e) => onChangeFontScale(Number(e.target.value))}
                aria-label="Font scale"
                className="flex-1 accent-primary"
              />

              <button
                type="button"
                onClick={() => onChangeFontScale(fontScale + FONT_SCALE_STEP)}
                disabled={fontScale >= MAX_FONT_SCALE}
                aria-label="Increase font size"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-outline-variant/60 bg-surface-container text-on-surface hover:bg-surface-container-highest disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={onResetFontScale}
                disabled={fontScale === 1}
                title="Reset font scale to 100%"
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-outline-variant/60 bg-surface-container px-2.5 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container-highest disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-outline-variant/40 bg-surface p-4">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Encrypted Vault
            </h3>
            <p className="mt-1.5 truncate font-mono text-[11px] text-on-surface-variant">
              {vaultDir || 'Vault path unavailable'}
            </p>
            <div className="mt-3 grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-surface-container-low p-2">
                <div className="font-mono text-sm font-semibold text-on-surface">
                  {itemCounts.notes}
                </div>
                <div className="text-[10px] text-on-surface-variant">Notes</div>
              </div>
              <div className="rounded-xl bg-surface-container-low p-2">
                <div className="font-mono text-sm font-semibold text-on-surface">
                  {itemCounts.journals}
                </div>
                <div className="text-[10px] text-on-surface-variant">Journals</div>
              </div>
              <div className="rounded-xl bg-surface-container-low p-2">
                <div className="font-mono text-sm font-semibold text-on-surface">
                  {itemCounts.tasks}
                </div>
                <div className="text-[10px] text-on-surface-variant">Tasks</div>
              </div>
              <div className="rounded-xl bg-surface-container-low p-2">
                <div className="font-mono text-sm font-semibold text-on-surface">
                  {itemCounts.events}
                </div>
                <div className="text-[10px] text-on-surface-variant">Events</div>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-dashed border-outline-variant/60 bg-surface/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                <GitBranch className="h-3.5 w-3.5 text-primary" />
                Atomic GitHub Sync
              </h3>
              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                Scheduled Tomorrow
              </span>
            </div>
            <p className="mt-1.5 text-xs text-on-surface-variant">
              Incremental `gitService.ts` and `githubSync.ts` push/pull for dirty and deleted
              `*.md.enc.json` files is queued for tomorrow's build.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
