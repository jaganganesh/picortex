import { useEffect } from 'react';
import { matchesShortcut, type ShortcutMap } from '../../shared/lib/shortcuts';

export type WorkspaceSection = 'journal' | 'notes' | 'tasks' | 'calendar' | 'graph';

interface GlobalShortcutHandlers {
  shortcuts: ShortcutMap;
  enabled?: boolean;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
  onSelectSection: (section: WorkspaceSection) => void;
  onCreateQuickTask: () => void;
  onToggleTheme: () => void;
  onLockVault: () => void;
  onToggleInspector: () => void;
}

const SECTION_BY_DIGIT: Record<string, WorkspaceSection> = {
  '1': 'journal',
  '2': 'notes',
  '3': 'tasks',
  '4': 'calendar',
  '5': 'graph',
};

export function useGlobalShortcuts({
  shortcuts,
  enabled = true,
  onOpenPalette,
  onOpenSettings,
  onSelectSection,
  onCreateQuickTask,
  onToggleTheme,
  onLockVault,
  onToggleInspector,
}: GlobalShortcutHandlers): void {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (
        matchesShortcut(event, shortcuts.commandPalette) ||
        (mod && !event.shiftKey && !event.altKey && key === 'k')
      ) {
        event.preventDefault();
        onOpenPalette();
        return;
      }

      if (matchesShortcut(event, shortcuts.openSettings)) {
        event.preventDefault();
        onOpenSettings();
        return;
      }

      if (matchesShortcut(event, shortcuts.createQuickTask)) {
        event.preventDefault();
        onCreateQuickTask();
        return;
      }

      if (matchesShortcut(event, shortcuts.toggleTheme)) {
        event.preventDefault();
        onToggleTheme();
        return;
      }

      if (event.altKey && !mod && !event.shiftKey && event.key in SECTION_BY_DIGIT) {
        event.preventDefault();
        onSelectSection(SECTION_BY_DIGIT[event.key]);
        return;
      }

      if (matchesShortcut(event, shortcuts.inspectE2ee)) {
        event.preventDefault();
        onToggleInspector();
        return;
      }

      if (matchesShortcut(event, shortcuts.lockVault)) {
        event.preventDefault();
        onLockVault();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    shortcuts,
    enabled,
    onOpenPalette,
    onOpenSettings,
    onSelectSection,
    onCreateQuickTask,
    onToggleTheme,
    onLockVault,
    onToggleInspector,
  ]);
}
