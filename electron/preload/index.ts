import { contextBridge, ipcRenderer } from 'electron';
import type {
  DeviceAuthPollResult,
  DeviceAuthSession,
  SyncConfigState,
  SyncProviderId,
  SyncRunResult,
} from '../../src/shared/types/sync';
import type { EncryptedEnvelope, VaultMetadata } from '../../src/shared/types/vault';

export type WindowThemeMode = 'light' | 'dark';

export interface PicortexApi {
  getVaultInfo: () => Promise<{ vaultDir: string; metadata: VaultMetadata | null }>;
  saveVaultMetadata: (metadata: VaultMetadata) => Promise<{ ok: boolean }>;
  loadEnvelopes: () => Promise<EncryptedEnvelope[]>;
  saveEnvelope: (envelope: EncryptedEnvelope) => Promise<{ ok: boolean }>;
  deleteEnvelope: (relativePath: string) => Promise<{ ok: boolean }>;
  setThemeMode: (mode: WindowThemeMode) => void;
  minimizeWindow: () => void;
  toggleMaximizeWindow: () => void;
  closeWindow: () => void;
  isWindowMaximized: () => Promise<boolean>;
  getSyncStatus: () => Promise<SyncConfigState>;
  startSyncDeviceAuth: (provider: SyncProviderId) => Promise<DeviceAuthSession>;
  pollSyncDeviceAuth: (
    provider: SyncProviderId,
    deviceCode: string,
  ) => Promise<DeviceAuthPollResult>;
  disconnectSync: () => Promise<{ ok: boolean }>;
  runVaultSync: () => Promise<SyncRunResult>;
  openExternalSyncUrl: (url: string) => Promise<{ ok: boolean }>;
}

const api: PicortexApi = {
  getVaultInfo: () => ipcRenderer.invoke('vault:get-info'),
  saveVaultMetadata: (metadata) => ipcRenderer.invoke('vault:save-metadata', metadata),
  loadEnvelopes: () => ipcRenderer.invoke('vault:load-envelopes'),
  saveEnvelope: (envelope) => ipcRenderer.invoke('vault:save-envelope', envelope),
  deleteEnvelope: (relativePath) => ipcRenderer.invoke('vault:delete-envelope', relativePath),
  setThemeMode: (mode) => {
    ipcRenderer.send('theme:set', mode);
  },
  minimizeWindow: () => {
    ipcRenderer.send('window:minimize');
  },
  toggleMaximizeWindow: () => {
    ipcRenderer.send('window:toggle-maximize');
  },
  closeWindow: () => {
    ipcRenderer.send('window:close');
  },
  isWindowMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  getSyncStatus: () => ipcRenderer.invoke('sync:get-status'),
  startSyncDeviceAuth: (provider) => ipcRenderer.invoke('sync:start-auth', provider),
  pollSyncDeviceAuth: (provider, deviceCode) =>
    ipcRenderer.invoke('sync:poll-auth', provider, deviceCode),
  disconnectSync: () => ipcRenderer.invoke('sync:disconnect'),
  runVaultSync: () => ipcRenderer.invoke('sync:run'),
  openExternalSyncUrl: (url) => ipcRenderer.invoke('sync:open-external', url),
};

declare global {
  interface Window {
    picortex?: PicortexApi;
  }
}

contextBridge.exposeInMainWorld('picortex', api);
