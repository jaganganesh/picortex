import { useEffect } from 'react';

export type WorkspaceSection = 'journal' | 'notes' | 'tasks' | 'calendar' | 'graph';

interface GlobalShortcutHandlers {
  onOpenPalette: () => void;
  onSelectSection: (section: WorkspaceSection) => void;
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
  onLockVault,
  onToggleInspector,
}: GlobalShortcutHandlers): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;

      // Ctrl/Cmd + Shift + P -> Command Palette
      if (mod && event.shiftKey && event.key.toLowerCase() === 'p') {
        event.preventDefault();
        onOpenPalette();
        return;
      }

      // Ctrl/Cmd + K -> Command Palette
      if (mod && !event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenPalette();
        return;
      }

      // Alt + 1..5 -> Switch active workspace pillar
      if (event.altKey && !mod && !event.shiftKey && event.key in SECTION_BY_DIGIT) {
        event.preventDefault();
        onSelectSection(SECTION_BY_DIGIT[event.key]);
        return;
      }

      // Ctrl/Cmd + Shift + E -> E2EE Ciphertext Inspector
      if (mod && event.shiftKey && event.key.toLowerCase() === 'e') {
        event.preventDefault();
        onToggleInspector();
        return;
      }

      // Ctrl/Cmd + Shift + L -> Lock Vault
      if (mod && event.shiftKey && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        onLockVault();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenPalette, onSelectSection, onLockVault, onToggleInspector]);
}
