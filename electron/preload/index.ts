import { contextBridge, ipcRenderer } from 'electron';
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
};

declare global {
  interface Window {
    picortex?: PicortexApi;
  }
}

contextBridge.exposeInMainWorld('picortex', api);
