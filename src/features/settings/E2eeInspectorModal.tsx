import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileCode2, Lock, ShieldCheck, X } from 'lucide-react';
import { getAtomicItemPath, serializeVaultItemToMarkdown } from '../../shared/lib/markdownCodec';
import type { DecryptedVaultState, EncryptedEnvelope, VaultItem } from '../../shared/types/vault';

interface E2eeInspectorModalProps {
  open: boolean;
  onClose: () => void;
  vault: DecryptedVaultState;
  envelopesByPath: Record<string, EncryptedEnvelope>;
}

export function E2eeInspectorModal({
  open,
  onClose,
  vault,
  envelopesByPath,
}: E2eeInspectorModalProps): React.ReactElement | null {
  const allItems = useMemo<VaultItem[]>(
    () => [...vault.journals, ...vault.notes, ...vault.tasks, ...vault.events],
    [vault],
  );

  const [selectedPath, setSelectedPath] = useState<string>('');
  const [copiedCipher, setCopiedCipher] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (allItems.length === 0) {
      setSelectedPath('');
      return;
    }
    const stillExists = allItems.some((item) => getAtomicItemPath(item) === selectedPath);
    if (!stillExists) {
      setSelectedPath(getAtomicItemPath(allItems[0]));
    }
  }, [open, allItems, selectedPath]);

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

  const activeItem =
    allItems.find((item) => getAtomicItemPath(item) === selectedPath) ?? allItems[0] ?? null;
  const activePath = activeItem ? getAtomicItemPath(activeItem) : '';
  const activeEnvelope = activePath ? envelopesByPath[activePath] : undefined;
  const plaintextMarkdown = activeItem ? serializeVaultItemToMarkdown(activeItem) : '';

  const handleCopyEnvelope = async () => {
    if (!activeEnvelope) return;
    await navigator.clipboard.writeText(JSON.stringify(activeEnvelope, null, 2));
    setCopiedCipher(true);
    window.setTimeout(() => setCopiedCipher(false), 1800);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="E2EE Ciphertext Inspector"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-outline-variant/60 bg-surface-container-low shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-outline-variant/40 bg-surface px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-primary-container text-on-primary-container">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-on-surface">
                Zero-Knowledge E2EE Envelope Inspector
              </h2>
              <p className="text-[11px] text-on-surface-variant">
                AES-256-GCM • 96-bit Random IV • Path-Bound AAD ({activePath || 'no item'})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Inspector"
            className="flex h-8 w-8 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-surface-container-highest hover:text-on-surface"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Item Selector Bar */}
        <div className="flex items-center gap-2 overflow-x-auto border-b border-outline-variant/40 bg-surface-container-low px-5 py-2.5">
          <span className="shrink-0 text-[11px] font-medium text-on-surface-variant">
            Atomic File:
          </span>
          {allItems.map((item) => {
            const path = getAtomicItemPath(item);
            const active = path === activePath;
            return (
              <button
                key={path}
                type="button"
                onClick={() => setSelectedPath(path)}
                className={`shrink-0 rounded-full px-3 py-1 font-mono text-[11px] transition ${
                  active
                    ? 'bg-primary text-on-primary font-semibold'
                    : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface'
                }`}
              >
                {path}
              </button>
            );
          })}
        </div>

        {/* Side-by-Side Comparison */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
          {/* Left: Raw Encrypted Disk Payload */}
          <div className="flex min-h-[260px] flex-col overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface">
            <div className="flex items-center justify-between border-b border-outline-variant/40 bg-surface-container px-3.5 py-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                <Lock className="h-3.5 w-3.5 text-primary" />
                On Disk ({activePath || '*.md.enc.json'})
              </span>
              <button
                type="button"
                onClick={handleCopyEnvelope}
                disabled={!activeEnvelope}
                className="inline-flex items-center gap-1 rounded-full bg-secondary-container px-2.5 py-0.5 text-[10px] font-semibold text-on-secondary-container transition hover:opacity-90 disabled:opacity-40"
              >
                {copiedCipher ? (
                  <>
                    <Check className="h-3 w-3" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Copy JSON
                  </>
                )}
              </button>
            </div>
            <pre className="flex-1 overflow-auto p-3.5 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap text-on-surface-variant">
              {activeEnvelope
                ? JSON.stringify(activeEnvelope, null, 2)
                : 'No sealed envelope found in memory yet.'}
            </pre>
          </div>

          {/* Right: Decrypted Canonical Markdown in RAM */}
          <div className="flex min-h-[260px] flex-col overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface">
            <div className="flex items-center justify-between border-b border-outline-variant/40 bg-surface-container px-3.5 py-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                <FileCode2 className="h-3.5 w-3.5 text-primary" />
                Decrypted in RAM (Canonical Markdown)
              </span>
              <span className="rounded-full bg-primary-container/70 px-2 py-0.5 text-[10px] font-medium text-on-primary-container">
                Never Written Unencrypted
              </span>
            </div>
            <pre className="flex-1 overflow-auto p-3.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-on-surface">
              {plaintextMarkdown || 'Select an item above to inspect its canonical Markdown.'}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
