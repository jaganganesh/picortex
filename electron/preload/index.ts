import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('picortex', {
  platform: process.platform,
  ping: (): Promise<string> => ipcRenderer.invoke('app:ping'),
});
