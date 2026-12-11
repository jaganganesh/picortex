import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Edit3, FilePlus2, FileText, Pin, PinOff, Search, Trash2, X } from 'lucide-react';
import { countWords } from '../../shared/lib/markdownCodec';
import type { NoteItem } from '../../shared/types/vault';
import type { NotesFilter } from './NotebooksSidebar';

interface NotesListPaneProps {
  notes: NoteItem[];
  activeNoteId: string | null;
  filter: NotesFilter;
  selectedTags: string[];
  onSelectNote: (noteId: string) => void;
  onCreateNote: () => void;
  onRenameNote: (note: NoteItem, newTitle: string) => void;
  onTogglePinNote: (note: NoteItem) => void;
  onDeleteNote: (note: NoteItem) => Promise<void>;
}

const IS_MAC =
  typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || navigator.userAgent);

function getFilterHeading(filter: NotesFilter, selectedTags: string[]): string {
  const base =
    filter.kind === 'all'
      ? 'All Notes'
      : filter.kind === 'pinned'
        ? 'Pinned Notes'
        : filter.notebook;

  if (selectedTags.length === 0) return base;
  const tagSuffix = selectedTags.map((t) => `#${t}`).join(' ');
  return filter.kind === 'all' ? tagSuffix : `${base} • ${tagSuffix}`;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function getSnippet(content: string): string {
  const cleaned = content
    .replace(/^#+\s+/gm, '')
    .replace(/[*_`~>#-]/g, '')
    .replace(/\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/g, (_, target, alias) => alias || target)
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'Empty encrypted note';
}

export function NotesListPane({
  notes,
  activeNoteId,
  filter,
  selectedTags,
  onSelectNote,
  onCreateNote,
  onRenameNote,
  onTogglePinNote,
  onDeleteNote,
}: NotesListPaneProps): React.ReactElement {
  const [searchQuery, setSearchQuery] = useState('');

  // Inline rename state
  const [renamingNoteId, setRenamingNoteId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  // Right-click context menu state
  const [contextMenu, setContextMenu] = useState<{
    note: NoteItem;
    x: number;
    y: number;
  } | null>(null);

  // Delete confirmation state
  const [deletingNote, setDeletingNote] = useState<NoteItem | null>(null);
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

  const filteredNotes = useMemo(() => {
    const tokens = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);

    return notes
      .filter((note) => {
        if (filter.kind === 'pinned' && !note.pinned) return false;
        if (filter.kind === 'notebook' && (note.notebook || 'General') !== filter.notebook) {
          return false;
        }
        if (selectedTags.length > 0 && !selectedTags.every((tag) => note.tags.includes(tag))) {
          return false;
        }

        if (tokens.length === 0) return true;
        const haystack =
          `${note.title} ${note.notebook} ${note.tags.join(' ')} ${note.content}`.toLowerCase();
        return tokens.every((tok) => haystack.includes(tok));
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [notes, filter, selectedTags, searchQuery]);

  const startRename = (note: NoteItem) => {
    setContextMenu(null);
    setRenamingNoteId(note.id);
    setRenameValue(note.title);
    window.requestAnimationFrame(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    });
  };

  const commitRename = (note: NoteItem) => {
    if (renamingNoteId !== note.id) return;
    const cleaned = renameValue.trim();
    setRenamingNoteId(null);
    if (!cleaned || cleaned === note.title) return;
    onRenameNote(note, cleaned);
  };

  const handleConfirmDelete = async () => {
    if (!deletingNote) return;
    setBusyDelete(true);
    try {
      await onDeleteNote(deletingNote);
      setDeletingNote(null);
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <section
      aria-label="Notes List"
      className="relative flex h-full w-72 shrink-0 flex-col border-r border-outline-variant/40 bg-surface"
    >
      {/* Top Bar: Filter Heading + New Note */}
      <div className="flex items-center justify-between gap-2 border-b border-outline-variant/40 px-3.5 py-2.5">
        <div className="min-w-0">
          <h2 className="truncate text-xs font-semibold text-on-surface">
            {getFilterHeading(filter, selectedTags)}
          </h2>
          <p className="text-[10px] text-on-surface-variant">
            {filteredNotes.length} {filteredNotes.length === 1 ? 'note' : 'notes'}
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNote}
          title="Create Encrypted Note"
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-[11px] font-semibold text-on-primary shadow-xs transition hover:opacity-95"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          New
        </button>
      </div>

      {/* Local Search Filter */}
      <div className="border-b border-outline-variant/30 px-3 py-2">
        <div className="flex items-center gap-2 rounded-full bg-surface-container-low px-3 py-1.5 text-xs focus-within:ring-1 focus-within:ring-primary">
          <Search className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter notes..."
            className="min-w-0 flex-1 bg-transparent text-xs text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear filter"
              className="text-on-surface-variant hover:text-on-surface"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Note Cards */}
      <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
        {filteredNotes.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-outline-variant/60 px-4 py-10 text-center">
            <FileText className="mb-2 h-5 w-5 text-primary/80" />
            <p className="text-xs font-medium text-on-surface">No notes match</p>
            <p className="mt-1 text-[11px] text-on-surface-variant">
              Create an encrypted note in this view or clear your search filter.
            </p>
            <button
              type="button"
              onClick={onCreateNote}
              className="mt-3 rounded-full bg-secondary-container px-3 py-1 text-[11px] font-semibold text-on-secondary-container transition hover:opacity-90"
            >
              + Create Note
            </button>
          </div>
        ) : (
          filteredNotes.map((note) => {
            const active = note.id === activeNoteId;
            const isRenaming = renamingNoteId === note.id;
            const words = countWords(note.content);

            if (isRenaming) {
              return (
                <div
                  key={note.id}
                  className="rounded-2xl border border-primary bg-surface-container-low p-3"
                >
                  <label className="mb-1 block text-[10px] font-semibold tracking-wider text-primary uppercase">
                    Rename Note
                  </label>
                  <input
                    ref={renameInputRef}
                    type="text"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onBlur={() => commitRename(note)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitRename(note);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setRenamingNoteId(null);
                      }
                    }}
                    className="w-full rounded-xl border border-primary/70 bg-surface px-2.5 py-1 text-xs font-semibold text-on-surface outline-none"
                  />
                </div>
              );
            }

            return (
              <button
                key={note.id}
                type="button"
                onClick={() => onSelectNote(note.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onSelectNote(note.id);
                  setContextMenu({ note, x: e.clientX, y: e.clientY });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'F2' || (IS_MAC && e.key === 'Enter')) {
                    e.preventDefault();
                    startRename(note);
                  } else if (e.key === 'Delete' || (IS_MAC && e.metaKey && e.key === 'Backspace')) {
                    e.preventDefault();
                    setDeletingNote(note);
                  }
                }}
                title={`Right-click or press ${IS_MAC ? 'Enter / F2' : 'F2'} to rename`}
                className={`group flex w-full flex-col gap-1.5 rounded-2xl border p-3 text-left transition ${
                  active
                    ? 'border-primary/60 bg-secondary-container/75 text-on-secondary-container shadow-2xs'
                    : 'border-transparent bg-surface-container-low/70 text-on-surface hover:border-outline-variant/50 hover:bg-surface-container'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="line-clamp-1 text-xs font-semibold">
                    {note.title || 'Untitled Note'}
                  </span>
                  {note.pinned && (
                    <Pin className="mt-0.5 h-3 w-3 shrink-0 fill-primary text-primary" />
                  )}
                </div>

                <p
                  className={`line-clamp-2 text-[11px] leading-relaxed ${
                    active ? 'text-on-secondary-container/85' : 'text-on-surface-variant'
                  }`}
                >
                  {getSnippet(note.content)}
                </p>

                <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-on-surface-variant">
                  <div className="flex min-w-0 items-center gap-1 overflow-hidden">
                    <span className="truncate rounded-full bg-surface-container-highest/80 px-2 py-0.5 font-medium">
                      {note.notebook || 'General'}
                    </span>
                    {note.tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="truncate rounded-full bg-primary-container/60 px-1.5 py-0.5 text-on-primary-container"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <span className="shrink-0 font-mono">
                    {words}w • {formatShortDate(note.updatedAt)}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Right-Click Context Menu for Notes */}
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
            onClick={() => startRename(contextMenu.note)}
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
              const target = contextMenu.note;
              setContextMenu(null);
              onTogglePinNote(target);
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium text-on-surface transition hover:bg-secondary-container hover:text-on-secondary-container"
          >
            {contextMenu.note.pinned ? (
              <>
                <PinOff className="h-3.5 w-3.5 text-primary" />
                Unpin Note
              </>
            ) : (
              <>
                <Pin className="h-3.5 w-3.5 text-primary" />
                Pin to Top
              </>
            )}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = contextMenu.note;
              setContextMenu(null);
              setDeletingNote(target);
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium text-error transition hover:bg-error-container/70"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Note
          </button>
        </div>
      )}

      {/* Delete Note Confirmation Dialog */}
      {deletingNote && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete Encrypted Note"
          onClick={() => !busyDelete && setDeletingNote(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-outline-variant/60 bg-surface-container-high p-5 shadow-2xl"
          >
            <h3 className="text-sm font-semibold text-on-surface">
              Delete “{deletingNote.title || 'Untitled Note'}”?
            </h3>
            <p className="mt-1.5 font-mono text-[11px] text-on-surface-variant">
              notes/note_{deletingNote.id}.md.enc.json
            </p>
            <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
              This will permanently erase the encrypted file from disk.
            </p>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={busyDelete}
                onClick={() => setDeletingNote(null)}
                className="rounded-2xl border border-outline-variant/60 bg-surface px-3.5 py-2 text-xs font-medium text-on-surface transition hover:bg-surface-container disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyDelete}
                onClick={() => void handleConfirmDelete()}
                className="rounded-2xl bg-error px-3.5 py-2 text-xs font-semibold text-on-error transition hover:opacity-90 disabled:opacity-50"
              >
                {busyDelete ? 'Deleting...' : 'Delete File'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
