import { contextBridge, ipcRenderer } from 'electron';
import type { EncryptedEnvelope, VaultMetadata } from '../../src/shared/types/vault';

export interface PicortexApi {
  getVaultInfo: () => Promise<{ vaultDir: string; metadata: VaultMetadata | null }>;
  saveVaultMetadata: (metadata: VaultMetadata) => Promise<{ ok: boolean }>;
  loadEnvelopes: () => Promise<EncryptedEnvelope[]>;
  saveEnvelope: (envelope: EncryptedEnvelope) => Promise<{ ok: boolean }>;
  deleteEnvelope: (relativePath: string) => Promise<{ ok: boolean }>;
}

const api: PicortexApi = {
  getVaultInfo: () => ipcRenderer.invoke('vault:get-info'),
  saveVaultMetadata: (metadata) => ipcRenderer.invoke('vault:save-metadata', metadata),
  loadEnvelopes: () => ipcRenderer.invoke('vault:load-envelopes'),
  saveEnvelope: (envelope) => ipcRenderer.invoke('vault:save-envelope', envelope),
  deleteEnvelope: (relativePath) => ipcRenderer.invoke('vault:delete-envelope', relativePath),
};

contextBridge.exposeInMainWorld('picortex', api);
