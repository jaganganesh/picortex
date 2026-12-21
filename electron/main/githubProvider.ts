import type {
  DeviceAuthPollResult,
  DeviceAuthSession,
  SyncAccountInfo,
  SyncRepoInfo,
} from '../../src/shared/types/sync';
import { DEFAULT_VAULT_REPO_NAME, getClientIdOrThrow } from './syncConfig';

const GH_API = 'https://api.github.com';

export interface RemoteFileEntry {
  path: string;
  sha?: string;
}

export interface GitHubAuthSuccess {
  accessToken: string;
  account: SyncAccountInfo;
}

function ghHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Picortex-Desktop',
  };
}

function encodeRepoPath(filePath: string): string {
  return filePath.split('/').map(encodeURIComponent).join('/');
}

export async function startGitHubDeviceAuth(): Promise<DeviceAuthSession> {
  const clientId = getClientIdOrThrow('github');
  const res = await fetch('https://github.com/login/device/code', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: clientId,
      scope: 'repo',
    }),
  });

  if (!res.ok) {
    throw new Error(`GitHub device auth failed (${res.status}).`);
  }

  const data = (await res.json()) as {
    device_code: string;
    user_code: string;
    verification_uri: string;
    expires_in: number;
    interval: number;
    error?: string;
    error_description?: string;
  };

  if (data.error || !data.device_code) {
    throw new Error(data.error_description || data.error || 'Failed to start GitHub Device Flow.');
  }

  return {
    provider: 'github',
    deviceCode: data.device_code,
    userCode: data.user_code,
    verificationUri: data.verification_uri,
    expiresIn: data.expires_in ?? 900,
    interval: data.interval ?? 5,
  };
}

export async function pollGitHubDeviceAuth(
  deviceCode: string,
): Promise<{ result: DeviceAuthPollResult; auth?: GitHubAuthSuccess }> {
  const clientId = getClientIdOrThrow('github');
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: clientId,
      device_code: deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    }),
  });

  const data = (await res.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
    interval?: number;
  };

  if (data.error === 'authorization_pending') {
    return { result: { status: 'pending' } };
  }
  if (data.error === 'slow_down') {
    return { result: { status: 'slow_down', interval: data.interval ?? 10 } };
  }
  if (data.error === 'expired_token') {
    return { result: { status: 'expired', error: 'Verification code expired. Please try again.' } };
  }
  if (data.error === 'access_denied') {
    return { result: { status: 'denied', error: 'Authorization was cancelled.' } };
  }
  if (data.error || !data.access_token) {
    return {
      result: {
        status: 'error',
        error: data.error_description || data.error || 'GitHub authorization failed.',
      },
    };
  }

  const userRes = await fetch(`${GH_API}/user`, { headers: ghHeaders(data.access_token) });
  if (!userRes.ok) {
    throw new Error(`Failed to fetch GitHub profile (${userRes.status}).`);
  }
  const user = (await userRes.json()) as { login: string; avatar_url?: string };
  const account: SyncAccountInfo = {
    provider: 'github',
    username: user.login,
    avatarUrl: user.avatar_url,
  };

  return {
    result: { status: 'authorized', account },
    auth: { accessToken: data.access_token, account },
  };
}

export async function ensureGitHubVaultRepo(
  token: string,
  username: string,
  repoName = DEFAULT_VAULT_REPO_NAME,
): Promise<SyncRepoInfo> {
  const existingRes = await fetch(
    `${GH_API}/repos/${encodeURIComponent(username)}/${encodeURIComponent(repoName)}`,
    { headers: ghHeaders(token) },
  );

  if (existingRes.ok) {
    const repo = (await existingRes.json()) as {
      id: number;
      name: string;
      full_name: string;
      html_url: string;
      default_branch: string;
      private: boolean;
    };
    return {
      id: String(repo.id),
      name: repo.name,
      fullName: repo.full_name,
      htmlUrl: repo.html_url,
      defaultBranch: repo.default_branch || 'main',
      isPrivate: repo.private,
    };
  }

  if (existingRes.status !== 404) {
    throw new Error(`Failed to check GitHub repository (${existingRes.status}).`);
  }

  const createRes = await fetch(`${GH_API}/user/repos`, {
    method: 'POST',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: repoName,
      private: true,
      auto_init: true,
      description: 'Picortex zero-knowledge AES-256-GCM encrypted vault',
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Failed to create private GitHub repo (${createRes.status}): ${errText}`);
  }

  const created = (await createRes.json()) as {
    id: number;
    name: string;
    full_name: string;
    html_url: string;
    default_branch: string;
    private: boolean;
  };

  return {
    id: String(created.id),
    name: created.name,
    fullName: created.full_name,
    htmlUrl: created.html_url,
    defaultBranch: created.default_branch || 'main',
    isPrivate: created.private,
  };
}

export async function listGitHubVaultFiles(
  token: string,
  repo: SyncRepoInfo,
): Promise<RemoteFileEntry[]> {
  const res = await fetch(
    `${GH_API}/repos/${repo.fullName}/git/trees/${encodeURIComponent(repo.defaultBranch)}?recursive=1`,
    { headers: ghHeaders(token) },
  );

  if (res.status === 404 || res.status === 409) {
    return [];
  }
  if (!res.ok) {
    throw new Error(`Failed to list GitHub vault tree (${res.status}).`);
  }

  const data = (await res.json()) as {
    tree?: Array<{ path: string; type: string; sha: string }>;
  };

  return (data.tree ?? [])
    .filter((entry) => entry.type === 'blob')
    .map((entry) => ({ path: entry.path, sha: entry.sha }));
}

export async function readGitHubFile(
  token: string,
  repo: SyncRepoInfo,
  filePath: string,
): Promise<{ content: string; sha: string }> {
  const res = await fetch(
    `${GH_API}/repos/${repo.fullName}/contents/${encodeRepoPath(filePath)}?ref=${encodeURIComponent(repo.defaultBranch)}`,
    { headers: ghHeaders(token) },
  );

  if (!res.ok) {
    throw new Error(`Failed to read ${filePath} from GitHub (${res.status}).`);
  }

  const data = (await res.json()) as { content: string; sha: string };
  const content = Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8');
  return { content, sha: data.sha };
}

export async function upsertGitHubFile(
  token: string,
  repo: SyncRepoInfo,
  filePath: string,
  content: string,
  message: string,
  existingSha?: string,
): Promise<void> {
  const body: Record<string, string> = {
    message,
    content: Buffer.from(content, 'utf8').toString('base64'),
    branch: repo.defaultBranch,
  };
  if (existingSha) {
    body.sha = existingSha;
  }

  const res = await fetch(`${GH_API}/repos/${repo.fullName}/contents/${encodeRepoPath(filePath)}`, {
    method: 'PUT',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to upload ${filePath} to GitHub (${res.status}): ${errText}`);
  }
}

export async function deleteGitHubFile(
  token: string,
  repo: SyncRepoInfo,
  filePath: string,
  sha: string,
  message: string,
): Promise<void> {
  const res = await fetch(`${GH_API}/repos/${repo.fullName}/contents/${encodeRepoPath(filePath)}`, {
    method: 'DELETE',
    headers: { ...ghHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      sha,
      branch: repo.defaultBranch,
    }),
  });

  if (!res.ok && res.status !== 404) {
    const errText = await res.text();
    throw new Error(`Failed to delete ${filePath} on GitHub (${res.status}): ${errText}`);
  }
}
