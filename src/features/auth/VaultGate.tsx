import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderLock,
  KeyRound,
  Lock,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { ThemeMode } from '../../app/hooks/useTheme';
import {
  createDualSlotVault,
  recoverVaultAndResetPassphrase,
  unlockVaultWithPassphrase,
} from '../../shared/lib/crypto';
import { downloadRecoveryKitPdf } from '../../shared/lib/recoveryPdf';
import { createSeedVaultItems } from '../../shared/lib/seedVault';
import { sealVaultItem } from '../../shared/lib/storage';
import type { EncryptedEnvelope, VaultMetadata } from '../../shared/types/vault';

interface VaultGateProps {
  vaultDir: string;
  metadata: VaultMetadata | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onUnlocked: (params: {
    metadata: VaultMetadata;
    masterKey: CryptoKey;
    envelopes: EncryptedEnvelope[];
  }) => void;
}

export const VaultGate: React.FC<VaultGateProps> = ({
  vaultDir,
  metadata,
  theme,
  onToggleTheme,
  onUnlocked,
}) => {
  const [mode, setMode] = useState<'unlock' | 'create' | 'recover'>(metadata ? 'unlock' : 'create');
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Post-creation Recovery Kit confirmation step
  const [pendingSetup, setPendingSetup] = useState<{
    metadata: VaultMetadata;
    masterKey: CryptoKey;
    recoveryKey: string;
    envelopes: EncryptedEnvelope[];
  } | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [downloadedPdf, setDownloadedPdf] = useState(false);

  const handleCreateVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (passphrase.trim().length < 8) {
      setError('Choose a passphrase with at least 8 characters.');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setError('Passphrases do not match.');
      return;
    }

    setBusy(true);
    try {
      const created = await createDualSlotVault(passphrase);
      const seedItems = createSeedVaultItems();
      const envelopes = await Promise.all(
        seedItems.map((item) => sealVaultItem(item, created.masterKey)),
      );

      if (window.picortex) {
        await window.picortex.saveVaultMetadata(created.metadata);
        await Promise.all(envelopes.map((env) => window.picortex!.saveEnvelope(env)));
      }

      setPendingSetup({
        metadata: created.metadata,
        masterKey: created.masterKey,
        recoveryKey: created.recoveryKey,
        envelopes,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize encrypted vault.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!metadata) return;
    setError(null);
    setBusy(true);

    try {
      const masterKey = await unlockVaultWithPassphrase(metadata, passphrase);
      const envelopes = window.picortex ? await window.picortex.loadEnvelopes() : [];
      onUnlocked({ metadata, masterKey, envelopes });
    } catch {
      setError('Incorrect passphrase. Please try again or use your Recovery Key.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!metadata) return;
    setError(null);

    if (passphrase.trim().length < 8) {
      setError('New passphrase must be at least 8 characters.');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setError('New passphrases do not match.');
      return;
    }

    setBusy(true);
    try {
      const { updatedMetadata, masterKey } = await recoverVaultAndResetPassphrase(
        metadata,
        recoveryInput,
        passphrase,
      );

      if (window.picortex) {
        await window.picortex.saveVaultMetadata(updatedMetadata);
      }

      const envelopes = window.picortex ? await window.picortex.loadEnvelopes() : [];
      onUnlocked({ metadata: updatedMetadata, masterKey, envelopes });
    } catch {
      setError('Invalid Recovery Key. Check the 24-character code on your Recovery Kit PDF.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyRecovery = async () => {
    if (!pendingSetup) return;
    await navigator.clipboard.writeText(pendingSetup.recoveryKey);
    setCopiedRecovery(true);
    setTimeout(() => setCopiedRecovery(false), 2000);
  };

  const handleDownloadPdf = () => {
    if (!pendingSetup) return;
    downloadRecoveryKitPdf({
      vaultId: pendingSetup.metadata.vaultId,
      createdAt: pendingSetup.metadata.createdAt,
      recoveryKey: pendingSetup.recoveryKey,
    });
    setDownloadedPdf(true);
  };

  const renderThemeToggle = () => (
    <button
      type="button"
      onClick={onToggleTheme}
      title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full border border-outline-variant/50 bg-surface-container-low text-on-surface-variant transition hover:bg-surface-container-highest hover:text-on-surface"
    >
      {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );

  if (pendingSetup) {
    return (
      <div className="relative flex min-h-full w-full items-center justify-center bg-surface p-4 text-on-surface transition-colors">
        {renderThemeToggle()}
        <div className="w-full max-w-lg rounded-3xl border border-outline-variant/60 bg-surface-container-low p-7 shadow-sm">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-container text-on-primary-container">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-on-surface">
                Save Your Recovery Kit
              </h1>
              <p className="text-xs text-on-surface-variant">
                Zero-knowledge encryption means only you can unlock your vault.
              </p>
            </div>
          </div>

          <div className="my-5 rounded-2xl border border-primary/30 bg-primary-container/45 p-4">
            <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-on-primary-container">
              <span>MASTER RECOVERY KEY</span>
              <button
                type="button"
                onClick={handleCopyRecovery}
                className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-primary transition hover:bg-surface-container-high"
              >
                {copiedRecovery ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedRecovery ? 'Copied' : 'Copy'}
              </button>
            </div>
            <code className="block break-all font-mono text-sm font-semibold tracking-wider text-on-primary-container">
              {pendingSetup.recoveryKey}
            </code>
          </div>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="mb-3 flex w-full items-center justify-center gap-2 rounded-full border border-primary bg-surface px-5 py-2.5 text-sm font-medium text-primary transition hover:bg-primary-container/40"
          >
            <Download className="h-4 w-4" />
            {downloadedPdf
              ? 'Recovery Kit PDF Downloaded'
              : 'Download Emergency Recovery Kit (.pdf)'}
          </button>

          <button
            type="button"
            onClick={() =>
              onUnlocked({
                metadata: pendingSetup.metadata,
                masterKey: pendingSetup.masterKey,
                envelopes: pendingSetup.envelopes,
              })
            }
            className="flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-on-primary shadow-sm transition hover:opacity-95"
          >
            <Sparkles className="h-4 w-4" />
            Enter Picortex Workspace
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-full w-full items-center justify-center bg-surface p-4 text-on-surface transition-colors">
      {renderThemeToggle()}
      <div className="w-full max-w-md rounded-3xl border border-outline-variant/60 bg-surface-container-low p-7 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-container text-on-primary-container">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-on-surface">Picortex</h1>
          <p className="mt-1 text-xs text-on-surface-variant">
            {mode === 'create' && 'Create a zero-knowledge AES-256-GCM encrypted vault'}
            {mode === 'unlock' && 'Enter your passphrase to decrypt your local vault'}
            {mode === 'recover' && 'Unwrap your Master Vault Key with your Recovery Key'}
          </p>
        </div>

        <form
          onSubmit={
            mode === 'create'
              ? handleCreateVault
              : mode === 'unlock'
                ? handleUnlockVault
                : handleRecoverVault
          }
          className="space-y-4"
        >
          {mode === 'recover' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-on-surface-variant">
                Recovery Key
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-2.5 left-3.5 h-4 w-4 text-on-surface-variant" />
                <input
                  type="text"
                  required
                  value={recoveryInput}
                  onChange={(e) => setRecoveryInput(e.target.value)}
                  placeholder="PCTX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
                  className="w-full rounded-xl border border-outline bg-surface-container-highest/60 py-2 pr-3 pl-10 font-mono text-xs text-on-surface uppercase outline-none transition placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-on-surface-variant">
              {mode === 'recover' ? 'New Vault Passphrase' : 'Vault Passphrase'}
            </label>
            <div className="relative">
              <input
                type={showPassphrase ? 'text' : 'password'}
                required
                autoFocus
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-xl border border-outline bg-surface-container-highest/60 py-2 pr-10 pl-3.5 text-sm text-on-surface outline-none transition placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <button
                type="button"
                onClick={() => setShowPassphrase((v) => !v)}
                className="absolute top-2.5 right-3 text-on-surface-variant hover:text-on-surface"
                aria-label={showPassphrase ? 'Hide passphrase' : 'Show passphrase'}
              >
                {showPassphrase ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {(mode === 'create' || mode === 'recover') && (
            <div>
              <label className="mb-1 block text-xs font-medium text-on-surface-variant">
                Confirm Passphrase
              </label>
              <input
                type={showPassphrase ? 'text' : 'password'}
                required
                value={confirmPassphrase}
                onChange={(e) => setConfirmPassphrase(e.target.value)}
                placeholder="Re-enter passphrase"
                className="w-full rounded-xl border border-outline bg-surface-container-highest/60 px-3.5 py-2 text-sm text-on-surface outline-none transition placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-error-container px-3.5 py-2.5 text-xs text-on-error-container">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-on-primary shadow-sm transition hover:opacity-95 disabled:opacity-60"
          >
            {busy
              ? 'Deriving AES-256-GCM Key...'
              : mode === 'create'
                ? 'Create Encrypted Vault'
                : mode === 'unlock'
                  ? 'Unlock Vault'
                  : 'Recover & Reset Passphrase'}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between border-t border-outline-variant/50 pt-4 text-xs text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5 truncate" title={vaultDir}>
            <FolderLock className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="truncate">{vaultDir || 'Local Atomic Vault'}</span>
          </span>

          {mode === 'unlock' && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setPassphrase('');
                setMode('recover');
              }}
              className="shrink-0 font-medium text-primary hover:underline"
            >
              Forgot passphrase?
            </button>
          )}

          {mode === 'recover' && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setPassphrase('');
                setConfirmPassphrase('');
                setMode('unlock');
              }}
              className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to unlock
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
