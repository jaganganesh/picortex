import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  CornerDownLeft,
  FilePlus2,
  FileText,
  Lock,
  Moon,
  Network,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { WorkspaceSection } from '../../app/hooks/useGlobalShortcuts';
import type { ThemeMode } from '../../app/hooks/useTheme';
import type { ShortcutMap } from '../../shared/lib/shortcuts';
import type { DecryptedVaultState, VaultItem } from '../../shared/types/vault';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  vault: DecryptedVaultState;
  theme: ThemeMode;
  shortcuts: ShortcutMap;
  onSelectSection: (section: WorkspaceSection) => void;
  onSelectVaultItem: (item: VaultItem) => void;
  onCreateQuickNote: () => void;
  onCreateQuickTask: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onOpenInspector: () => void;
  onLockVault: () => void;
}

type PaletteGroup = 'Actions' | 'Navigation' | 'Notes' | 'Tasks' | 'Journal & Events';

interface PaletteEntry {
  id: string;
  group: PaletteGroup;
  title: string;
  subtitle: string;
  shortcut?: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

const GROUP_ORDER: PaletteGroup[] = ['Actions', 'Navigation', 'Notes', 'Tasks', 'Journal & Events'];

export function CommandPalette({
  open,
  onClose,
  vault,
  theme,
  shortcuts,
  onSelectSection,
  onSelectVaultItem,
  onCreateQuickNote,
  onCreateQuickTask,
  onOpenSettings,
  onToggleTheme,
  onOpenInspector,
  onLockVault,
}: CommandPaletteProps): React.ReactElement | null {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const allEntries = useMemo<PaletteEntry[]>(() => {
    const actions: PaletteEntry[] = [
      {
        id: 'act-new-note',
        group: 'Actions',
        title: 'Create New Encrypted Note',
        subtitle: 'Creates an atomic note_*.md.enc.json file',
        shortcut: 'Ctrl+N',
        keywords: 'new note create markdown write',
        icon: FilePlus2,
        onSelect: () => {
          onCreateQuickNote();
          onClose();
        },
      },
      {
        id: 'act-new-task',
        group: 'Actions',
        title: 'Create New Task',
        subtitle: 'Creates an atomic task_*.md.enc.json file',
        shortcut: shortcuts.createQuickTask,
        keywords: 'new task todo add action',
        icon: Plus,
        onSelect: () => {
          onCreateQuickTask();
          onClose();
        },
      },
      {
        id: 'act-settings',
        group: 'Actions',
        title: 'Open Settings & Preferences',
        subtitle: 'Appearance, fonts, JSON backup, and keyboard shortcuts',
        shortcut: shortcuts.openSettings,
        keywords: 'settings preferences font theme shortcuts import export json backup',
        icon: Settings,
        onSelect: () => {
          onClose();
          onOpenSettings();
        },
      },
      {
        id: 'act-inspector',
        group: 'Actions',
        title: 'Inspect E2EE Ciphertext & Envelopes',
        subtitle: 'View raw AES-256-GCM envelopes on disk vs decrypted Markdown',
        shortcut: shortcuts.inspectE2ee,
        keywords: 'e2ee encryption crypto aes gcm ciphertext inspect security',
        icon: ShieldCheck,
        onSelect: () => {
          onClose();
          onOpenInspector();
        },
      },
      {
        id: 'act-theme',
        group: 'Actions',
        title: theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        subtitle: 'Material Design 3 Purple tonal surface palette',
        shortcut: shortcuts.toggleTheme,
        keywords: 'theme dark light mode purple appearance',
        icon: theme === 'dark' ? Sun : Moon,
        onSelect: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: 'act-lock',
        group: 'Actions',
        title: 'Lock Vault Immediately',
        subtitle: 'Purge Master Vault Key from renderer memory',
        shortcut: shortcuts.lockVault,
        keywords: 'lock logout close security vault',
        icon: Lock,
        onSelect: () => {
          onClose();
          onLockVault();
        },
      },
    ];

    const navigation: PaletteEntry[] = [
      {
        id: 'nav-journal',
        group: 'Navigation',
        title: 'Go to Morning Pages',
        subtitle: `${vault.journals.length} daily journal entries`,
        shortcut: 'Alt+1',
        keywords: 'morning pages journal diary daily stream',
        icon: BookOpen,
        onSelect: () => {
          onSelectSection('journal');
          onClose();
        },
      },
      {
        id: 'nav-notes',
        group: 'Navigation',
        title: 'Go to Notes',
        subtitle: `${vault.notes.length} encrypted Markdown notes`,
        shortcut: 'Alt+2',
        keywords: 'notes markdown notebooks wikilinks',
        icon: FileText,
        onSelect: () => {
          onSelectSection('notes');
          onClose();
        },
      },
      {
        id: 'nav-tasks',
        group: 'Navigation',
        title: 'Go to Tasks',
        subtitle: `${vault.tasks.length} tasks in vault`,
        shortcut: 'Alt+3',
        keywords: 'tasks todos kanban checklist',
        icon: CheckSquare,
        onSelect: () => {
          onSelectSection('tasks');
          onClose();
        },
      },
      {
        id: 'nav-calendar',
        group: 'Navigation',
        title: 'Go to Calendar',
        subtitle: `${vault.events.length} scheduled events`,
        shortcut: 'Alt+4',
        keywords: 'calendar schedule agenda dates',
        icon: Calendar,
        onSelect: () => {
          onSelectSection('calendar');
          onClose();
        },
      },
      {
        id: 'nav-graph',
        group: 'Navigation',
        title: 'Go to Knowledge Graph',
        subtitle: 'Force-directed network of vault items & tags',
        shortcut: 'Alt+5',
        keywords: 'knowledge graph nodes connections network',
        icon: Network,
        onSelect: () => {
          onSelectSection('graph');
          onClose();
        },
      },
    ];

    const noteEntries: PaletteEntry[] = vault.notes.map((note) => ({
      id: `item-note-${note.id}`,
      group: 'Notes',
      title: note.title.trim() || 'Untitled',
      subtitle: `${note.notebook || 'General'}${note.tags.length ? ` • #${note.tags.join(' #')}` : ''}`,
      keywords: `${note.title} ${note.notebook} ${note.tags.join(' ')} ${note.content.slice(0, 120)}`,
      icon: FileText,
      onSelect: () => {
        onSelectVaultItem(note);
        onClose();
      },
    }));

    const taskEntries: PaletteEntry[] = vault.tasks.map((task) => ({
      id: `item-task-${task.id}`,
      group: 'Tasks',
      title: task.title,
      subtitle: `${task.priority.toUpperCase()}${task.project ? ` • @${task.project}` : ''}`,
      keywords: `${task.title} ${task.project ?? ''} ${task.tags.join(' ')}`,
      icon: CheckSquare,
      onSelect: () => {
        onSelectVaultItem(task);
        onClose();
      },
    }));

    const otherEntries: PaletteEntry[] = [
      ...vault.journals.map((journal) => ({
        id: `item-journal-${journal.id}`,
        group: 'Journal & Events' as const,
        title: journal.title,
        subtitle: `Morning Pages • ${journal.date} • ${journal.wordCount} words`,
        keywords: `${journal.title} ${journal.date} journal morning pages`,
        icon: BookOpen,
        onSelect: () => {
          onSelectVaultItem(journal);
          onClose();
        },
      })),
      ...vault.events.map((ev) => ({
        id: `item-event-${ev.id}`,
        group: 'Journal & Events' as const,
        title: ev.title,
        subtitle: `Event • ${ev.date}${ev.startTime ? ` at ${ev.startTime}` : ''}`,
        keywords: `${ev.title} ${ev.date} ${ev.tags.join(' ')}`,
        icon: Calendar,
        onSelect: () => {
          onSelectVaultItem(ev);
          onClose();
        },
      })),
    ];

    return [...actions, ...navigation, ...noteEntries, ...taskEntries, ...otherEntries];
  }, [
    vault,
    theme,
    shortcuts,
    onCreateQuickNote,
    onCreateQuickTask,
    onOpenSettings,
    onOpenInspector,
    onToggleTheme,
    onLockVault,
    onSelectSection,
    onSelectVaultItem,
    onClose,
  ]);

  const filtered = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return allEntries;
    return allEntries.filter((entry) => {
      const haystack = `${entry.title} ${entry.subtitle} ${entry.keywords}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
  }, [allEntries, query]);

  const groupedSections = useMemo(() => {
    const sections: Array<{
      group: PaletteGroup;
      items: Array<{ entry: PaletteEntry; flatIdx: number }>;
    }> = [];
    let cursor = 0;

    for (const group of GROUP_ORDER) {
      const matches = filtered.filter((e) => e.group === group);
      if (matches.length === 0) continue;
      const items = matches.map((entry) => ({ entry, flatIdx: cursor++ }));
      sections.push({ group, items });
    }

    return sections;
  }, [filtered]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedIndex((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedIndex((prev) =>
        filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length,
      );
      return;
    }
    if (event.key === 'Enter' && filtered[selectedIndex]) {
      event.preventDefault();
      filtered[selectedIndex].onSelect();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-14 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl overflow-hidden rounded-3xl border border-outline-variant/60 bg-surface-container-high shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-outline-variant/40 px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-primary" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or search decrypted vault items..."
            className="w-full bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none"
          />
          <kbd className="rounded-lg bg-surface-container-highest px-2 py-0.5 font-mono text-xs text-on-surface-variant">
            ESC
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {groupedSections.length === 0 ? (
            <div className="py-10 text-center text-sm text-on-surface-variant">
              No matching commands or vault items for “{query}”.
            </div>
          ) : (
            groupedSections.map(({ group, items }, sectionIdx) => (
              <div
                key={group}
                className={sectionIdx > 0 ? 'mt-2 border-t border-outline-variant/45 pt-2' : ''}
              >
                <div className="px-3 pb-1 text-xs font-semibold tracking-wider text-on-surface-variant uppercase">
                  {group}
                </div>
                <div className="space-y-0.5">
                  {items.map(({ entry, flatIdx }) => {
                    const Icon = entry.icon;
                    const isSelected = flatIdx === selectedIndex;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(flatIdx)}
                        onClick={entry.onSelect}
                        className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2 text-left transition-colors ${
                          isSelected
                            ? 'bg-secondary-container text-on-secondary-container'
                            : 'text-on-surface hover:bg-surface-container'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                              isSelected
                                ? 'bg-primary text-on-primary'
                                : 'bg-surface-container text-on-surface-variant'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold">{entry.title}</div>
                            <div
                              className={`truncate text-xs ${
                                isSelected
                                  ? 'text-on-secondary-container/80'
                                  : 'text-on-surface-variant'
                              }`}
                            >
                              {entry.subtitle}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {entry.shortcut && (
                            <kbd className="rounded-md border border-outline-variant/50 bg-surface-container-highest px-2 py-0.5 font-mono text-[11px] font-medium text-on-surface">
                              {entry.shortcut}
                            </kbd>
                          )}
                          {isSelected && <CornerDownLeft className="h-3.5 w-3.5 text-primary" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
