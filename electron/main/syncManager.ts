import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  DeviceAuthPollResult,
  DeviceAuthSession,
  SyncConfigState,
  SyncProviderId,
  SyncRunResult,
} from '../../src/shared/types/sync';
import {
  deleteGitHubFile,
  ensureGitHubVaultRepo,
  listGitHubVaultFiles,
  pollGitHubDeviceAuth,
  readGitHubFile,
  startGitHubDeviceAuth,
  upsertGitHubFile,
} from './githubProvider';
import {
  commitGitLabChanges,
  ensureGitLabVaultRepo,
  listGitLabVaultFiles,
  pollGitLabDeviceAuth,
  readGitLabFile,
  refreshGitLabToken,
  startGitLabDeviceAuth,
  type GitLabCommitAction,
} from './gitlabProvider';
import { isProviderConfigured } from './syncConfig';
import {
  clearSyncCredentials,
  loadSyncCredentials,
  saveSyncCredentials,
  type StoredSyncCredentials,
} from './tokenStore';
import { getVaultRootDir } from './vaultStore';

type VaultFileMap = Map<string, string>;

const ALLOWED_FOLDERS = ['journal', 'notes', 'tasks', 'events'] as const;
const ATOMIC_FILE_REGEX = /^(journal|notes|tasks|events)\/[a-zA-Z0-9_-]+\.md\.enc\.json$/;

function isTrackedVaultPath(relPath: string): boolean {
  return relPath === 'vault.meta.json' || ATOMIC_FILE_REGEX.test(relPath);
}

function sha256(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

async function readLocalVaultFiles(): Promise<VaultFileMap> {
  const vaultRoot = getVaultRootDir();
  const files: VaultFileMap = new Map();

  try {
    const meta = await fs.readFile(path.join(vaultRoot, 'vault.meta.json'), 'utf8');
    files.set('vault.meta.json', meta);
  } catch {
    // Vault metadata not created yet
  }

  for (const folder of ALLOWED_FOLDERS) {
    const dir = path.join(vaultRoot, folder);
    try {
      const entries = await fs.readdir(dir);
      for (const name of entries) {
        const relPath = `${folder}/${name}`;
        if (!isTrackedVaultPath(relPath)) continue;
        const content = await fs.readFile(path.join(dir, name), 'utf8');
        files.set(relPath, content);
      }
    } catch {
      // Folder does not exist yet
    }
  }

  return files;
}

async function writeLocalVaultFile(relPath: string, content: string): Promise<void> {
  if (!isTrackedVaultPath(relPath)) {
    throw new Error(`Refusing to write non-vault path: ${relPath}`);
  }
  const fullPath = path.join(getVaultRootDir(), relPath);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, content, 'utf8');
}

async function deleteLocalVaultFile(relPath: string): Promise<void> {
  if (!isTrackedVaultPath(relPath)) return;
  try {
    await fs.unlink(path.join(getVaultRootDir(), relPath));
  } catch {
    // Ignore if already removed
  }
}

async function ensureFreshToken(creds: StoredSyncCredentials): Promise<StoredSyncCredentials> {
  if (
    creds.provider === 'gitlab' &&
    creds.refreshToken &&
    creds.expiresAt &&
    Date.now() > creds.expiresAt - 120_000
  ) {
    const refreshed = await refreshGitLabToken(creds.refreshToken);
    const updated: StoredSyncCredentials = {
      ...creds,
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken,
      expiresAt: refreshed.expiresAt,
    };
    await saveSyncCredentials(updated);
    return updated;
  }
  return creds;
}

export async function getSyncStatus(): Promise<SyncConfigState> {
  const creds = await loadSyncCredentials();
  return {
    connected: Boolean(creds),
    provider: creds?.provider ?? null,
    account: creds?.account ?? null,
    repo: creds?.repo ?? null,
    lastSyncedAt: creds?.lastSyncedAt ?? null,
    lastError: creds?.lastError ?? null,
    configuredProviders: {
      github: isProviderConfigured('github'),
      gitlab: isProviderConfigured('gitlab'),
    },
  };
}

export async function startDeviceAuth(provider: SyncProviderId): Promise<DeviceAuthSession> {
  return provider === 'github' ? startGitHubDeviceAuth() : startGitLabDeviceAuth();
}

export async function pollDeviceAuth(
  provider: SyncProviderId,
  deviceCode: string,
): Promise<DeviceAuthPollResult> {
  if (provider === 'github') {
    const { result, auth } = await pollGitHubDeviceAuth(deviceCode);
    if (result.status === 'authorized' && auth) {
      const repo = await ensureGitHubVaultRepo(auth.accessToken, auth.account.username);
      await saveSyncCredentials({
        provider: 'github',
        accessToken: auth.accessToken,
        account: auth.account,
        repo,
        lastSyncedAt: null,
        lastError: null,
        syncedFileHashes: {},
      });
    }
    return result;
  }

  const { result, auth } = await pollGitLabDeviceAuth(deviceCode);
  if (result.status === 'authorized' && auth) {
    const repo = await ensureGitLabVaultRepo(auth.accessToken, auth.account.username);
    await saveSyncCredentials({
      provider: 'gitlab',
      accessToken: auth.accessToken,
      refreshToken: auth.refreshToken,
      expiresAt: auth.expiresAt,
      account: auth.account,
      repo,
      lastSyncedAt: null,
      lastError: null,
      syncedFileHashes: {},
    });
  }
  return result;
}

export async function disconnectSync(): Promise<void> {
  await clearSyncCredentials();
}

export async function runVaultSync(): Promise<SyncRunResult> {
  let creds = await loadSyncCredentials();
  if (!creds) {
    throw new Error('No sync provider connected. Sign in with GitHub or GitLab first.');
  }

  try {
    creds = await ensureFreshToken(creds);
    const repo =
      creds.repo ??
      (creds.provider === 'github'
        ? await ensureGitHubVaultRepo(creds.accessToken, creds.account.username)
        : await ensureGitLabVaultRepo(creds.accessToken, creds.account.username));

    const localFiles = await readLocalVaultFiles();
    const remoteEntries =
      creds.provider === 'github'
        ? await listGitHubVaultFiles(creds.accessToken, repo)
        : await listGitLabVaultFiles(creds.accessToken, repo);

    const remoteMap = new Map(
      remoteEntries.filter((e) => isTrackedVaultPath(e.path)).map((e) => [e.path, e]),
    );

    const prevHashes = creds.syncedFileHashes ?? {};
    const nextHashes: Record<string, string> = {};

    const toPush: Array<{ path: string; content: string; existsRemotely: boolean; sha?: string }> =
      [];
    const toDeleteRemote: Array<{ path: string; sha?: string }> = [];
    let pulledCount = 0;
    let deletedLocalCount = 0;

    const allPaths = new Set<string>([
      ...localFiles.keys(),
      ...remoteMap.keys(),
      ...Object.keys(prevHashes),
    ]);

    for (const relPath of allPaths) {
      if (!isTrackedVaultPath(relPath)) continue;

      const localContent = localFiles.get(relPath);
      const localHash = localContent !== undefined ? sha256(localContent) : undefined;
      const remoteEntry = remoteMap.get(relPath);
      const lastHash = prevHashes[relPath];

      if (localContent !== undefined && localHash !== undefined) {
        if (!remoteEntry) {
          if (lastHash && localHash === lastHash) {
            // Deleted on remote since last sync & untouched locally
            await deleteLocalVaultFile(relPath);
            deletedLocalCount++;
          } else {
            // New or locally edited file -> push
            toPush.push({ path: relPath, content: localContent, existsRemotely: false });
            nextHashes[relPath] = localHash;
          }
        } else if (localHash !== lastHash) {
          // Local file changed since last sync -> push update
          toPush.push({
            path: relPath,
            content: localContent,
            existsRemotely: true,
            sha: remoteEntry.sha,
          });
          nextHashes[relPath] = localHash;
        } else {
          // Unchanged locally; check if remote updated
          const remoteContent =
            creds.provider === 'github'
              ? (await readGitHubFile(creds.accessToken, repo, relPath)).content
              : await readGitLabFile(creds.accessToken, repo, relPath);
          const remoteHash = sha256(remoteContent);
          if (remoteHash !== localHash) {
            await writeLocalVaultFile(relPath, remoteContent);
            pulledCount++;
            nextHashes[relPath] = remoteHash;
          } else {
            nextHashes[relPath] = localHash;
          }
        }
      } else if (remoteEntry) {
        if (lastHash) {
          // Previously synced, now deleted locally -> delete remotely
          toDeleteRemote.push({ path: relPath, sha: remoteEntry.sha });
        } else {
          // Exists only on remote -> pull down to this device
          const remoteContent =
            creds.provider === 'github'
              ? (await readGitHubFile(creds.accessToken, repo, relPath)).content
              : await readGitLabFile(creds.accessToken, repo, relPath);
          await writeLocalVaultFile(relPath, remoteContent);
          pulledCount++;
          nextHashes[relPath] = sha256(remoteContent);
        }
      }
    }

    const commitMsg = `sync(vault): ${toPush.length} updated, ${toDeleteRemote.length} deleted`;

    if (creds.provider === 'github') {
      for (const item of toPush) {
        await upsertGitHubFile(
          creds.accessToken,
          repo,
          item.path,
          item.content,
          commitMsg,
          item.sha,
        );
      }
      for (const item of toDeleteRemote) {
        if (item.sha) {
          await deleteGitHubFile(creds.accessToken, repo, item.path, item.sha, commitMsg);
        }
      }
    } else {
      const actions: GitLabCommitAction[] = [
        ...toPush.map((item) => ({
          action: (item.existsRemotely ? 'update' : 'create') as 'create' | 'update',
          file_path: item.path,
          content: item.content,
        })),
        ...toDeleteRemote.map((item) => ({
          action: 'delete' as const,
          file_path: item.path,
        })),
      ];
      await commitGitLabChanges(creds.accessToken, repo, commitMsg, actions);
    }

    const syncedAt = new Date().toISOString();
    await saveSyncCredentials({
      ...creds,
      repo,
      lastSyncedAt: syncedAt,
      lastError: null,
      syncedFileHashes: nextHashes,
    });

    return {
      ok: true,
      pushedCount: toPush.length,
      pulledCount,
      deletedRemoteCount: toDeleteRemote.length,
      deletedLocalCount,
      syncedAt,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Vault sync failed.';
    await saveSyncCredentials({ ...creds, lastError: message });
    return {
      ok: false,
      pushedCount: 0,
      pulledCount: 0,
      deletedRemoteCount: 0,
      deletedLocalCount: 0,
      syncedAt: new Date().toISOString(),
      error: message,
    };
  }
}
