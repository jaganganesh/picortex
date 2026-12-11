import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckSquare,
  FilePlus2,
  FileText,
  Network,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { VaultGate } from '../features/auth/VaultGate';
import { CommandPalette } from '../features/command-palette/CommandPalette';
import { E2eeInspectorModal } from '../features/settings/E2eeInspectorModal';
import { AppHeader } from '../shared/components/AppHeader';
import { AppRail } from '../shared/components/AppRail';
import type {
  EncryptedEnvelope,
  NoteItem,
  TaskItem,
  VaultItem,
  VaultMetadata,
} from '../shared/types/vault';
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
  onLockVault: () => void;
}

function WorkspaceShell({
  session,
  theme,
  onToggleTheme,
  onLockVault,
}: WorkspaceShellProps): React.ReactElement {
  const { vault, envelopesByPath, saveStatus, upsertItem, flushPendingWrites } = useVault({
    masterKey: session.masterKey,
    initialEnvelopes: session.initialEnvelopes,
  });

  const [activeSection, setActiveSection] = useState<WorkspaceSection>('notes');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  const handleLock = useCallback(async () => {
    await flushPendingWrites();
    onLockVault();
  }, [flushPendingWrites, onLockVault]);

  useGlobalShortcuts({
    onOpenPalette: useCallback(() => setPaletteOpen((prev) => !prev), []),
    onSelectSection: useCallback((section) => {
      setActiveSection(section);
      setSelectedItemId(null);
    }, []),
    onLockVault: useCallback(() => {
      void handleLock();
    }, [handleLock]),
    onToggleInspector: useCallback(() => setInspectorOpen((prev) => !prev), []),
  });

  const handleCreateQuickNote = useCallback(() => {
    const now = new Date().toISOString();
    const id = crypto.randomUUID().slice(0, 8);
    const newNote: NoteItem = {
      id,
      kind: 'note',
      title: `Quick Note ${vault.notes.length + 1}`,
      notebook: 'General',
      tags: ['quick-note'],
      pinned: false,
      createdAt: now,
      updatedAt: now,
      content: `# Quick Note ${vault.notes.length + 1}\n\nEncrypted locally with AES-256-GCM.`,
    };
    upsertItem(newNote);
    setActiveSection('notes');
    setSelectedItemId(newNote.id);
  }, [vault.notes.length, upsertItem]);

  const handleCreateQuickTask = useCallback(() => {
    const now = new Date().toISOString();
    const id = crypto.randomUUID().slice(0, 8);
    const newTask: TaskItem = {
      id,
      kind: 'task',
      title: `Action item #${vault.tasks.length + 1}`,
      completed: false,
      priority: 'p2',
      project: 'General',
      tags: ['action'],
      subtasks: [],
      createdAt: now,
      updatedAt: now,
      notes: 'Created from Command Palette.',
    };
    upsertItem(newTask);
    setActiveSection('tasks');
    setSelectedItemId(newTask.id);
  }, [vault.tasks.length, upsertItem]);

  const handleSelectVaultItem = useCallback((item: VaultItem) => {
    setActiveSection(item.kind === 'event' ? 'calendar' : (`${item.kind}s` as WorkspaceSection));
    setSelectedItemId(item.id);
  }, []);

  const counts = useMemo<Record<WorkspaceSection, number>>(
    () => ({
      journal: vault.journals.length,
      notes: vault.notes.length,
      tasks: vault.tasks.filter((t) => !t.completed).length,
      calendar: vault.events.length,
      graph: vault.journals.length + vault.notes.length + vault.tasks.length + vault.events.length,
    }),
    [vault],
  );

  const totalEncryptedFiles = Object.keys(envelopesByPath).length;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-surface text-on-surface">
      <AppRail
        activeSection={activeSection}
        onSelectSection={(sec) => {
          setActiveSection(sec);
          setSelectedItemId(null);
        }}
        counts={counts}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onOpenInspector={() => setInspectorOpen(true)}
        onLockVault={() => void handleLock()}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          activeSection={activeSection}
          saveStatus={saveStatus}
          totalEncryptedFiles={totalEncryptedFiles}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenInspector={() => setInspectorOpen(true)}
        />

        {/* Workspace Canvas (Days 6-10 plug dedicated pillar editors right into this slot) */}
        <main className="flex-1 overflow-y-auto bg-surface-container-lowest p-5">
          <div className="mx-auto flex max-w-4xl flex-col gap-4">
            {/* Quick Action Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-outline-variant/40 bg-surface-container-low p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary-container text-on-primary-container">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-on-surface">
                    Zero-Knowledge Workspace Active
                  </h2>
                  <p className="font-mono text-[11px] text-on-surface-variant">
                    {session.vaultDirectory}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCreateQuickNote}
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary shadow-xs transition hover:opacity-95"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  New Note
                </button>
                <button
                  type="button"
                  onClick={handleCreateQuickTask}
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-secondary-container px-3.5 py-2 text-xs font-semibold text-on-secondary-container transition hover:opacity-95"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Task
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-outline-variant/60 bg-surface px-3.5 py-2 text-xs font-medium text-on-surface transition hover:bg-surface-container"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  Inspect Ciphertext
                </button>
              </div>
            </div>

            {/* Active Section Live Decrypted Preview */}
            {activeSection === 'notes' && (
              <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {vault.notes.map((note) => (
                  <article
                    key={note.id}
                    className={`rounded-2xl border p-4 transition ${
                      selectedItemId === note.id
                        ? 'border-primary bg-primary-container/25'
                        : 'border-outline-variant/40 bg-surface-container-low'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                        <FileText className="h-3.5 w-3.5 text-primary" />
                        {note.title}
                      </span>
                      <span className="rounded-full bg-surface-container-highest px-2 py-0.5 text-[10px] text-on-surface-variant">
                        {note.notebook}
                      </span>
                    </div>
                    <p className="line-clamp-3 text-xs leading-relaxed text-on-surface-variant">
                      {note.content}
                    </p>
                  </article>
                ))}
              </section>
            )}

            {activeSection === 'journal' && (
              <section className="space-y-3">
                {vault.journals.map((entry) => (
                  <article
                    key={entry.id}
                    className={`rounded-2xl border p-4 ${
                      selectedItemId === entry.id
                        ? 'border-primary bg-primary-container/25'
                        : 'border-outline-variant/40 bg-surface-container-low'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                        <BookOpen className="h-3.5 w-3.5 text-primary" />
                        {entry.title}
                      </span>
                      <span className="font-mono text-[11px] text-on-surface-variant">
                        {entry.wordCount} words
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-on-surface-variant">
                      {entry.content}
                    </p>
                  </article>
                ))}
              </section>
            )}

            {activeSection === 'tasks' && (
              <section className="space-y-2.5">
                {vault.tasks.map((task) => (
                  <div
                    key={task.id}
                    className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                      selectedItemId === task.id
                        ? 'border-primary bg-primary-container/25'
                        : 'border-outline-variant/40 bg-surface-container-low'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <CheckSquare className="h-4 w-4 text-primary" />
                      <span className="text-xs font-medium text-on-surface">{task.title}</span>
                    </div>
                    <span className="rounded-full bg-secondary-container px-2.5 py-0.5 text-[10px] font-semibold uppercase text-on-secondary-container">
                      {task.priority}
                    </span>
                  </div>
                ))}
              </section>
            )}

            {activeSection === 'calendar' && (
              <section className="space-y-2.5">
                {vault.events.length === 0 ? (
                  <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-6 text-center text-xs text-on-surface-variant">
                    <Calendar className="mx-auto mb-2 h-5 w-5 text-primary" />
                    No calendar events yet. Full Month/Week/Day grid lands on Day 9.
                  </div>
                ) : (
                  vault.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between rounded-2xl border border-outline-variant/40 bg-surface-container-low px-4 py-3"
                    >
                      <span className="text-xs font-medium text-on-surface">{ev.title}</span>
                      <span className="font-mono text-[11px] text-on-surface-variant">
                        {ev.date} {ev.startTime ?? ''}
                      </span>
                    </div>
                  ))
                )}
              </section>
            )}

            {activeSection === 'graph' && (
              <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-6 text-center">
                <Network className="mx-auto mb-2 h-6 w-6 text-primary" />
                <h3 className="text-xs font-semibold text-on-surface">
                  {counts.graph} Encrypted Nodes Ready for Force-Directed Graph
                </h3>
                <p className="mt-1 text-[11px] text-on-surface-variant">
                  Interactive 60fps physics simulation & tag clustering lands on Day 10.
                </p>
              </section>
            )}
          </div>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        vault={vault}
        theme={theme}
        onSelectSection={(sec) => {
          setActiveSection(sec);
          setSelectedItemId(null);
        }}
        onSelectVaultItem={handleSelectVaultItem}
        onCreateQuickNote={handleCreateQuickNote}
        onCreateQuickTask={handleCreateQuickTask}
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
    </div>
  );
}

export function App(): React.ReactElement {
  const { theme, toggleTheme } = useTheme();
  const [vaultDir, setVaultDir] = useState<string>('');
  const [metadata, setMetadata] = useState<VaultMetadata | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);
  const [session, setSession] = useState<UnlockedSession | null>(null);

  const refreshVaultStatus = useCallback(async () => {
    try {
      const api = window.picortex as unknown as Record<
        string,
        (() => Promise<unknown>) | undefined
      >;
      if (!api) return;

      if (typeof api.getVaultDir === 'function') {
        const dir = (await api.getVaultDir()) as string;
        setVaultDir(dir ?? '');
      } else if (typeof api.getVaultDirectory === 'function') {
        const dir = (await api.getVaultDirectory()) as string;
        setVaultDir(dir ?? '');
      }

      if (typeof api.loadVaultMetadata === 'function') {
        const meta = (await api.loadVaultMetadata()) as VaultMetadata | null;
        setMetadata(meta ?? null);
      }
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void refreshVaultStatus();
  }, [refreshVaultStatus]);

  if (loadingStatus) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface text-xs text-on-surface-variant">
        Initializing encrypted vault...
      </div>
    );
  }

  if (!session) {
    return (
      <VaultGate
        vaultDir={vaultDir}
        metadata={metadata}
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
    );
  }

  return (
    <WorkspaceShell
      session={session}
      theme={theme}
      onToggleTheme={toggleTheme}
      onLockVault={() => {
        setSession(null);
        void refreshVaultStatus();
      }}
    />
  );
}

export default App;
