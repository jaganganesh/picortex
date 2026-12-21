import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  ChevronDown,
  Copy,
  Download,
  FilePlus2,
  FileText,
  LayoutTemplate,
  Pencil,
  Pin,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { countWords } from '../../shared/lib/markdownCodec';
import {
  getAvailableNoteTemplates,
  isNoteInTemplateNotebook,
  TEMPLATE_NOTEBOOK_NAME,
  type NoteTemplate,
} from '../../shared/lib/noteTemplates';
import type { NoteItem } from '../../shared/types/vault';
import { INBOX_NOTEBOOK_NAME, type NotesFilter } from './NotebooksSidebar';

interface NotesListPaneProps {
  notes: NoteItem[];
  activeNoteId: string | null;
  filter: NotesFilter;
  onSelectNote: (noteId: string) => void;
  onCreateNote: () => void;
  onCreateNoteFromTemplate: (template: NoteTemplate) => void;
  onDuplicateNote: (noteId: string) => void;
  onExportNoteMarkdown: (noteId: string) => void;
  onRenameNote: (noteId: string, newTitle: string) => void;
  onTogglePinNote: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onDeleteNotesBatch: (noteIds: string[]) => void;
  templateModalOpen: boolean;
  onSetTemplateModalOpen: (open: boolean) => void;
}

function normalizeNotebook(nb?: string): string {
  const clean = nb?.trim();
  if (!clean || clean === 'General') return INBOX_NOTEBOOK_NAME;
  return clean;
}

function getFilterHeading(filter: NotesFilter): string {
  switch (filter.kind) {
    case 'all':
      return 'All Notes';
    case 'pinned':
      return 'Pinned Notes';
    case 'notebook':
      return filter.notebook;
    case 'tag':
      return `#${filter.tag}`;
  }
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
  onSelectNote,
  onCreateNote,
  onCreateNoteFromTemplate,
  onDuplicateNote,
  onExportNoteMarkdown,
  onRenameNote,
  onTogglePinNote,
  onDeleteNote,
  onDeleteNotesBatch,
  templateModalOpen,
  onSetTemplateModalOpen,
}: NotesListPaneProps): React.ReactElement {
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingNoteId, setRenamingNoteId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<string>>(() => new Set());
  const [anchorNoteId, setAnchorNoteId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    note: NoteItem;
  } | null>(null);

  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const templates = useMemo(() => getAvailableNoteTemplates(notes), [notes]);

  useEffect(() => {
    if (!contextMenu) return;
    const handleClose = () => setContextMenu(null);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('mousedown', handleClose);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleClose);
      window.removeEventListener('keydown', handleKey);
    };
  }, [contextMenu]);

  const filteredNotes = useMemo(() => {
    const tokens = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);

    return notes
      .filter((note) => {
        const noteNb = normalizeNotebook(note.notebook);

        // Exclude notes inside the Template directory from default "All Notes"
        if (filter.kind === 'all' && isNoteInTemplateNotebook(noteNb)) {
          return false;
        }
        if (filter.kind === 'pinned' && !note.pinned) return false;
        if (filter.kind === 'notebook') {
          if (noteNb !== filter.notebook && !noteNb.startsWith(`${filter.notebook}/`)) {
            return false;
          }
        }
        if (filter.kind === 'tag' && !note.tags.includes(filter.tag)) return false;

        if (tokens.length === 0) return true;
        const haystack =
          `${note.title} ${noteNb} ${note.tags.join(' ')} ${note.content}`.toLowerCase();
        return tokens.every((tok) => haystack.includes(tok));
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [notes, filter, searchQuery]);

  // Cache derived snippet, word count & formatted date for visible notes
  const noteCardMeta = useMemo(() => {
    const map = new Map<string, { words: number; snippet: string; dateLabel: string }>();
    for (const note of filteredNotes) {
      map.set(note.id, {
        words: countWords(note.content),
        snippet: getSnippet(note.content),
        dateLabel: formatShortDate(note.updatedAt),
      });
    }
    return map;
  }, [filteredNotes]);

  // Prune deleted or filtered-out IDs from multi-selection
  useEffect(() => {
    const visibleIds = new Set(filteredNotes.map((n) => n.id));
    setSelectedNoteIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (visibleIds.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [filteredNotes]);

  const isMultiSelectActive = selectedNoteIds.size > 1;

  const clearMultiSelection = () => {
    setSelectedNoteIds(new Set());
    setAnchorNoteId(null);
  };

  const handleBulkDelete = () => {
    const ids = Array.from(selectedNoteIds);
    if (ids.length === 0) return;
    onDeleteNotesBatch(ids);
    clearMultiSelection();
  };

  const toggleSingleInMultiSelect = (noteId: string) => {
    setSelectedNoteIds((prev) => {
      const next = new Set(prev);
      if (next.size === 0 && activeNoteId && activeNoteId !== noteId) {
        next.add(activeNoteId);
      }
      if (next.has(noteId)) {
        next.delete(noteId);
      } else {
        next.add(noteId);
      }
      return next;
    });
    setAnchorNoteId(noteId);
    onSelectNote(noteId);
  };

  const selectContiguousRange = (targetId: string, additive = false) => {
    const pivotId = anchorNoteId ?? activeNoteId ?? targetId;
    const startIdx = filteredNotes.findIndex((n) => n.id === pivotId);
    const endIdx = filteredNotes.findIndex((n) => n.id === targetId);

    if (startIdx === -1 || endIdx === -1) return;

    const [from, to] = startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
    const rangeIds = filteredNotes.slice(from, to + 1).map((n) => n.id);

    setSelectedNoteIds((prev) => {
      const base = additive ? new Set(prev) : new Set<string>();
      for (const id of rangeIds) base.add(id);
      return base;
    });

    if (!anchorNoteId) {
      setAnchorNoteId(pivotId);
    }
    onSelectNote(targetId);
  };

  const handleCardMouseDown = (e: React.MouseEvent) => {
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      e.preventDefault();
      window.getSelection()?.removeAllRanges();
    }
  };

  const handleCardClick = (e: React.MouseEvent, noteId: string) => {
    const isToggleMod = e.ctrlKey || e.metaKey;

    if (e.shiftKey) {
      e.preventDefault();
      window.getSelection()?.removeAllRanges();
      selectContiguousRange(noteId, isToggleMod);
      return;
    }

    if (isToggleMod) {
      e.preventDefault();
      toggleSingleInMultiSelect(noteId);
      return;
    }

    setSelectedNoteIds(new Set([noteId]));
    setAnchorNoteId(noteId);
    onSelectNote(noteId);
  };

  const startRenaming = (note: NoteItem) => {
    setRenamingNoteId(note.id);
    setRenameDraft(note.title);
  };

  const commitRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingNoteId) return;
    onRenameNote(renamingNoteId, renameDraft.trim());
    setRenamingNoteId(null);
    setRenameDraft('');
  };

  const handleListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (renamingNoteId) return;
    const mod = e.ctrlKey || e.metaKey;
    const isMac = navigator.platform.toUpperCase().includes('MAC');

    // ArrowUp / ArrowDown (with optional Shift range selection)
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && filteredNotes.length > 0) {
      e.preventDefault();
      window.getSelection()?.removeAllRanges();

      const currentIdx = filteredNotes.findIndex((n) => n.id === activeNoteId);
      const delta = e.key === 'ArrowDown' ? 1 : -1;

      const nextIdx = e.shiftKey
        ? currentIdx === -1
          ? 0
          : Math.max(0, Math.min(filteredNotes.length - 1, currentIdx + delta))
        : currentIdx === -1
          ? 0
          : (currentIdx + delta + filteredNotes.length) % filteredNotes.length;

      const nextNote = filteredNotes[nextIdx];
      if (!nextNote) return;

      if (e.shiftKey) {
        selectContiguousRange(nextNote.id, false);
      } else {
        setSelectedNoteIds(new Set([nextNote.id]));
        setAnchorNoteId(nextNote.id);
        onSelectNote(nextNote.id);
      }

      const cardEl = listContainerRef.current?.querySelector<HTMLElement>(
        `[data-note-id="${CSS.escape(nextNote.id)}"]`,
      );
      cardEl?.focus({ preventScroll: true });
      cardEl?.scrollIntoView({ block: 'nearest' });
      return;
    }

    // Ctrl+A / Cmd+A selects all filtered notes in the list
    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a') {
      if (filteredNotes.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        window.getSelection()?.removeAllRanges();
        setSelectedNoteIds(new Set(filteredNotes.map((n) => n.id)));
        if (!anchorNoteId) {
          setAnchorNoteId(activeNoteId ?? filteredNotes[0].id);
        }
      }
      return;
    }

    // Escape clears multi-selection
    if (e.key === 'Escape' && selectedNoteIds.size > 0) {
      e.preventDefault();
      clearMultiSelection();
      return;
    }

    // Delete / Backspace deletes selected notes (1 or multiple)
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedNoteIds.size >= 1) {
      e.preventDefault();
      handleBulkDelete();
      return;
    }

    if (!activeNoteId) return;

    // F2 (or Enter on macOS when list has focus) renames the active note
    if (e.key === 'F2' || (isMac && e.key === 'Enter')) {
      const target = notes.find((n) => n.id === activeNoteId);
      if (target) {
        e.preventDefault();
        startRenaming(target);
      }
      return;
    }

    // Ctrl+D / Cmd+D duplicates the selected note
    if (mod && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      onDuplicateNote(activeNoteId);
    }
  };

  const allFilteredSelected =
    filteredNotes.length > 0 && filteredNotes.every((n) => selectedNoteIds.has(n.id));

  const menuTop = contextMenu ? Math.min(contextMenu.y, window.innerHeight - 210) : 0;
  const menuLeft = contextMenu ? Math.min(contextMenu.x, window.innerWidth - 236) : 0;

  return (
    <section
      aria-label="Notes List"
      className="relative flex h-full w-72 shrink-0 flex-col border-r border-outline-variant/40 bg-surface select-none"
    >
      {/* Top Bar: Bulk Selection Bar OR Filter Heading + Split New / Template Button */}
      {isMultiSelectActive ? (
        <div className="flex items-center justify-between gap-2 border-b border-primary/40 bg-primary-container/55 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (allFilteredSelected) {
                  clearMultiSelection();
                } else {
                  setSelectedNoteIds(new Set(filteredNotes.map((n) => n.id)));
                }
              }}
              title={allFilteredSelected ? 'Deselect all' : 'Select all (Ctrl+A)'}
              aria-label={allFilteredSelected ? 'Deselect all' : 'Select all'}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-on-primary-container transition-colors hover:bg-primary/15"
            >
              <CheckSquare className="h-4 w-4 text-primary" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-on-primary-container">
                {selectedNoteIds.size} selected
              </p>
              <p className="text-[11px] text-on-primary-container/80">Ctrl+A all • Esc clear</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleBulkDelete}
              title={`Delete ${selectedNoteIds.size} selected notes`}
              className="inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete ({selectedNoteIds.size})
            </button>
            <button
              type="button"
              onClick={clearMultiSelection}
              title="Clear selection (Esc)"
              aria-label="Clear selection"
              className="flex h-7 w-7 items-center justify-center rounded-full text-on-primary-container transition-colors hover:bg-primary/15"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 border-b border-outline-variant/40 px-3.5 py-2.5">
          <div className="min-w-0">
            <h2
              className="truncate text-sm font-semibold text-on-surface"
              title={getFilterHeading(filter)}
            >
              {getFilterHeading(filter)}
            </h2>
            <p className="text-xs text-on-surface-variant">
              {filteredNotes.length} {filteredNotes.length === 1 ? 'note' : 'notes'}
            </p>
          </div>

          <div className="inline-flex shrink-0 items-center rounded-full bg-primary text-on-primary shadow-xs">
            <button
              type="button"
              onClick={onCreateNote}
              title="New Encrypted Note (Ctrl+N)"
              className="inline-flex items-center gap-1 rounded-l-full py-1.5 pr-2 pl-3 text-xs font-semibold transition-opacity hover:opacity-90"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              New
            </button>
            <span className="h-3.5 w-px bg-on-primary/25" />
            <button
              type="button"
              onClick={() => onSetTemplateModalOpen(true)}
              aria-label="New Note from Template"
              title="New from Template (Ctrl+Shift+T)"
              className="flex items-center justify-center rounded-r-full py-1.5 pr-2.5 pl-1.5 transition-opacity hover:opacity-90"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Local Search Filter */}
      <div className="border-b border-outline-variant/30 px-3 py-2">
        <div className="flex items-center gap-2 rounded-full bg-surface-container-low px-3 py-1.5 text-sm focus-within:ring-1 focus-within:ring-primary">
          <Search className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter notes..."
            className="min-w-0 flex-1 bg-transparent text-xs text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none select-text"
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
      <div
        ref={listContainerRef}
        tabIndex={0}
        onKeyDown={handleListKeyDown}
        className="flex-1 space-y-1.5 overflow-y-auto p-2.5 focus:outline-none select-none"
      >
        {filteredNotes.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-outline-variant/60 px-4 py-10 text-center">
            <FileText className="mb-2 h-5 w-5 text-primary/80" />
            <p className="text-sm font-medium text-on-surface">No notes match</p>
            <p className="mt-1 text-xs text-on-surface-variant">
              Create an encrypted note in this view or start from a template.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              <button
                type="button"
                onClick={onCreateNote}
                className="rounded-full bg-secondary-container px-3 py-1 text-xs font-semibold text-on-secondary-container transition-opacity hover:opacity-90"
              >
                + Blank Note
              </button>
              <button
                type="button"
                onClick={() => onSetTemplateModalOpen(true)}
                className="rounded-full bg-surface-container-highest px-3 py-1 text-xs font-medium text-on-surface transition-opacity hover:opacity-90"
              >
                Templates
              </button>
            </div>
          </div>
        ) : (
          filteredNotes.map((note) => {
            const isPrimaryActive = note.id === activeNoteId;
            const isChecked = selectedNoteIds.has(note.id);
            const highlighted = isPrimaryActive || isChecked;
            const meta = noteCardMeta.get(note.id) ?? {
              words: 0,
              snippet: 'Empty encrypted note',
              dateLabel: '',
            };
            const isRenaming = renamingNoteId === note.id;

            if (isRenaming) {
              return (
                <form
                  key={note.id}
                  onSubmit={commitRename}
                  className="flex items-center gap-1 rounded-2xl border border-primary bg-surface-container p-2.5"
                >
                  <input
                    type="text"
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setRenamingNoteId(null);
                        setRenameDraft('');
                      }
                    }}
                    placeholder="Untitled"
                    className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-on-surface outline-none select-text"
                  />
                  <button
                    type="submit"
                    aria-label="Save note title"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </form>
              );
            }

            return (
              <div
                key={note.id}
                data-note-id={note.id}
                role="button"
                tabIndex={0}
                aria-selected={highlighted}
                draggable={!isMultiSelectActive}
                onMouseDown={handleCardMouseDown}
                onDragStart={(e) => {
                  if (e.shiftKey || e.ctrlKey || e.metaKey || isMultiSelectActive) {
                    e.preventDefault();
                    return;
                  }
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('application/x-picortex-note', note.id);
                }}
                onClick={(e) => handleCardClick(e, note.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedNoteIds(new Set([note.id]));
                    setAnchorNoteId(note.id);
                    onSelectNote(note.id);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!selectedNoteIds.has(note.id)) {
                    setSelectedNoteIds(new Set([note.id]));
                    setAnchorNoteId(note.id);
                    onSelectNote(note.id);
                  }
                  setContextMenu({ x: e.clientX, y: e.clientY, note });
                }}
                className={`group flex w-full cursor-pointer flex-col gap-1.5 rounded-2xl border p-3 text-left transition-colors focus:outline-none select-none ${
                  highlighted
                    ? 'border-primary/60 bg-secondary-container/75 text-on-secondary-container shadow-2xs'
                    : 'border-transparent bg-surface-container-low/70 text-on-surface hover:border-outline-variant/50 hover:bg-surface-container'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <button
                      type="button"
                      draggable={false}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSingleInMultiSelect(note.id);
                      }}
                      title={isChecked ? 'Deselect note' : 'Select note for batch actions'}
                      aria-label={isChecked ? 'Deselect note' : 'Select note'}
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded transition-opacity ${
                        isMultiSelectActive || isChecked
                          ? 'opacity-100'
                          : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                      }`}
                    >
                      {isChecked && isMultiSelectActive ? (
                        <CheckSquare className="h-3.5 w-3.5 text-primary" />
                      ) : (
                        <Square className="h-3.5 w-3.5 text-on-surface-variant hover:text-primary" />
                      )}
                    </button>

                    <span
                      className={`line-clamp-1 text-sm font-semibold ${
                        note.title.trim() ? '' : 'italic opacity-65'
                      }`}
                    >
                      {note.title.trim() || 'Untitled'}
                    </span>
                  </div>

                  {note.pinned && (
                    <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-primary text-primary" />
                  )}
                </div>

                <p
                  className={`line-clamp-2 text-xs leading-relaxed ${
                    highlighted ? 'text-on-secondary-container/85' : 'text-on-surface-variant'
                  }`}
                >
                  {meta.snippet}
                </p>

                <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-on-surface-variant">
                  <div className="flex min-w-0 items-center gap-1 overflow-hidden">
                    <span className="truncate rounded-full bg-surface-container-highest/80 px-2 py-0.5 font-medium">
                      {normalizeNotebook(note.notebook).split('/').pop()}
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
                    {meta.words}w • {meta.dateLabel}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Right-Click Note Context Menu */}
      {contextMenu && (
        <div
          role="menu"
          aria-label="Note actions"
          style={{ top: menuTop, left: menuLeft }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-56 rounded-2xl border border-outline-variant/60 bg-surface-container-highest p-1.5 text-sm shadow-xl"
        >
          {isMultiSelectActive ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  handleBulkDelete();
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
              >
                <span className="flex items-center gap-2">
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete {selectedNoteIds.size} Notes
                </span>
                <kbd className="font-mono text-[10px] opacity-80">Del</kbd>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  clearMultiSelection();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-on-surface transition-colors hover:bg-surface-container"
              >
                <X className="h-3.5 w-3.5" />
                Clear Selection
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const target = contextMenu.note;
                  setContextMenu(null);
                  startRenaming(target);
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-on-surface transition-colors hover:bg-surface-container"
              >
                <span className="flex items-center gap-2">
                  <Pencil className="h-3.5 w-3.5" />
                  Rename Note
                </span>
                <kbd className="font-mono text-[10px] text-on-surface-variant">F2</kbd>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const id = contextMenu.note.id;
                  setContextMenu(null);
                  onTogglePinNote(id);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-on-surface transition-colors hover:bg-surface-container"
              >
                <Pin className="h-3.5 w-3.5" />
                {contextMenu.note.pinned ? 'Unpin Note' : 'Pin Note'}
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const id = contextMenu.note.id;
                  setContextMenu(null);
                  onDuplicateNote(id);
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-on-surface transition-colors hover:bg-surface-container"
              >
                <span className="flex items-center gap-2">
                  <Copy className="h-3.5 w-3.5" />
                  Duplicate Note
                </span>
                <kbd className="font-mono text-[10px] text-on-surface-variant">Ctrl+D</kbd>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const id = contextMenu.note.id;
                  setContextMenu(null);
                  onExportNoteMarkdown(id);
                }}
                className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-on-surface transition-colors hover:bg-surface-container"
              >
                <span className="flex items-center gap-2">
                  <Download className="h-3.5 w-3.5" />
                  Export Markdown (.md)
                </span>
                <kbd className="font-mono text-[10px] text-on-surface-variant">Ctrl+Shift+S</kbd>
              </button>

              <div className="my-1 border-t border-outline-variant/40" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const id = contextMenu.note.id;
                  setContextMenu(null);
                  onDeleteNote(id);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Note
              </button>
            </>
          )}
        </div>
      )}

      {/* Note Template Picker Modal (Ctrl+Shift+T) */}
      {templateModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create Note from Template"
          onClick={() => onSetTemplateModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-outline-variant/60 bg-surface-container-high p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-container text-on-primary-container">
                  <LayoutTemplate className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-on-surface">Insert Note Template</h3>
                  <p className="text-xs text-on-surface-variant">
                    Add any note to the{' '}
                    <code className="text-primary">{TEMPLATE_NOTEBOOK_NAME}</code> notebook or tag
                    it <code className="text-primary">#template</code>
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close template picker"
                onClick={() => onSetTemplateModalOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-highest"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
              {templates.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-outline-variant/60 px-4 py-8 text-center">
                  <p className="text-sm font-medium text-on-surface">No templates available</p>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    Create a note inside the{' '}
                    <code className="text-primary">{TEMPLATE_NOTEBOOK_NAME}</code> notebook to use
                    it as a template.
                  </p>
                </div>
              ) : (
                templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      onSetTemplateModalOpen(false);
                      onCreateNoteFromTemplate(tpl);
                    }}
                    className="flex w-full items-start justify-between gap-3 rounded-2xl border border-outline-variant/50 bg-surface p-3 text-left transition-colors hover:border-primary hover:bg-secondary-container/40"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-on-surface">
                          {tpl.name}
                        </span>
                        {tpl.source === 'vault' && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-primary-container px-2 py-0.5 text-[10px] font-semibold text-on-primary-container">
                            <Sparkles className="h-2.5 w-2.5" /> Vault
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-on-surface-variant">{tpl.description}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-surface-container px-2.5 py-1 text-xs font-semibold text-primary">
                      Use
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
