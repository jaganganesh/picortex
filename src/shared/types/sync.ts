export type SyncProviderId = 'github' | 'gitlab';

export interface SyncRepoInfo {
  id: string;
  name: string;
  fullName: string; // e.g., "jaganganesh/picortex-vault"
  htmlUrl: string;
  defaultBranch: string;
  isPrivate: boolean;
}

export interface SyncAccountInfo {
  provider: SyncProviderId;
  username: string;
  avatarUrl?: string;
}

export interface SyncConfigState {
  connected: boolean;
  provider: SyncProviderId | null;
  account: SyncAccountInfo | null;
  repo: SyncRepoInfo | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  configuredProviders: {
    github: boolean;
    gitlab: boolean;
  };
}

export interface DeviceAuthSession {
  provider: SyncProviderId;
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

export interface DeviceAuthPollResult {
  status: 'pending' | 'slow_down' | 'authorized' | 'expired' | 'denied' | 'error';
  interval?: number;
  account?: SyncAccountInfo;
  error?: string;
}

export interface SyncRunResult {
  ok: boolean;
  pushedCount: number;
  pulledCount: number;
  deletedRemoteCount: number;
  deletedLocalCount: number;
  syncedAt: string;
  error?: string;
}
