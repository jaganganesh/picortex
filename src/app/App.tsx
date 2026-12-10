import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { VaultGate } from '../features/auth/VaultGate';
import { unsealVaultItem } from '../shared/lib/storage';
import type { DecryptedVaultState, EncryptedEnvelope, VaultMetadata } from '../shared/types/vault';

export function App(): React.ReactElement {
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [vaultDir, setVaultDir] = useState('');
  const [metadata, setMetadata] = useState<VaultMetadata | null>(null);
  const [masterKey, setMasterKey] = useState<CryptoKey | null>(null);
  const [vault, setVault] = useState<DecryptedVaultState | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (window.picortex) {
          const info = await window.picortex.getVaultInfo();
          if (active) {
            setVaultDir(info.vaultDir);
            setMetadata(info.metadata);
          }
        }
      } finally {
        if (active) setLoadingInfo(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleUnlocked = async (params: {
    metadata: VaultMetadata;
    masterKey: CryptoKey;
    envelopes: EncryptedEnvelope[];
  }) => {
    const items = await Promise.all(
      params.envelopes.map((env) => unsealVaultItem(env, params.masterKey)),
    );

    const nextState: DecryptedVaultState = {
      journals: items.filter((i) => i.kind === 'journal'),
      notes: items.filter((i) => i.kind === 'note'),
      tasks: items.filter((i) => i.kind === 'task'),
      events: items.filter((i) => i.kind === 'event'),
    };

    setMetadata(params.metadata);
    setMasterKey(params.masterKey);
    setVault(nextState);
  };

  const handleLock = () => {
    setMasterKey(null);
    setVault(null);
  };

  if (loadingInfo) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FDF7FF] text-sm text-[#49454F]">
        Initializing Picortex Vault...
      </div>
    );
  }

  if (!masterKey || !vault) {
    return <VaultGate vaultDir={vaultDir} metadata={metadata} onUnlocked={handleUnlocked} />;
  }

  const totalItems =
    vault.journals.length + vault.notes.length + vault.tasks.length + vault.events.length;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FDF7FF] p-6 text-[#1D1B20]">
      <div className="w-full max-w-md rounded-3xl border border-[#CAC4D0]/60 bg-[#F7F2FA] p-7 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EADDFF] text-[#21005D]">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold">Vault Unlocked</h2>
        <p className="mt-1 text-xs text-[#49454F]">
          Decrypted {totalItems} atomic <code>*.md.enc.json</code> files in memory.
        </p>
        <p className="mt-2 truncate font-mono text-[11px] text-[#49454F]">{vaultDir}</p>
        <button
          type="button"
          onClick={handleLock}
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#6750A4] px-5 py-2 text-xs font-medium text-white transition hover:bg-[#584293]"
        >
          <Lock className="h-3.5 w-3.5" />
          Lock Vault
        </button>
      </div>
    </div>
  );
}

export default App;
