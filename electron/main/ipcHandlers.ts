import { ipcMain, shell } from 'electron';
import type { SyncProviderId } from '../../src/shared/types/sync';
import type { EncryptedEnvelope, VaultMetadata } from '../../src/shared/types/vault';
import {
  disconnectSync,
  getSyncStatus,
  pollDeviceAuth,
  runVaultSync,
  startDeviceAuth,
} from './syncManager';
import {
  deleteAtomicEnvelope,
  getVaultRootDir,
  readAllAtomicEnvelopes,
  readVaultMetadata,
  writeAtomicEnvelope,
  writeVaultMetadata,
} from './vaultStore';

function assertObject(val: unknown, label: string): asserts val is Record<string, unknown> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) {
    throw new Error(`Invalid IPC payload for ${label}`);
  }
}

function assertValidMetadata(val: unknown): asserts val is VaultMetadata {
  assertObject(val, 'VaultMetadata');
  if (
    val.version !== 1 ||
    typeof val.vaultId !== 'string' ||
    !val.vaultId ||
    typeof val.passphraseSlot !== 'object' ||
    typeof val.recoverySlot !== 'object'
  ) {
    throw new Error('Malformed VaultMetadata payload');
  }
}

function assertValidEnvelope(val: unknown): asserts val is EncryptedEnvelope {
  assertObject(val, 'EncryptedEnvelope');
  if (
    val.version !== 1 ||
    val.algorithm !== 'AES-256-GCM' ||
    typeof val.id !== 'string' ||
    typeof val.path !== 'string' ||
    typeof val.iv !== 'string' ||
    typeof val.ciphertext !== 'string'
  ) {
    throw new Error('Malformed EncryptedEnvelope payload');
  }
}

function assertSyncProvider(val: unknown): asserts val is SyncProviderId {
  if (val !== 'github' && val !== 'gitlab') {
    throw new Error('Invalid sync provider. Expected "github" or "gitlab".');
  }
}

export function registerVaultIpcHandlers(): void {
  ipcMain.handle('vault:get-info', async () => {
    const metadata = await readVaultMetadata();
    return {
      vaultDir: getVaultRootDir(),
      metadata,
    };
  });

  ipcMain.handle('vault:save-metadata', async (_event, metadata: unknown) => {
    assertValidMetadata(metadata);
    await writeVaultMetadata(metadata);
    return { ok: true };
  });

  ipcMain.handle('vault:load-envelopes', async () => {
    return readAllAtomicEnvelopes();
  });

  ipcMain.handle('vault:save-envelope', async (_event, envelope: unknown) => {
    assertValidEnvelope(envelope);
    await writeAtomicEnvelope(envelope);
    return { ok: true };
  });

  ipcMain.handle('vault:delete-envelope', async (_event, relativePath: unknown) => {
    if (typeof relativePath !== 'string') {
      throw new Error('Invalid relativePath payload');
    }
    await deleteAtomicEnvelope(relativePath);
    return { ok: true };
  });
}

export function registerSyncIpcHandlers(): void {
  ipcMain.handle('sync:get-status', async () => {
    return getSyncStatus();
  });

  ipcMain.handle('sync:start-auth', async (_event, provider: unknown) => {
    assertSyncProvider(provider);
    return startDeviceAuth(provider);
  });

  ipcMain.handle('sync:poll-auth', async (_event, provider: unknown, deviceCode: unknown) => {
    assertSyncProvider(provider);
    if (typeof deviceCode !== 'string' || !deviceCode.trim()) {
      throw new Error('Invalid deviceCode payload.');
    }
    return pollDeviceAuth(provider, deviceCode);
  });

  ipcMain.handle('sync:disconnect', async () => {
    await disconnectSync();
    return { ok: true };
  });

  ipcMain.handle('sync:run', async () => {
    return runVaultSync();
  });

  ipcMain.handle('sync:open-external', async (_event, url: unknown) => {
    if (
      typeof url !== 'string' ||
      (!url.startsWith('https://github.com/') && !url.startsWith('https://gitlab.com/'))
    ) {
      throw new Error('Blocked external URL outside GitHub/GitLab.');
    }
    await shell.openExternal(url);
    return { ok: true };
  });
}
