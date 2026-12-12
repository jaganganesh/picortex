import { useEffect } from 'react';

export type WorkspaceSection = 'journal' | 'notes' | 'tasks' | 'calendar' | 'graph';

interface GlobalShortcutHandlers {
  onOpenPalette: () => void;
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
  onOpenPalette,
  onSelectSection,
  onCreateQuickTask,
  onToggleTheme,
  onLockVault,
  onToggleInspector,
}: GlobalShortcutHandlers): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      // Ctrl/Cmd + Shift + P -> Command Palette
      if (mod && event.shiftKey && !event.altKey && key === 'p') {
        event.preventDefault();
        onOpenPalette();
        return;
      }

      // Ctrl/Cmd + K -> Command Palette
      if (mod && !event.shiftKey && !event.altKey && key === 'k') {
        event.preventDefault();
        onOpenPalette();
        return;
      }

      // Ctrl/Cmd + T -> New Task (Joplin-style shortcut)
      if (mod && !event.shiftKey && !event.altKey && key === 't') {
        event.preventDefault();
        onCreateQuickTask();
        return;
      }

      // Ctrl/Cmd + Shift + D -> Toggle Dark / Light Mode
      if (mod && event.shiftKey && !event.altKey && key === 'd') {
        event.preventDefault();
        onToggleTheme();
        return;
      }

      // Alt + 1..5 -> Switch active workspace pillar
      if (event.altKey && !mod && !event.shiftKey && event.key in SECTION_BY_DIGIT) {
        event.preventDefault();
        onSelectSection(SECTION_BY_DIGIT[event.key]);
        return;
      }

      // Ctrl/Cmd + Shift + E -> E2EE Ciphertext Inspector
      if (mod && event.shiftKey && !event.altKey && key === 'e') {
        event.preventDefault();
        onToggleInspector();
        return;
      }

      // Ctrl/Cmd + Shift + L -> Lock Vault
      if (mod && event.shiftKey && !event.altKey && key === 'l') {
        event.preventDefault();
        onLockVault();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    onOpenPalette,
    onSelectSection,
    onCreateQuickTask,
    onToggleTheme,
    onLockVault,
    onToggleInspector,
  ]);
}
