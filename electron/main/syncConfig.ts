import fs from 'node:fs';
import path from 'node:path';
import type { SyncProviderId } from '../../src/shared/types/sync';

export const DEFAULT_VAULT_REPO_NAME = 'picortex-vault';

function loadRootEnvFallback(): void {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed
      .slice(eqIndex + 1)
      .trim()
      .replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadRootEnvFallback();

function getRawClientId(provider: SyncProviderId): string {
  if (provider === 'github') {
    return (process.env.GITHUB_CLIENT_ID ?? process.env.PICORTEX_GITHUB_CLIENT_ID ?? '').trim();
  }
  return (process.env.GITLAB_CLIENT_ID ?? process.env.PICORTEX_GITLAB_CLIENT_ID ?? '').trim();
}

export function isProviderConfigured(provider: SyncProviderId): boolean {
  const id = getRawClientId(provider);
  return id.length > 0 && id !== 'xxx' && !id.startsWith('PASTE_YOUR_');
}

export function getClientIdOrThrow(provider: SyncProviderId): string {
  if (!isProviderConfigured(provider)) {
    throw new Error(
      `${provider === 'github' ? 'GITHUB_CLIENT_ID' : 'GITLAB_CLIENT_ID'} is not set in .env.`,
    );
  }
  return getRawClientId(provider);
}
