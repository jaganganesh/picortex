export type ShortcutActionId =
  | 'commandPalette'
  | 'openSettings'
  | 'createQuickTask'
  | 'toggleTheme'
  | 'inspectE2ee'
  | 'lockVault';

export interface ShortcutDefinition {
  id: ShortcutActionId;
  label: string;
  defaultBinding: string;
}

export type ShortcutMap = Record<ShortcutActionId, string>;

export const SHORTCUTS_STORAGE_KEY = 'picortex.shortcuts';

export const SHORTCUT_DEFINITIONS: readonly ShortcutDefinition[] = [
  { id: 'commandPalette', label: 'Command Palette', defaultBinding: 'Ctrl+Shift+P' },
  { id: 'openSettings', label: 'Open Settings', defaultBinding: 'Ctrl+.' },
  { id: 'createQuickTask', label: 'Create Quick Task', defaultBinding: 'Ctrl+T' },
  { id: 'toggleTheme', label: 'Toggle Dark / Light Mode', defaultBinding: 'Ctrl+Shift+D' },
  { id: 'inspectE2ee', label: 'Inspect E2EE Envelopes', defaultBinding: 'Ctrl+Shift+E' },
  { id: 'lockVault', label: 'Lock Vault Immediately', defaultBinding: 'Ctrl+Shift+L' },
] as const;

export function getDefaultShortcuts(): ShortcutMap {
  return {
    commandPalette: 'Ctrl+Shift+P',
    openSettings: 'Ctrl+.',
    createQuickTask: 'Ctrl+T',
    toggleTheme: 'Ctrl+Shift+D',
    inspectE2ee: 'Ctrl+Shift+E',
    lockVault: 'Ctrl+Shift+L',
  };
}

export function loadSavedShortcuts(): ShortcutMap {
  const defaults = getDefaultShortcuts();
  try {
    const raw = localStorage.getItem(SHORTCUTS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ShortcutMap>;
    const merged = { ...defaults };
    for (const def of SHORTCUT_DEFINITIONS) {
      const value = parsed[def.id];
      if (typeof value === 'string' && value.trim().length > 0) {
        merged[def.id] = value.trim();
      }
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function saveShortcuts(map: ShortcutMap): void {
  try {
    localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta']);

function normalizeKey(key: string): string {
  if (key === ' ') return 'Space';
  if (key.length === 1) return key.toUpperCase();
  return key;
}

export function keyboardEventToBinding(event: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(event.key)) return null;

  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');

  if (parts.length === 0 && !/^F\d{1,2}$/.test(event.key)) {
    return null;
  }

  parts.push(normalizeKey(event.key));
  return parts.join('+');
}

export function matchesShortcut(event: KeyboardEvent, binding: string): boolean {
  const captured = keyboardEventToBinding(event);
  if (!captured) return false;
  return captured.toLowerCase() === binding.trim().toLowerCase();
}

export function findShortcutConflict(
  map: ShortcutMap,
  actionId: ShortcutActionId,
  candidate: string,
): ShortcutDefinition | null {
  const normalized = candidate.trim().toLowerCase();
  for (const def of SHORTCUT_DEFINITIONS) {
    if (def.id !== actionId && map[def.id].trim().toLowerCase() === normalized) {
      return def;
    }
  }
  return null;
}
