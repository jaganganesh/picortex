import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Heart,
  Keyboard,
  Lock,
  Minus,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { FONT_SCALE_STEP, MAX_FONT_SCALE, MIN_FONT_SCALE } from '../../app/hooks/useFontScale';
import {
  applyFontFamily,
  DEFAULT_FONT_ID,
  ensureGoogleFontLoaded,
  GOOGLE_FONT_OPTIONS,
  type FontOptionId,
} from '../../shared/lib/fontCatalog';
import {
  findShortcutConflict,
  getDefaultShortcuts,
  keyboardEventToBinding,
  SHORTCUT_DEFINITIONS,
  type ShortcutActionId,
  type ShortcutMap,
} from '../../shared/lib/shortcuts';
import {
  createEncryptedBundle,
  createPlaintextBundle,
  downloadJsonFile,
  extractItemsFromBundle,
  parseVaultBundleHeader,
  type EncryptedVaultBundle,
} from '../../shared/lib/vaultBundle';
import type { SyncRunResult } from '../../shared/types/sync';
import type { VaultItem } from '../../shared/types/vault';
import { CloudSyncSection } from './CloudSyncSection';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  fontId: FontOptionId;
  onSaveFontId: (id: FontOptionId) => void;
  fontScale: number;
  onChangeFontScale: (scale: number) => void;
  shortcuts: ShortcutMap;
  onSaveShortcuts: (map: ShortcutMap) => void;
  vaultItems: VaultItem[];
  onImportVaultItems: (items: VaultItem[]) => Promise<void> | void;
  onRunVaultSync: () => Promise<SyncRunResult>;
  vaultDir: string;
  itemCounts: {
    notes: number;
    journals: number;
    tasks: number;
    events: number;
  };
}

type SettingsTab = 'general' | 'shortcuts';

export function SettingsModal({
  open,
  onClose,
  theme,
  onToggleTheme,
  fontId,
  onSaveFontId,
  fontScale,
  onChangeFontScale,
  shortcuts,
  onSaveShortcuts,
  vaultItems,
  onImportVaultItems,
  onRunVaultSync,
  vaultDir,
  itemCounts,
}: SettingsModalProps): React.ReactElement | null {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [draftFontId, setDraftFontId] = useState<FontOptionId>(fontId);
  const [draftFontScale, setDraftFontScale] = useState<number>(fontScale);
  const [draftShortcuts, setDraftShortcuts] = useState<ShortcutMap>(shortcuts);

  // Snapshot saved values when modal opens so Cancel reverts cleanly
  const initialFontRef = useRef<FontOptionId>(fontId);
  const initialScaleRef = useRef<number>(fontScale);

  // Shortcut capture state
  const [capturingAction, setCapturingAction] = useState<ShortcutActionId | null>(null);
  const [shortcutWarning, setShortcutWarning] = useState<string | null>(null);

  // JSON import/export state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [exportPassphraseOpen, setExportPassphraseOpen] = useState(false);
  const [exportPassphrase, setExportPassphrase] = useState('');
  const [pendingEncryptedImport, setPendingEncryptedImport] = useState<EncryptedVaultBundle | null>(
    null,
  );
  const [importPassphrase, setImportPassphrase] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupStatus, setBackupStatus] = useState<{
    tone: 'ok' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    initialFontRef.current = fontId;
    initialScaleRef.current = fontScale;
    setDraftFontId(fontId);
    setDraftFontScale(fontScale);
    setDraftShortcuts(shortcuts);
    setCapturingAction(null);
    setShortcutWarning(null);
    setExportPassphraseOpen(false);
    setExportPassphrase('');
    setPendingEncryptedImport(null);
    setImportPassphrase('');
    setBackupStatus(null);

    // Preload all 6 Google Fonts so each tile renders its own preview typeface
    for (const option of GOOGLE_FONT_OPTIONS) {
      ensureGoogleFontLoaded(option);
    }
  }, [open, fontId, fontScale, shortcuts]);

  const handleCancel = useCallback(() => {
    applyFontFamily(initialFontRef.current);
    onChangeFontScale(initialScaleRef.current);
    setCapturingAction(null);
    onClose();
  }, [onChangeFontScale, onClose]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (capturingAction) {
        event.preventDefault();
        event.stopPropagation();

        if (event.key === 'Escape') {
          setCapturingAction(null);
          setShortcutWarning(null);
          return;
        }

        const binding = keyboardEventToBinding(event);
        if (!binding) return;

        const conflict = findShortcutConflict(draftShortcuts, capturingAction, binding);
        if (conflict) {
          setShortcutWarning(`"${binding}" is already assigned to ${conflict.label}.`);
          return;
        }

        setDraftShortcuts((prev) => ({ ...prev, [capturingAction]: binding }));
        setCapturingAction(null);
        setShortcutWarning(null);
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        handleCancel();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, capturingAction, draftShortcuts, handleCancel]);

  const hasUnsavedChanges = useMemo(() => {
    if (draftFontId !== initialFontRef.current) return true;
    if (Math.abs(draftFontScale - initialScaleRef.current) > 0.001) return true;
    return SHORTCUT_DEFINITIONS.some((def) => draftShortcuts[def.id] !== shortcuts[def.id]);
  }, [draftFontId, draftFontScale, draftShortcuts, shortcuts]);

  if (!open) return null;

  const scalePercent = Math.round(draftFontScale * 100);

  const handleSelectFont = (id: FontOptionId) => {
    setDraftFontId(id);
    applyFontFamily(id);
  };

  const handleScaleChange = (next: number) => {
    const clamped = Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, Number(next.toFixed(2))));
    setDraftFontScale(clamped);
    onChangeFontScale(clamped);
  };

  const handleResetDefaults = () => {
    const defaultShortcuts = getDefaultShortcuts();
    setDraftFontId(DEFAULT_FONT_ID);
    applyFontFamily(DEFAULT_FONT_ID);
    setDraftFontScale(1);
    onChangeFontScale(1);
    setDraftShortcuts(defaultShortcuts);
    setCapturingAction(null);
    setShortcutWarning(null);
  };

  const handleSave = () => {
    onSaveFontId(draftFontId);
    onChangeFontScale(draftFontScale);
    onSaveShortcuts(draftShortcuts);
    setCapturingAction(null);
    onClose();
  };

  const handleExportPlaintext = () => {
    const bundle = createPlaintextBundle(vaultItems);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJsonFile(`picortex-vault-plaintext-${stamp}.json`, bundle);
    setBackupStatus({
      tone: 'ok',
      message: `Exported ${vaultItems.length} items as plaintext JSON.`,
    });
  };

  const handleExportEncrypted = async () => {
    if (!exportPassphrase.trim()) {
      setBackupStatus({ tone: 'error', message: 'Enter a passphrase to encrypt the backup.' });
      return;
    }
    setBackupBusy(true);
    setBackupStatus(null);
    try {
      const bundle = await createEncryptedBundle(vaultItems, exportPassphrase);
      const stamp = new Date().toISOString().slice(0, 10);
      downloadJsonFile(`picortex-vault-encrypted-${stamp}.json`, bundle);
      setExportPassphrase('');
      setExportPassphraseOpen(false);
      setBackupStatus({
        tone: 'ok',
        message: `Exported ${vaultItems.length} items as an AES-256-GCM encrypted JSON bundle.`,
      });
    } catch (error) {
      setBackupStatus({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Encrypted export failed.',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBackupStatus(null);
    setPendingEncryptedImport(null);
    setImportPassphrase('');

    try {
      const raw = await file.text();
      const bundle = parseVaultBundleHeader(raw);

      if (bundle.encrypted) {
        setPendingEncryptedImport(bundle);
        return;
      }

      setBackupBusy(true);
      const items = await extractItemsFromBundle(bundle);
      await onImportVaultItems(items);
      setBackupStatus({
        tone: 'ok',
        message: `Imported ${items.length} items from plaintext JSON bundle.`,
      });
    } catch (error) {
      setBackupStatus({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Failed to read JSON bundle.',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleDecryptAndImport = async () => {
    if (!pendingEncryptedImport) return;
    if (!importPassphrase.trim()) {
      setBackupStatus({ tone: 'error', message: 'Enter the backup passphrase to decrypt.' });
      return;
    }
    setBackupBusy(true);
    setBackupStatus(null);
    try {
      const items = await extractItemsFromBundle(pendingEncryptedImport, importPassphrase);
      await onImportVaultItems(items);
      setPendingEncryptedImport(null);
      setImportPassphrase('');
      setBackupStatus({
        tone: 'ok',
        message: `Decrypted and imported ${items.length} items into your vault.`,
      });
    } catch {
      setBackupStatus({
        tone: 'error',
        message: 'Decryption failed. Check the passphrase and try again.',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Picortex Settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-2xs"
      onClick={handleCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-outline-variant/60 bg-surface-container-low shadow-2xl"
      >
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between border-b border-outline-variant/40 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-on-surface">Settings & Preferences</h2>
            <p className="text-xs text-on-surface-variant">
              Appearance, typography, vault backup, and shortcuts
            </p>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Close settings"
            className="flex h-7 w-7 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-surface-container-highest hover:text-on-surface"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Tab Bar */}
        <div className="flex shrink-0 items-center gap-1.5 border-b border-outline-variant/40 bg-surface-container-lowest/50 px-5 py-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('general');
              setCapturingAction(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === 'general'
                ? 'bg-secondary-container text-on-secondary-container'
                : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            General
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('shortcuts')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === 'shortcuts'
                ? 'bg-secondary-container text-on-secondary-container'
                : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
            Shortcuts
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {activeTab === 'general' ? (
            <>
              {/* Appearance */}
              <section className="rounded-2xl border border-outline-variant/40 bg-surface p-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-on-surface-variant uppercase">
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

              {/* Font Family (3x2 Grid) */}
              <section className="rounded-2xl border border-outline-variant/40 bg-surface p-4">
                <h3 className="text-xs font-semibold tracking-wide text-on-surface-variant uppercase">
                  Font Family
                </h3>
                <div className="mt-3 grid grid-cols-3 gap-2.5">
                  {GOOGLE_FONT_OPTIONS.map((option) => {
                    const selected = draftFontId === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleSelectFont(option.id)}
                        style={{ fontFamily: option.cssFamily }}
                        className={`relative flex flex-col items-start rounded-xl border p-3 text-left transition ${
                          selected
                            ? 'border-primary bg-primary/10 text-on-surface ring-1 ring-primary'
                            : 'border-outline-variant/50 bg-surface-container-low text-on-surface hover:border-outline hover:bg-surface-container'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="truncate text-sm font-semibold">{option.label}</span>
                          {selected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                        </div>
                        <span className="mt-1 truncate text-[11px] text-on-surface-variant">
                          {option.tagline}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Typography Scale */}
              <section className="rounded-2xl border border-outline-variant/40 bg-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold tracking-wide text-on-surface-variant uppercase">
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
                  <span className="shrink-0 rounded-full bg-primary/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-primary tabular-nums">
                    {scalePercent}%
                  </span>
                </div>

                <div className="mt-3.5 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleScaleChange(draftFontScale - FONT_SCALE_STEP)}
                    disabled={draftFontScale <= MIN_FONT_SCALE}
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
                    value={draftFontScale}
                    onChange={(e) => handleScaleChange(Number(e.target.value))}
                    aria-label="Font scale"
                    className="flex-1 accent-primary"
                  />

                  <button
                    type="button"
                    onClick={() => handleScaleChange(draftFontScale + FONT_SCALE_STEP)}
                    disabled={draftFontScale >= MAX_FONT_SCALE}
                    aria-label="Increase font size"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-outline-variant/60 bg-surface-container text-on-surface hover:bg-surface-container-highest disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleScaleChange(1)}
                    disabled={draftFontScale === 1}
                    title="Reset font scale to 100%"
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-outline-variant/60 bg-surface-container px-2.5 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container-highest disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                </div>
              </section>

              {/* Vault Backup (Single-File JSON) */}
              <section className="rounded-2xl border border-outline-variant/40 bg-surface p-4">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-on-surface-variant uppercase">
                  <Download className="h-3.5 w-3.5 text-primary" />
                  Vault Backup (Single-File JSON)
                </h3>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => {
                      setExportPassphraseOpen((v) => !v);
                      setBackupStatus(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary transition hover:opacity-90 disabled:opacity-50"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Export Encrypted JSON
                  </button>

                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={handleExportPlaintext}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/60 bg-surface-container px-3 py-1.5 text-xs font-semibold text-on-surface transition hover:bg-surface-container-highest disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Plaintext JSON
                  </button>

                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/60 bg-surface-container px-3 py-1.5 text-xs font-semibold text-on-surface transition hover:bg-surface-container-highest disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Import JSON File…
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportFileChange}
                    className="hidden"
                  />
                </div>

                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-on-surface-variant">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  Plaintext JSON exposes unencrypted vault data. Use Encrypted JSON for cloud or
                  shared storage.
                </p>

                {exportPassphraseOpen && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-outline-variant/50 bg-surface-container-low p-2.5">
                    <input
                      type="password"
                      value={exportPassphrase}
                      onChange={(e) => setExportPassphrase(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleExportEncrypted();
                      }}
                      placeholder="Passphrase for encrypted JSON export…"
                      className="flex-1 bg-transparent text-xs text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={backupBusy}
                      onClick={() => void handleExportEncrypted()}
                      className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-on-primary disabled:opacity-50"
                    >
                      {backupBusy ? 'Encrypting…' : 'Download'}
                    </button>
                  </div>
                )}

                {pendingEncryptedImport && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/5 p-2.5">
                    <input
                      type="password"
                      value={importPassphrase}
                      onChange={(e) => setImportPassphrase(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleDecryptAndImport();
                      }}
                      placeholder={`Enter passphrase to decrypt (${pendingEncryptedImport.itemCount} items)…`}
                      className="flex-1 bg-transparent text-xs text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={backupBusy}
                      onClick={() => void handleDecryptAndImport()}
                      className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-on-primary disabled:opacity-50"
                    >
                      {backupBusy ? 'Decrypting…' : 'Import'}
                    </button>
                  </div>
                )}

                {backupStatus && (
                  <p
                    className={`mt-2.5 text-xs font-medium ${
                      backupStatus.tone === 'ok' ? 'text-emerald-500' : 'text-error'
                    }`}
                  >
                    {backupStatus.message}
                  </p>
                )}
              </section>

              {/* Encrypted Vault Stats */}
              <section className="rounded-2xl border border-outline-variant/40 bg-surface p-4">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-on-surface-variant uppercase">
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

              {/* Atomic Git Sync (GitHub / GitLab) */}
              <CloudSyncSection onRunSync={onRunVaultSync} />

              {/* Support / GitHub Sponsors */}
              <section className="rounded-2xl border border-outline-variant/40 bg-surface p-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-on-surface-variant uppercase">
                      <Heart className="h-3.5 w-3.5 text-rose-500" />
                      Support Picortex
                    </h3>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      Local-first and open source with zero tracking or subscriptions.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void window.picortex?.openExternalSyncUrl(
                        'https://github.com/sponsors/jaganganesh',
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-on-primary transition hover:opacity-90"
                  >
                    <Heart className="h-3.5 w-3.5" />
                    Donate
                  </button>
                </div>
              </section>
            </>
          ) : (
            /* Shortcuts Tab */
            <section className="rounded-2xl border border-outline-variant/40 bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold tracking-wide text-on-surface-variant uppercase">
                    Keyboard Shortcuts
                  </h3>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    Click any keybinding to record a new shortcut. Press{' '}
                    <kbd className="rounded bg-surface-container-highest px-1 py-0.5 font-mono text-[10px]">
                      Esc
                    </kbd>{' '}
                    to cancel capture.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDraftShortcuts(getDefaultShortcuts());
                    setCapturingAction(null);
                    setShortcutWarning(null);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-outline-variant/60 bg-surface-container px-2.5 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container-highest"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore Defaults
                </button>
              </div>

              {shortcutWarning && (
                <p className="mt-3 rounded-xl bg-error-container/40 px-3 py-2 text-xs font-medium text-error">
                  {shortcutWarning}
                </p>
              )}

              <div className="mt-3 divide-y divide-outline-variant/30">
                {SHORTCUT_DEFINITIONS.map((def) => {
                  const isCapturing = capturingAction === def.id;
                  const currentBinding = draftShortcuts[def.id];
                  const isDefault = currentBinding === def.defaultBinding;

                  return (
                    <div
                      key={def.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                    >
                      <span className="text-xs font-medium text-on-surface">{def.label}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCapturingAction(isCapturing ? null : def.id);
                            setShortcutWarning(null);
                          }}
                          className={`min-w-28 rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition ${
                            isCapturing
                              ? 'border-primary bg-primary/15 text-primary ring-1 ring-primary'
                              : 'border-outline-variant/60 bg-surface-container-highest text-on-surface hover:border-primary/60'
                          }`}
                        >
                          {isCapturing ? 'Press keys…' : currentBinding}
                        </button>
                        <button
                          type="button"
                          disabled={isDefault}
                          onClick={() => {
                            setDraftShortcuts((prev) => ({
                              ...prev,
                              [def.id]: def.defaultBinding,
                            }));
                            setShortcutWarning(null);
                          }}
                          title={`Reset to ${def.defaultBinding}`}
                          className="rounded-lg border border-outline-variant/50 bg-surface-container px-2 py-1 text-[11px] font-medium text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface disabled:opacity-35"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Footer: Reset Defaults | Unsaved indicator | Cancel | Save */}
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-outline-variant/40 bg-surface-container-lowest/60 px-5 py-3">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/60 bg-surface-container px-3 py-1.5 text-xs font-semibold text-on-surface transition hover:bg-surface-container-highest"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>

          <div className="flex items-center gap-2.5">
            {hasUnsavedChanges && (
              <span className="text-[11px] font-medium text-primary">Unsaved changes</span>
            )}
            <button
              type="button"
              onClick={handleCancel}
              className="rounded-xl border border-outline-variant/60 bg-surface-container px-3.5 py-1.5 text-xs font-semibold text-on-surface transition hover:bg-surface-container-highest"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-on-primary transition hover:opacity-90"
            >
              <Save className="h-3.5 w-3.5" />
              Save
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
