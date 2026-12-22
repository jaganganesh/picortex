// Picortex — Local-first, zero-knowledge encrypted PKM workspace
// Copyright (C) 2026 Jagan Ganesh
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program. If not, see <https://www.gnu.org/licenses/>.

import { app, BrowserWindow, ipcMain, Menu, shell } from 'electron';
import path from 'node:path';
import { registerSyncIpcHandlers, registerVaultIpcHandlers } from './ipcHandlers';

process.env.DIST_ELECTRON = path.join(__dirname, '..');
process.env.DIST = path.join(process.env.DIST_ELECTRON, '../dist');

type ThemeMode = 'light' | 'dark';

const WINDOW_BG: Record<ThemeMode, string> = {
  light: '#fef7ff',
  dark: '#141218',
};

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1024,
    height: 680,
    minWidth: 1024,
    minHeight: 680,
    title: 'Picortex',
    frame: false,
    autoHideMenuBar: true,
    backgroundColor: WINDOW_BG.dark,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Lock Chromium native zoom so Ctrl/Cmd + (+/- / 0) reaches the renderer cleanly
  mainWindow.webContents.on('did-finish-load', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.setZoomFactor(1);
    void mainWindow.webContents.setVisualZoomLevelLimits(1, 1);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(process.env.DIST!, 'index.html'));
  }
}

ipcMain.on('theme:set', (event, mode: unknown) => {
  if (mode !== 'light' && mode !== 'dark') return;
  const targetWin = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
  if (targetWin && !targetWin.isDestroyed()) {
    targetWin.setBackgroundColor(WINDOW_BG[mode]);
  }
});

ipcMain.on('window:minimize', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
  if (win && !win.isDestroyed()) win.minimize();
});

ipcMain.on('window:toggle-maximize', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
  if (!win || win.isDestroyed()) return;
  if (win.isMaximized()) {
    win.unmaximize();
  } else {
    win.maximize();
  }
});

ipcMain.on('window:close', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
  if (win && !win.isDestroyed()) win.close();
});

ipcMain.handle('window:is-maximized', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
  return Boolean(win && !win.isDestroyed() && win.isMaximized());
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  registerVaultIpcHandlers();
  registerSyncIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
