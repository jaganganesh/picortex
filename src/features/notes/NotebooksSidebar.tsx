import React, { useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  Check,
  Edit3,
  FolderOpen,
  FolderPlus,
  Hash,
  Layers,
  Pin,
  Trash2,
  X,
} from 'lucide-react';
import type { NoteItem } from '../../shared/types/vault';

export type NotesFilter =
  { kind: 'all' } | { kind: 'pinned' } | { kind: 'notebook'; notebook: string };

interface NotebooksSidebarProps {
  notes: NoteItem[];
  extraNotebooks: string[];
  filter: NotesFilter;
  selectedTags: string[];
  onSelectFilter: (filter: NotesFilter) => void;
  onToggleTagFilter: (tag: string) => void;
  onClearTagFilters: () => void;
  onCreateNotebook: (name: string) => void;
  onRenameNotebook: (oldName: string, newName: string) => void;
  onDeleteNotebook: (name: string, deleteNotesInside: boolean) => Promise<void>;
}

const IS_MAC =
  typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || navigator.userAgent);

export function NotebooksSidebar({
  notes,
  extraNotebooks,
  filter,
  selectedTags,
  onSelectFilter,
  onToggleTagFilter,
  onClearTagFilters,
  onCreateNotebook,
  onRenameNotebook,
  onDeleteNotebook,
}: NotebooksSidebarProps): React.ReactElement {
  const [creatingNotebook, setCreatingNotebook] = useState(false);
  const [draftNotebook, setDraftNotebook] = useState('');

  // Inline rename state
  const [renamingNotebook, setRenamingNotebook] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  // Right-click context menu state
  const [contextMenu, setContextMenu] = useState<{
    notebook: string;
    x: number;
    y: number;
  } | null>(null);

  // Delete confirmation modal state
  const [deletingNotebook, setDeletingNotebook] = useState<string | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  useEffect(() => {
    if (!contextMenu) return;
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    window.addEventListener('scroll', closeMenu, true);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('scroll', closeMenu, true);
    };
  }, [contextMenu]);

  // Count notes per notebook (merging vault notebooks + newly created empty notebooks)
  const notebookCounts = new Map<string, number>();
  for (const nb of extraNotebooks) {
    if (nb.trim()) notebookCounts.set(nb.trim(), 0);
  }
  for (const note of notes) {
    const nb = note.notebook?.trim() || 'General';
    notebookCounts.set(nb, (notebookCounts.get(nb) ?? 0) + 1);
  }
  const sortedNotebooks = Array.from(notebookCounts.entries()).sort((a, b) =>
    a[0].localeCompare(b[0]),
  );

  // Count notes per #tag
  const tagCounts = new Map<string, number>();
  for (const note of notes) {
    for (const rawTag of note.tags) {
      const tag = rawTag.trim();
      if (tag) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  const sortedTags = Array.from(tagCounts.entries()).sort((a, b) => b[1] - a[1]);

  const pinnedCount = notes.filter((n) => n.pinned).length;

  const startRename = (notebook: string) => {
    if (notebook === 'General') return;
    setContextMenu(null);
    setRenamingNotebook(notebook);
    setRenameValue(notebook);
    window.requestAnimationFrame(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    });
  };

  const commitRename = () => {
    if (!renamingNotebook) return;
    const cleaned = renameValue.trim();
    const oldName = renamingNotebook;
    setRenamingNotebook(null);
    if (!cleaned || cleaned === oldName || cleaned === 'General') return;
    onRenameNotebook(oldName, cleaned);
  };

  const handleCommitNewNotebook = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftNotebook.trim();
    if (!cleaned) return;
    onCreateNotebook(cleaned);
    onSelectFilter({ kind: 'notebook', notebook: cleaned });
    setDraftNotebook('');
    setCreatingNotebook(false);
  };

  const handleExecuteDelete = async (deleteNotesInside: boolean) => {
    if (!deletingNotebook) return;
    setBusyDelete(true);
    try {
      await onDeleteNotebook(deletingNotebook, deleteNotesInside);
      setDeletingNotebook(null);
    } finally {
      setBusyDelete(false);
    }
  };

  const deletingNoteCount = deletingNotebook ? (notebookCounts.get(deletingNotebook) ?? 0) : 0;

  return (
    <aside
      aria-label="Notebooks and Tags"
      className="relative flex h-full w-56 shrink-0 flex-col border-r border-outline-variant/40 bg-surface-container-low/70 select-none"
    >
      <div className="flex-1 space-y-5 overflow-y-auto p-3">
        {/* Smart Views */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onSelectFilter({ kind: 'all' })}
            className={`flex w-full items-center justify-between rounded-2xl px-3 py-2 text-xs transition ${
              filter.kind === 'all'
                ? 'bg-secondary-container font-semibold text-on-secondary-container'
                : 'font-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <span className="flex items-center gap-2">
              <Layers className="h-3.5 w-3.5 text-primary" />
              All Notes
            </span>
            <span className="font-mono text-[11px]">{notes.length}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectFilter({ kind: 'pinned' })}
            className={`flex w-full items-center justify-between rounded-2xl px-3 py-2 text-xs transition ${
              filter.kind === 'pinned'
                ? 'bg-secondary-container font-semibold text-on-secondary-container'
                : 'font-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <span className="flex items-center gap-2">
              <Pin className="h-3.5 w-3.5 text-primary" />
              Pinned
            </span>
            <span className="font-mono text-[11px]">{pinnedCount}</span>
          </button>
        </div>

        {/* Notebooks Section */}
        <div>
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="text-[10px] font-semibold tracking-wider text-on-surface-variant uppercase">
              Notebooks
            </span>
            <button
              type="button"
              onClick={() => setCreatingNotebook((prev) => !prev)}
              title="New Notebook"
              className="flex h-6 w-6 items-center justify-center rounded-lg text-on-surface-variant transition hover:bg-surface-container-highest hover:text-primary"
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
          </div>

          {creatingNotebook && (
            <form onSubmit={handleCommitNewNotebook} className="mb-2 flex items-center gap-1 px-1">
              <input
                type="text"
                autoFocus
                value={draftNotebook}
                onChange={(e) => setDraftNotebook(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setCreatingNotebook(false);
                    setDraftNotebook('');
                  }
                }}
                placeholder="Notebook name..."
                className="min-w-0 flex-1 rounded-xl border border-primary/60 bg-surface px-2.5 py-1 text-xs text-on-surface outline-none"
              />
              <button
                type="submit"
                aria-label="Save Notebook"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Cancel"
                onClick={() => {
                  setCreatingNotebook(false);
                  setDraftNotebook('');
                }}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          )}

          <div className="space-y-0.5">
            {sortedNotebooks.map(([notebook, count]) => {
              const active = filter.kind === 'notebook' && filter.notebook === notebook;
              const isRenaming = renamingNotebook === notebook;
              const isDefault = notebook === 'General';

              if (isRenaming) {
                return (
                  <div key={notebook} className="flex items-center gap-1 px-1 py-0.5">
                    <input
                      ref={renameInputRef}
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitRename();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setRenamingNotebook(null);
                        }
                      }}
                      className="min-w-0 flex-1 rounded-xl border border-primary bg-surface px-2.5 py-1 text-xs font-medium text-on-surface outline-none"
                    />
                  </div>
                );
              }

              return (
                <div key={notebook} className="group relative flex items-center">
                  <button
                    type="button"
                    onClick={() => onSelectFilter({ kind: 'notebook', notebook })}
                    onDoubleClick={() => {
                      if (!isDefault) startRename(notebook);
                    }}
                    onContextMenu={(e) => {
                      if (isDefault) return;
                      e.preventDefault();
                      setContextMenu({ notebook, x: e.clientX, y: e.clientY });
                    }}
                    onKeyDown={(e) => {
                      if (isDefault) return;
                      if (e.key === 'F2' || (IS_MAC && e.key === 'Enter')) {
                        e.preventDefault();
                        startRename(notebook);
                      } else if (
                        (e.key === 'Delete' || (IS_MAC && e.metaKey && e.key === 'Backspace')) &&
                        !isDefault
                      ) {
                        e.preventDefault();
                        setDeletingNotebook(notebook);
                      }
                    }}
                    title={
                      isDefault
                        ? 'Default notebook'
                        : `Right-click or press ${IS_MAC ? 'Enter / F2' : 'F2'} to rename`
                    }
                    className={`flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-1.5 text-xs transition ${
                      active
                        ? 'bg-secondary-container font-semibold text-on-secondary-container'
                        : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {active ? (
                        <FolderOpen className="h-3.5 w-3.5 shrink-0 text-primary" />
                      ) : (
                        <BookMarked className="h-3.5 w-3.5 shrink-0 text-on-surface-variant/80" />
                      )}
                      <span className="truncate">{notebook}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] opacity-80">{count}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Toggleable Tag Filters Section */}
        <div>
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="text-[10px] font-semibold tracking-wider text-on-surface-variant uppercase">
              Filter by Tags
            </span>
            {selectedTags.length > 0 && (
              <button
                type="button"
                onClick={onClearTagFilters}
                className="text-[10px] font-medium text-primary hover:underline"
              >
                Clear ({selectedTags.length})
              </button>
            )}
          </div>

          {sortedTags.length === 0 ? (
            <p className="px-2 text-[11px] text-on-surface-variant/70">
              Add tags inside any note to filter here.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5 px-1">
              {sortedTags.map(([tag, count]) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onToggleTagFilter(tag)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] transition ${
                      active
                        ? 'bg-primary font-semibold text-on-primary shadow-2xs'
                        : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface'
                    }`}
                  >
                    <Hash className="h-2.5 w-2.5" />
                    <span>{tag}</span>
                    <span className="font-mono text-[9px] opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right-Click Context Menu for Notebooks */}
      {contextMenu && (
        <div
          role="menu"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-44 overflow-hidden rounded-2xl border border-outline-variant/60 bg-surface-container-high p-1.5 shadow-xl"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => startRename(contextMenu.notebook)}
            className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-xs font-medium text-on-surface transition hover:bg-secondary-container hover:text-on-secondary-container"
          >
            <span className="flex items-center gap-2">
              <Edit3 className="h-3.5 w-3.5 text-primary" />
              Rename
            </span>
            <kbd className="font-mono text-[10px] opacity-70">{IS_MAC ? 'Enter' : 'F2'}</kbd>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = contextMenu.notebook;
              setContextMenu(null);
              setDeletingNotebook(target);
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium text-error transition hover:bg-error-container/70"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Notebook
          </button>
        </div>
      )}

      {/* Delete Notebook Confirmation Dialog */}
      {deletingNotebook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete Notebook"
          onClick={() => !busyDelete && setDeletingNotebook(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-outline-variant/60 bg-surface-container-high p-5 shadow-2xl"
          >
            <h3 className="text-sm font-semibold text-on-surface">Delete “{deletingNotebook}”?</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-on-surface-variant">
              {deletingNoteCount === 0
                ? 'This notebook is currently empty and will be removed.'
                : `This notebook contains ${deletingNoteCount} encrypted ${
                    deletingNoteCount === 1 ? 'note' : 'notes'
                  }. Choose what to do with them:`}
            </p>

            <div className="mt-4 flex flex-col gap-2">
              {deletingNoteCount > 0 ? (
                <>
                  <button
                    type="button"
                    disabled={busyDelete}
                    onClick={() => void handleExecuteDelete(false)}
                    className="w-full rounded-2xl bg-secondary-container px-3.5 py-2 text-xs font-semibold text-on-secondary-container transition hover:opacity-90 disabled:opacity-50"
                  >
                    Move {deletingNoteCount} {deletingNoteCount === 1 ? 'note' : 'notes'} to General
                  </button>
                  <button
                    type="button"
                    disabled={busyDelete}
                    onClick={() => void handleExecuteDelete(true)}
                    className="w-full rounded-2xl bg-error px-3.5 py-2 text-xs font-semibold text-on-error transition hover:opacity-90 disabled:opacity-50"
                  >
                    Delete notebook & erase {deletingNoteCount} encrypted{' '}
                    {deletingNoteCount === 1 ? 'file' : 'files'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busyDelete}
                  onClick={() => void handleExecuteDelete(false)}
                  className="w-full rounded-2xl bg-error px-3.5 py-2 text-xs font-semibold text-on-error transition hover:opacity-90 disabled:opacity-50"
                >
                  Delete Notebook
                </button>
              )}

              <button
                type="button"
                disabled={busyDelete}
                onClick={() => setDeletingNotebook(null)}
                className="w-full rounded-2xl border border-outline-variant/60 bg-surface px-3.5 py-2 text-xs font-medium text-on-surface transition hover:bg-surface-container disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
