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

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VaultGate } from '../features/auth/VaultGate';
import { CalendarView } from '../features/calendar/CalendarView';
import { CommandPalette } from '../features/command-palette/CommandPalette';
import { GraphView, type GraphZoomCommand } from '../features/graph/GraphView';
import { JournalView } from '../features/journal/JournalView';
import { INBOX_NOTEBOOK_NAME } from '../features/notes/NotebooksSidebar';
import { NotesView } from '../features/notes/NotesView';
import { E2eeInspectorModal } from '../features/settings/E2eeInspectorModal';
import { SettingsModal } from '../features/settings/SettingsModal';
import { TasksView } from '../features/tasks/TasksView';
import { AppHeader } from '../shared/components/AppHeader';
import { AppRail } from '../shared/components/AppRail';
import { TitleBar } from '../shared/components/TitleBar';
import {
  applyFontFamily,
  loadSavedFontId,
  saveFontId,
  type FontOptionId,
} from '../shared/lib/fontCatalog';
import {
  BUILTIN_NOTE_TEMPLATES,
  isNoteInTemplateNotebook,
  TEMPLATE_NOTEBOOK_NAME,
} from '../shared/lib/noteTemplates';
import { loadSavedShortcuts, saveShortcuts, type ShortcutMap } from '../shared/lib/shortcuts';
import type {
  EncryptedEnvelope,
  NoteItem,
  TaskItem,
  VaultItem,
  VaultMetadata,
} from '../shared/types/vault';
import { useFontScale } from './hooks/useFontScale';
import { useGlobalShortcuts, type WorkspaceSection } from './hooks/useGlobalShortcuts';
import { useTheme } from './hooks/useTheme';
import { useVault } from './hooks/useVault';

interface UnlockedSession {
  metadata: VaultMetadata;
  masterKey: CryptoKey;
  initialEnvelopes: EncryptedEnvelope[];
  vaultDirectory: string;
}

interface WorkspaceShellProps {
  session: UnlockedSession;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  fontId: FontOptionId;
  onSaveFontId: (id: FontOptionId) => void;
  onRefreshSessionEnvelopes: (envelopes: EncryptedEnvelope[]) => void;
  onLockVault: () => void;
}

function createVaultItemId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${Date.now()}_${hex}`;
}

function ShellFrame({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-surface text-on-surface">
      <TitleBar title="Picortex" />
      <div className="flex min-h-0 flex-1 overflow-hidden">{children}</div>
    </div>
  );
}

function WorkspaceShell({
  session,
  theme,
  onToggleTheme,
  fontId,
  onSaveFontId,
  onRefreshSessionEnvelopes,
  onLockVault,
}: WorkspaceShellProps): React.ReactElement {
  const { vault, envelopesByPath, saveStatus, upsertItem, deleteItem, flushPendingWrites } =
    useVault({
      masterKey: session.masterKey,
      initialEnvelopes: session.initialEnvelopes,
    });

  const [activeSection, setActiveSection] = useState<WorkspaceSection>('notes');
  const { fontScale, setFontScale, increaseFontScale, decreaseFontScale, resetFontScale } =
    useFontScale(activeSection !== 'graph');

  const [shortcuts, setShortcuts] = useState<ShortcutMap>(() => loadSavedShortcuts());
  const [selectedKind, setSelectedKind] = useState<VaultItem['kind'] | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [focusTitleNoteId, setFocusTitleNoteId] = useState<string | null>(null);
  const [calendarVisitCount, setCalendarVisitCount] = useState(0);
  const [graphZoomCommand, setGraphZoomCommand] = useState<GraphZoomCommand | null>(null);

  const prevSectionRef = useRef<WorkspaceSection>(activeSection);
  const seededTemplatesRef = useRef(false);

  const navigateToSection = useCallback((section: WorkspaceSection) => {
    setActiveSection(section);
    setSelectedItemId(null);
    setSelectedKind(null);
  }, []);

  const handleSaveShortcuts = useCallback((next: ShortcutMap) => {
    setShortcuts(next);
    saveShortcuts(next);
  }, []);

  // Reset Calendar back to its default full view whenever returning from another section
  useEffect(() => {
    if (activeSection === 'calendar' && prevSectionRef.current !== 'calendar') {
      setCalendarVisitCount((prev) => prev + 1);
    }
    prevSectionRef.current = activeSection;
  }, [activeSection]);

  // Zoom Knowledge Graph on Ctrl/Cmd + (+/- / 0); scale workspace font size elsewhere
  useEffect(() => {
    if (settingsOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod || event.altKey) return;

      const isPlus =
        event.key === '+' ||
        event.key === '=' ||
        event.code === 'Equal' ||
        event.code === 'NumpadAdd';
      const isMinus =
        event.key === '-' || event.code === 'Minus' || event.code === 'NumpadSubtract';
      const isReset = event.key === '0' || event.code === 'Digit0' || event.code === 'Numpad0';
      if (!isPlus && !isMinus && !isReset) return;

      event.preventDefault();
      event.stopPropagation();

      if (activeSection === 'graph') {
        setGraphZoomCommand((prev) => ({
          type: isPlus ? 'in' : isMinus ? 'out' : 'reset',
          seq: (prev?.seq ?? 0) + 1,
        }));
        return;
      }

      if (isPlus) increaseFontScale();
      else if (isMinus) decreaseFontScale();
      else resetFontScale();
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [settingsOpen, activeSection, increaseFontScale, decreaseFontScale, resetFontScale]);

  const totalLoadedItems =
    vault.journals.length + vault.notes.length + vault.tasks.length + vault.events.length;

  // One-time migration for existing vaults created before default Template notes existed
  useEffect(() => {
    if (seededTemplatesRef.current) return;
    if (localStorage.getItem('picortex.templates_seeded') === '1') {
      seededTemplatesRef.current = true;
      return;
    }
    if (totalLoadedItems === 0) return;

    seededTemplatesRef.current = true;
    localStorage.setItem('picortex.templates_seeded', '1');

    const alreadyHasTemplateNotes = vault.notes.some((n) => isNoteInTemplateNotebook(n.notebook));
    if (!alreadyHasTemplateNotes) {
      const now = new Date().toISOString();
      for (const tpl of BUILTIN_NOTE_TEMPLATES) {
        upsertItem({
          id: tpl.id,
          kind: 'note',
          title: tpl.defaultTitle || tpl.name,
          notebook: TEMPLATE_NOTEBOOK_NAME,
          tags: tpl.tags,
          pinned: false,
          createdAt: now,
          updatedAt: now,
          content: tpl.content,
        });
      }
    }
  }, [totalLoadedItems, vault.notes, upsertItem]);

  const handleLock = useCallback(async () => {
    await flushPendingWrites();
    onLockVault();
  }, [flushPendingWrites, onLockVault]);

  const handleCreateQuickNote = useCallback(() => {
    const now = new Date().toISOString();
    const newNote: NoteItem = {
      id: createVaultItemId('note'),
      kind: 'note',
      title: '',
      notebook: INBOX_NOTEBOOK_NAME,
      tags: [],
      pinned: false,
      createdAt: now,
      updatedAt: now,
      content: '',
    };
    upsertItem(newNote);
    setActiveSection('notes');
    setSelectedKind('note');
    setSelectedItemId(newNote.id);
    setFocusTitleNoteId(newNote.id);
  }, [upsertItem]);

  const handleCreateQuickTask = useCallback(() => {
    const now = new Date().toISOString();
    const newTask: TaskItem = {
      id: createVaultItemId('task'),
      kind: 'task',
      title: `Action item #${vault.tasks.length + 1}`,
      completed: false,
      priority: 'p2',
      project: INBOX_NOTEBOOK_NAME,
      tags: ['action'],
      subtasks: [],
      createdAt: now,
      updatedAt: now,
      notes: 'Created from shortcut or Command Palette.',
    };
    upsertItem(newTask);
    setActiveSection('tasks');
    setSelectedKind('task');
    setSelectedItemId(newTask.id);
  }, [vault.tasks.length, upsertItem]);

  const allVaultItems = useMemo<VaultItem[]>(
    () => [...vault.notes, ...vault.journals, ...vault.tasks, ...vault.events],
    [vault.notes, vault.journals, vault.tasks, vault.events],
  );

  const handleImportVaultItems = useCallback(
    async (items: VaultItem[]) => {
      for (const item of items) {
        upsertItem(item);
      }
      await flushPendingWrites();
    },
    [upsertItem, flushPendingWrites],
  );

  const handleRunVaultSync = useCallback(async () => {
    await flushPendingWrites();
    if (!window.picortex?.runVaultSync) {
      throw new Error('Sync IPC bridge is unavailable.');
    }
    const result = await window.picortex.runVaultSync();
    if (result.ok && (result.pulledCount > 0 || result.deletedLocalCount > 0)) {
      const latestEnvelopes = await window.picortex.loadEnvelopes();
      onRefreshSessionEnvelopes(latestEnvelopes);
    }
    return result;
  }, [flushPendingWrites, onRefreshSessionEnvelopes]);

  useGlobalShortcuts({
    shortcuts,
    enabled: !settingsOpen,
    onOpenPalette: useCallback(() => setPaletteOpen((prev) => !prev), []),
    onOpenSettings: useCallback(() => setSettingsOpen(true), []),
    onSelectSection: navigateToSection,
    onCreateQuickTask: handleCreateQuickTask,
    onToggleTheme,
    onLockVault: useCallback(() => {
      void handleLock();
    }, [handleLock]),
    onToggleInspector: useCallback(() => setInspectorOpen((prev) => !prev), []),
  });

  const handleSelectVaultItem = useCallback((item: VaultItem) => {
    const targetSection: WorkspaceSection =
      item.kind === 'event' ? 'calendar' : (`${item.kind}s` as WorkspaceSection);
    setActiveSection(targetSection);
    setSelectedKind(item.kind);
    setSelectedItemId(item.id);
  }, []);

  const scopedSelectedId = useCallback(
    (expectedKind: VaultItem['kind']): string | null =>
      selectedKind === expectedKind ? selectedItemId : null,
    [selectedKind, selectedItemId],
  );

  const counts = useMemo<Record<WorkspaceSection, number>>(() => {
    const regularNotesCount = vault.notes.filter(
      (n) => !isNoteInTemplateNotebook(n.notebook),
    ).length;
    return {
      journal: vault.journals.length,
      notes: regularNotesCount,
      tasks: vault.tasks.filter((t) => !t.completed).length,
      calendar: vault.events.length,
      graph: vault.journals.length + regularNotesCount + vault.tasks.length + vault.events.length,
    };
  }, [vault]);

  const totalEncryptedFiles = Object.keys(envelopesByPath).length;

  return (
    <ShellFrame>
      <AppRail
        activeSection={activeSection}
        onSelectSection={navigateToSection}
        counts={counts}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onOpenInspector={() => setInspectorOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onLockVault={() => void handleLock()}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <AppHeader
          activeSection={activeSection}
          saveStatus={saveStatus}
          totalEncryptedFiles={totalEncryptedFiles}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenInspector={() => setInspectorOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {activeSection === 'notes' ? (
          <main className="min-h-0 flex-1 overflow-hidden">
            <NotesView
              notes={vault.notes}
              selectedNoteId={scopedSelectedId('note')}
              focusTitleOnMountId={focusTitleNoteId}
              onClearFocusTitle={() => setFocusTitleNoteId(null)}
              onSelectNoteId={(id) => {
                setSelectedKind(id ? 'note' : null);
                setSelectedItemId(id);
              }}
              onUpsertNote={upsertItem}
              onDeleteNote={deleteItem}
            />
          </main>
        ) : activeSection === 'journal' ? (
          <main className="min-h-0 flex-1 overflow-hidden">
            <JournalView
              journals={vault.journals}
              selectedJournalId={scopedSelectedId('journal')}
              onSelectJournalId={(id) => {
                setSelectedKind(id ? 'journal' : null);
                setSelectedItemId(id);
              }}
              onUpsertJournal={upsertItem}
              onDeleteJournal={deleteItem}
            />
          </main>
        ) : activeSection === 'tasks' ? (
          <main className="min-h-0 flex-1 overflow-hidden">
            <TasksView
              tasks={vault.tasks}
              selectedTaskId={scopedSelectedId('task')}
              onSelectTaskId={(id) => {
                setSelectedKind(id ? 'task' : null);
                setSelectedItemId(id);
              }}
              onUpsertTask={upsertItem}
              onDeleteTask={deleteItem}
            />
          </main>
        ) : activeSection === 'calendar' ? (
          <main className="min-h-0 flex-1 overflow-hidden">
            <CalendarView
              key={`calendar-${calendarVisitCount}`}
              events={vault.events}
              tasks={vault.tasks}
              selectedEventId={scopedSelectedId('event')}
              onSelectEventId={(id) => {
                setSelectedKind(id ? 'event' : null);
                setSelectedItemId(id);
              }}
              onUpsertEvent={upsertItem}
              onDeleteEvent={deleteItem}
              onUpsertTask={upsertItem}
            />
          </main>
        ) : (
          <main className="min-h-0 flex-1 overflow-hidden">
            <GraphView
              vault={vault}
              onSelectVaultItem={handleSelectVaultItem}
              zoomCommand={graphZoomCommand}
            />
          </main>
        )}
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        vault={vault}
        theme={theme}
        shortcuts={shortcuts}
        onSelectSection={navigateToSection}
        onSelectVaultItem={handleSelectVaultItem}
        onCreateQuickNote={handleCreateQuickNote}
        onCreateQuickTask={handleCreateQuickTask}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleTheme={onToggleTheme}
        onOpenInspector={() => setInspectorOpen(true)}
        onLockVault={() => void handleLock()}
      />

      <E2eeInspectorModal
        open={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        vault={vault}
        envelopesByPath={envelopesByPath}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onToggleTheme={onToggleTheme}
        fontId={fontId}
        onSaveFontId={onSaveFontId}
        fontScale={fontScale}
        onChangeFontScale={setFontScale}
        shortcuts={shortcuts}
        onSaveShortcuts={handleSaveShortcuts}
        vaultItems={allVaultItems}
        onImportVaultItems={handleImportVaultItems}
        onRunVaultSync={handleRunVaultSync}
        vaultDir={session.vaultDirectory}
        itemCounts={{
          notes: vault.notes.filter((n) => !isNoteInTemplateNotebook(n.notebook)).length,
          journals: vault.journals.length,
          tasks: vault.tasks.length,
          events: vault.events.length,
        }}
      />
    </ShellFrame>
  );
}

export function App(): React.ReactElement {
  const { theme, toggleTheme } = useTheme();
  const [fontId, setFontId] = useState<FontOptionId>(() => loadSavedFontId());
  const [vaultDir, setVaultDir] = useState<string>('');
  const [metadata, setMetadata] = useState<VaultMetadata | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);
  const [session, setSession] = useState<UnlockedSession | null>(null);

  useEffect(() => {
    applyFontFamily(fontId);
  }, [fontId]);

  const handleSaveFontId = useCallback((next: FontOptionId) => {
    setFontId(next);
    saveFontId(next);
    applyFontFamily(next);
  }, []);

  const refreshVaultStatus = useCallback(async () => {
    try {
      if (!window.picortex) return;
      const info = await window.picortex.getVaultInfo();
      setVaultDir(info.vaultDir ?? '');
      setMetadata(info.metadata ?? null);
    } catch (err) {
      console.error('Failed to load vault info:', err);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void refreshVaultStatus();
  }, [refreshVaultStatus]);

  if (loadingStatus) {
    return (
      <ShellFrame>
        <div className="flex min-h-0 flex-1 items-center justify-center text-xs text-on-surface-variant">
          Initializing encrypted vault...
        </div>
      </ShellFrame>
    );
  }

  if (!session) {
    return (
      <ShellFrame>
        <div className="flex min-h-0 flex-1 overflow-y-auto">
          <VaultGate
            vaultDir={vaultDir}
            metadata={metadata}
            theme={theme}
            onToggleTheme={toggleTheme}
            onUnlocked={({ metadata: unlockedMeta, masterKey, envelopes }) => {
              setMetadata(unlockedMeta);
              setSession({
                metadata: unlockedMeta,
                masterKey,
                initialEnvelopes: envelopes,
                vaultDirectory: vaultDir || 'Local Atomic Vault',
              });
            }}
          />
        </div>
      </ShellFrame>
    );
  }

  return (
    <WorkspaceShell
      session={session}
      theme={theme}
      onToggleTheme={toggleTheme}
      fontId={fontId}
      onSaveFontId={handleSaveFontId}
      onRefreshSessionEnvelopes={(envelopes) =>
        setSession((prev) => (prev ? { ...prev, initialEnvelopes: envelopes } : prev))
      }
      onLockVault={() => {
        setSession(null);
        void refreshVaultStatus();
      }}
    />
  );
}

export default App;
