import type {
  DeviceAuthPollResult,
  DeviceAuthSession,
  SyncAccountInfo,
  SyncRepoInfo,
} from '../../src/shared/types/sync';
import type { RemoteFileEntry } from './githubProvider';
import { DEFAULT_VAULT_REPO_NAME, getClientIdOrThrow } from './syncConfig';

const GL_BASE = 'https://gitlab.com';
const GL_API = `${GL_BASE}/api/v4`;

export interface GitLabAuthSuccess {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  account: SyncAccountInfo;
}

export interface GitLabCommitAction {
  action: 'create' | 'update' | 'delete';
  file_path: string;
  content?: string;
}

function glHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
    'User-Agent': 'Picortex-Desktop',
  };
}

export async function startGitLabDeviceAuth(): Promise<DeviceAuthSession> {
  const clientId = getClientIdOrThrow('gitlab');
  const res = await fetch(`${GL_BASE}/oauth/authorize_device`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: clientId,
      scope: 'api',
    }),
  });

  if (!res.ok) {
    throw new Error(`GitLab device auth failed (${res.status}).`);
  }

  const data = (await res.json()) as {
    device_code: string;
    user_code: string;
    verification_uri: string;
    verification_uri_complete?: string;
    expires_in: number;
    interval: number;
    error?: string;
    error_description?: string;
  };

  if (data.error || !data.device_code) {
    throw new Error(data.error_description || data.error || 'Failed to start GitLab Device Flow.');
  }

  return {
    provider: 'gitlab',
    deviceCode: data.device_code,
    userCode: data.user_code,
    verificationUri: data.verification_uri_complete || data.verification_uri,
    expiresIn: data.expires_in ?? 900,
    interval: data.interval ?? 5,
  };
}

export async function pollGitLabDeviceAuth(
  deviceCode: string,
): Promise<{ result: DeviceAuthPollResult; auth?: GitLabAuthSuccess }> {
  const clientId = getClientIdOrThrow('gitlab');
  const res = await fetch(`${GL_BASE}/oauth/token`, {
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
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (data.error === 'authorization_pending') {
    return { result: { status: 'pending' } };
  }
  if (data.error === 'slow_down') {
    return { result: { status: 'slow_down', interval: 10 } };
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
        error: data.error_description || data.error || 'GitLab authorization failed.',
      },
    };
  }

  const userRes = await fetch(`${GL_API}/user`, { headers: glHeaders(data.access_token) });
  if (!userRes.ok) {
    throw new Error(`Failed to fetch GitLab profile (${userRes.status}).`);
  }
  const user = (await userRes.json()) as { username: string; avatar_url?: string };
  const account: SyncAccountInfo = {
    provider: 'gitlab',
    username: user.username,
    avatarUrl: user.avatar_url,
  };

  const expiresAt = data.expires_in ? Date.now() + data.expires_in * 1000 : undefined;

  return {
    result: { status: 'authorized', account },
    auth: {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt,
      account,
    },
  };
}

export async function refreshGitLabToken(refreshToken: string): Promise<{
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
}> {
  const clientId = getClientIdOrThrow('gitlab');
  const res = await fetch(`${GL_BASE}/oauth/token`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: clientId,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!res.ok) {
    throw new Error('GitLab session expired. Please reconnect your GitLab account.');
  }

  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? refreshToken,
    expiresAt: data.expires_in ? Date.now() + data.expires_in * 1000 : undefined,
  };
}

export async function ensureGitLabVaultRepo(
  token: string,
  username: string,
  repoName = DEFAULT_VAULT_REPO_NAME,
): Promise<SyncRepoInfo> {
  const projectPath = encodeURIComponent(`${username}/${repoName}`);
  const existingRes = await fetch(`${GL_API}/projects/${projectPath}`, {
    headers: glHeaders(token),
  });

  if (existingRes.ok) {
    const proj = (await existingRes.json()) as {
      id: number;
      name: string;
      path_with_namespace: string;
      web_url: string;
      default_branch: string | null;
      visibility: string;
    };
    return {
      id: String(proj.id),
      name: proj.name,
      fullName: proj.path_with_namespace,
      htmlUrl: proj.web_url,
      defaultBranch: proj.default_branch || 'main',
      isPrivate: proj.visibility === 'private',
    };
  }

  if (existingRes.status !== 404) {
    throw new Error(`Failed to check GitLab project (${existingRes.status}).`);
  }

  const createRes = await fetch(`${GL_API}/projects`, {
    method: 'POST',
    headers: { ...glHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: repoName,
      path: repoName,
      visibility: 'private',
      initialize_with_readme: true,
      description: 'Picortex zero-knowledge AES-256-GCM encrypted vault',
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Failed to create private GitLab project (${createRes.status}): ${errText}`);
  }

  const created = (await createRes.json()) as {
    id: number;
    name: string;
    path_with_namespace: string;
    web_url: string;
    default_branch: string | null;
    visibility: string;
  };

  return {
    id: String(created.id),
    name: created.name,
    fullName: created.path_with_namespace,
    htmlUrl: created.web_url,
    defaultBranch: created.default_branch || 'main',
    isPrivate: created.visibility === 'private',
  };
}

export async function listGitLabVaultFiles(
  token: string,
  repo: SyncRepoInfo,
): Promise<RemoteFileEntry[]> {
  const results: RemoteFileEntry[] = [];
  let page = 1;

  while (true) {
    const url = `${GL_API}/projects/${encodeURIComponent(repo.id)}/repository/tree?recursive=true&per_page=100&page=${page}&ref=${encodeURIComponent(repo.defaultBranch)}`;
    const res = await fetch(url, { headers: glHeaders(token) });
    if (res.status === 404) break;
    if (!res.ok) {
      throw new Error(`Failed to list GitLab repository tree (${res.status}).`);
    }

    const items = (await res.json()) as Array<{ path: string; type: string; id: string }>;
    for (const item of items) {
      if (item.type === 'blob') {
        results.push({ path: item.path, sha: item.id });
      }
    }

    const nextPage = res.headers.get('x-next-page');
    if (!nextPage) break;
    page = Number(nextPage);
  }

  return results;
}

export async function readGitLabFile(
  token: string,
  repo: SyncRepoInfo,
  filePath: string,
): Promise<string> {
  const url = `${GL_API}/projects/${encodeURIComponent(repo.id)}/repository/files/${encodeURIComponent(filePath)}/raw?ref=${encodeURIComponent(repo.defaultBranch)}`;
  const res = await fetch(url, { headers: glHeaders(token) });
  if (!res.ok) {
    throw new Error(`Failed to read ${filePath} from GitLab (${res.status}).`);
  }
  return res.text();
}

export async function commitGitLabChanges(
  token: string,
  repo: SyncRepoInfo,
  commitMessage: string,
  actions: GitLabCommitAction[],
): Promise<void> {
  if (actions.length === 0) return;

  const res = await fetch(`${GL_API}/projects/${encodeURIComponent(repo.id)}/repository/commits`, {
    method: 'POST',
    headers: { ...glHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      branch: repo.defaultBranch,
      commit_message: commitMessage,
      actions,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitLab commit failed (${res.status}): ${errText}`);
  }
}
