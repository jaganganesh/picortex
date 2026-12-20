import fs from 'node:fs/promises';
import path from 'node:path';
import { app, safeStorage } from 'electron';
import type { SyncAccountInfo, SyncProviderId, SyncRepoInfo } from '../../src/shared/types/sync';

export interface StoredSyncCredentials {
  provider: SyncProviderId;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number; // epoch ms (used by GitLab)
  account: SyncAccountInfo;
  repo: SyncRepoInfo | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  /** Tracks last-known local file hashes so sync knows what changed or was deleted */
  syncedFileHashes: Record<string, string>;
}

interface PersistedBlob {
  version: 1;
  encrypted: boolean;
  payload: string;
}

function getStorePath(): string {
  return path.join(app.getPath('userData'), 'picortex-sync-credentials.json');
}

export async function loadSyncCredentials(): Promise<StoredSyncCredentials | null> {
  try {
    const raw = await fs.readFile(getStorePath(), 'utf8');
    const blob = JSON.parse(raw) as PersistedBlob;
    if (blob.version !== 1 || typeof blob.payload !== 'string') return null;

    const jsonStr = blob.encrypted
      ? safeStorage.decryptString(Buffer.from(blob.payload, 'base64'))
      : Buffer.from(blob.payload, 'base64').toString('utf8');

    const parsed = JSON.parse(jsonStr) as StoredSyncCredentials;
    if (!parsed.provider || !parsed.accessToken) return null;
    return {
      ...parsed,
      syncedFileHashes: parsed.syncedFileHashes ?? {},
    };
  } catch {
    return null;
  }
}

export async function saveSyncCredentials(creds: StoredSyncCredentials): Promise<void> {
  const jsonStr = JSON.stringify(creds);
  const canEncrypt = safeStorage.isEncryptionAvailable();

  const payload = canEncrypt
    ? safeStorage.encryptString(jsonStr).toString('base64')
    : Buffer.from(jsonStr, 'utf8').toString('base64');

  const blob: PersistedBlob = {
    version: 1,
    encrypted: canEncrypt,
    payload,
  };

  await fs.mkdir(path.dirname(getStorePath()), { recursive: true });
  await fs.writeFile(getStorePath(), JSON.stringify(blob, null, 2), 'utf8');
}

export async function clearSyncCredentials(): Promise<void> {
  try {
    await fs.unlink(getStorePath());
  } catch {
    // Ignore if already removed
  }
}
