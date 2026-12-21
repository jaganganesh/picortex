import fs from 'node:fs/promises';
import path from 'node:path';
import { app } from 'electron';
import type { EncryptedEnvelope, VaultMetadata } from '../../src/shared/types/vault';

const ALLOWED_FOLDERS = ['journal', 'notes', 'tasks', 'events'] as const;
const ATOMIC_PATH_REGEX = /^(journal|notes|tasks|events)\/[a-zA-Z0-9_-]+\.md\.enc\.json$/;

export function getVaultRootDir(): string {
  return path.join(app.getPath('userData'), 'picortex-vault');
}

export function resolveSafeAtomicPath(vaultRoot: string, relativePath: string): string {
  if (!ATOMIC_PATH_REGEX.test(relativePath)) {
    throw new Error(`Invalid atomic vault path: ${relativePath}`);
  }
  const resolved = path.resolve(vaultRoot, relativePath);
  const rootWithSep = vaultRoot.endsWith(path.sep) ? vaultRoot : `${vaultRoot}${path.sep}`;
  if (!resolved.startsWith(rootWithSep)) {
    throw new Error(`Path traversal blocked: ${relativePath}`);
  }
  return resolved;
}

export async function ensureVaultDirs(): Promise<string> {
  const root = getVaultRootDir();
  await fs.mkdir(root, { recursive: true });
  for (const folder of ALLOWED_FOLDERS) {
    await fs.mkdir(path.join(root, folder), { recursive: true });
  }
  return root;
}

export async function readVaultMetadata(): Promise<VaultMetadata | null> {
  const root = await ensureVaultDirs();
  const metaPath = path.join(root, 'vault.meta.json');
  try {
    const raw = await fs.readFile(metaPath, 'utf8');
    return JSON.parse(raw) as VaultMetadata;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw err;
  }
}

export async function writeVaultMetadata(metadata: VaultMetadata): Promise<void> {
  const root = await ensureVaultDirs();
  const metaPath = path.join(root, 'vault.meta.json');
  const tmpPath = `${metaPath}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(metadata, null, 2), 'utf8');
  await fs.rename(tmpPath, metaPath);
}

export async function writeAtomicEnvelope(envelope: EncryptedEnvelope): Promise<void> {
  const root = await ensureVaultDirs();
  const fullPath = resolveSafeAtomicPath(root, envelope.path);
  const tmpPath = `${fullPath}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(envelope, null, 2), 'utf8');
  await fs.rename(tmpPath, fullPath);
}

export async function deleteAtomicEnvelope(relativePath: string): Promise<void> {
  const root = await ensureVaultDirs();
  const fullPath = resolveSafeAtomicPath(root, relativePath);
  try {
    await fs.unlink(fullPath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw err;
    }
  }
}

export async function readAllAtomicEnvelopes(): Promise<EncryptedEnvelope[]> {
  const root = await ensureVaultDirs();
  const envelopes: EncryptedEnvelope[] = [];

  for (const folder of ALLOWED_FOLDERS) {
    const dir = path.join(root, folder);
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.md.enc.json')) continue;
      const raw = await fs.readFile(path.join(dir, entry.name), 'utf8');
      envelopes.push(JSON.parse(raw) as EncryptedEnvelope);
    }
  }

  return envelopes;
}
