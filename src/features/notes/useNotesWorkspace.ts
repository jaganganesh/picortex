import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { serializeVaultItemToMarkdown } from '../../shared/lib/markdownCodec';
import {
  isNoteInTemplateNotebook,
  resolveTemplateTokens,
  TEMPLATE_NOTEBOOK_NAME,
  type NoteTemplate,
} from '../../shared/lib/noteTemplates';
import type { NoteItem, VaultItem } from '../../shared/types/vault';
import type { MarkdownEditorHandle } from './MarkdownEditor';
import { INBOX_NOTEBOOK_NAME, type NotesFilter } from './NotebooksSidebar';

export type EditorMode = 'edit' | 'split' | 'preview';

const EXTRA_NOTEBOOKS_KEY = 'picortex_extra_notebooks';

export function normalizeNotebook(nb?: string): string {
  const clean = nb?.trim();
  if (!clean || clean === 'General') return INBOX_NOTEBOOK_NAME;
  return clean;
}

function generateNoteId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `note_${Date.now()}_${hex}`;
}

function noteMatchesFilter(note: NoteItem, filter: NotesFilter): boolean {
  const noteNb = normalizeNotebook(note.notebook);

  if (filter.kind === 'all') {
    return !isNoteInTemplateNotebook(noteNb);
  }
  if (filter.kind === 'pinned') {
    return Boolean(note.pinned);
  }
  if (filter.kind === 'notebook') {
    return noteNb === filter.notebook || noteNb.startsWith(`${filter.notebook}/`);
  }
  if (filter.kind === 'tag') {
    return note.tags.includes(filter.tag);
  }
  return true;
}

interface UseNotesWorkspaceParams {
  notes: NoteItem[];
  selectedNoteId: string | null;
  focusTitleOnMountId?: string | null;
  onClearFocusTitle?: () => void;
  onSelectNoteId: (id: string | null) => void;
  onUpsertNote: (note: NoteItem) => void;
  onDeleteNote: (item: Pick<VaultItem, 'id' | 'kind'>) => Promise<void>;
}

export function useNotesWorkspace({
  notes,
  selectedNoteId,
  focusTitleOnMountId,
  onClearFocusTitle,
  onSelectNoteId,
  onUpsertNote,
  onDeleteNote,
}: UseNotesWorkspaceParams) {
  const [filter, setFilterState] = useState<NotesFilter>({ kind: 'all' });
  const [extraNotebooks, setExtraNotebooks] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(EXTRA_NOTEBOOKS_KEY) ?? '[]');
      const list = Array.isArray(saved)
        ? saved.filter((x): x is string => typeof x === 'string' && x !== 'General')
        : [];
      return Array.from(new Set([INBOX_NOTEBOOK_NAME, TEMPLATE_NOTEBOOK_NAME, ...list]));
    } catch {
      return [INBOX_NOTEBOOK_NAME, TEMPLATE_NOTEBOOK_NAME];
    }
  });
  const [editorMode, setEditorMode] = useState<EditorMode>('edit');
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [exportBanner, setExportBanner] = useState<string | null>(null);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const editorRef = useRef<MarkdownEditorHandle | null>(null);
  const pendingFocusTitleIdRef = useRef<string | null>(null);

  const visibleNotesForFilter = useMemo(
    () =>
      notes
        .filter((n) => noteMatchesFilter(n, filter))
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.updatedAt.localeCompare(a.updatedAt);
        }),
    [notes, filter],
  );

  // Only treat a note as active if it belongs to the current view; otherwise keep editor blank
  const activeNote = useMemo(() => {
    if (!selectedNoteId) return null;
    return visibleNotesForFilter.find((n) => n.id === selectedNoteId) ?? null;
  }, [visibleNotesForFilter, selectedNoteId]);

  // Synchronous ref prevents stale-closure overwrites during rapid typing + toolbar clicks
  const activeNoteRef = useRef<NoteItem | null>(activeNote);
  activeNoteRef.current = activeNote;

  useEffect(() => {
    localStorage.setItem(EXTRA_NOTEBOOKS_KEY, JSON.stringify(extraNotebooks));
  }, [extraNotebooks]);

  // Keep selectedNoteId synchronized with visibleNotesForFilter (auto-select first visible note, or null if empty)
  useEffect(() => {
    if (visibleNotesForFilter.length === 0) {
      if (selectedNoteId !== null) {
        onSelectNoteId(null);
      }
      return;
    }

    const stillVisible =
      selectedNoteId !== null && visibleNotesForFilter.some((n) => n.id === selectedNoteId);

    if (!stillVisible) {
      onSelectNoteId(visibleNotesForFilter[0].id);
    }
  }, [visibleNotesForFilter, selectedNoteId, onSelectNoteId]);

  const setFilter = useCallback(
    (nextFilter: NotesFilter) => {
      setFilterState(nextFilter);
      const matching = notes
        .filter((n) => noteMatchesFilter(n, nextFilter))
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.updatedAt.localeCompare(a.updatedAt);
        });
      onSelectNoteId(matching[0]?.id ?? null);
    },
    [notes, onSelectNoteId],
  );

  // Joplin-style title-first focus on newly created notes
  useEffect(() => {
    if (!activeNote) return;

    const shouldFocusInternal = pendingFocusTitleIdRef.current === activeNote.id;
    const shouldFocusExternal = focusTitleOnMountId === activeNote.id;

    if (shouldFocusInternal || shouldFocusExternal) {
      pendingFocusTitleIdRef.current = null;
      onClearFocusTitle?.();

      const timer = window.setTimeout(() => {
        titleInputRef.current?.focus();
        titleInputRef.current?.select();
      }, 20);

      return () => window.clearTimeout(timer);
    }
  }, [activeNote, focusTitleOnMountId, onClearFocusTitle]);

  const allNotebooks = useMemo(() => {
    const set = new Set<string>([
      INBOX_NOTEBOOK_NAME,
      TEMPLATE_NOTEBOOK_NAME,
      ...extraNotebooks.filter((nb) => nb !== 'General'),
    ]);
    for (const n of notes) {
      set.add(normalizeNotebook(n.notebook));
    }
    return Array.from(set).sort((a, b) => {
      if (a === INBOX_NOTEBOOK_NAME) return -1;
      if (b === INBOX_NOTEBOOK_NAME) return 1;
      if (a === TEMPLATE_NOTEBOOK_NAME) return 1;
      if (b === TEMPLATE_NOTEBOOK_NAME) return -1;
      return a.localeCompare(b);
    });
  }, [notes, extraNotebooks]);

  const allVaultTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      for (const t of n.tags) {
        if (t.trim()) set.add(t.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [notes]);

  const handleCreateNote = useCallback(() => {
    const now = new Date().toISOString();
    const targetNotebook = filter.kind === 'notebook' ? filter.notebook : INBOX_NOTEBOOK_NAME;
    const initialTags = filter.kind === 'tag' ? [filter.tag] : [];
    const newId = generateNoteId();

    const newNote: NoteItem = {
      id: newId,
      kind: 'note',
      title: '',
      content: '',
      notebook: targetNotebook,
      tags: initialTags,
      pinned: filter.kind === 'pinned',
      createdAt: now,
      updatedAt: now,
    };

    pendingFocusTitleIdRef.current = newId;
    onUpsertNote(newNote);
    onSelectNoteId(newId);
  }, [filter, onUpsertNote, onSelectNoteId]);

  const handleCreateNoteFromTemplate = useCallback(
    (template: NoteTemplate) => {
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const targetNotebook =
        filter.kind === 'notebook' && !isNoteInTemplateNotebook(filter.notebook)
          ? filter.notebook
          : INBOX_NOTEBOOK_NAME;
      const mergedTags = Array.from(
        new Set([...(filter.kind === 'tag' ? [filter.tag] : []), ...template.tags]),
      );
      const newId = generateNoteId();

      const newNote: NoteItem = {
        id: newId,
        kind: 'note',
        title: resolveTemplateTokens(template.defaultTitle, nowDate),
        content: resolveTemplateTokens(template.content, nowDate),
        notebook: targetNotebook,
        tags: mergedTags,
        pinned: filter.kind === 'pinned',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (filter.kind === 'notebook' && isNoteInTemplateNotebook(filter.notebook)) {
        setFilterState({ kind: 'notebook', notebook: INBOX_NOTEBOOK_NAME });
      }

      pendingFocusTitleIdRef.current = newId;
      onUpsertNote(newNote);
      onSelectNoteId(newId);
    },
    [filter, onUpsertNote, onSelectNoteId],
  );

  const handleDuplicateNote = useCallback(
    (noteId: string) => {
      const source = notes.find((n) => n.id === noteId);
      if (!source) return;
      const now = new Date().toISOString();
      const newId = generateNoteId();
      const baseTitle = source.title.trim() || 'Untitled';

      const copy: NoteItem = {
        ...source,
        id: newId,
        title: `${baseTitle} (Copy)`,
        createdAt: now,
        updatedAt: now,
      };

      onUpsertNote(copy);
      onSelectNoteId(newId);
    },
    [notes, onUpsertNote, onSelectNoteId],
  );

  const handleExportNoteMarkdown = useCallback(
    (noteId: string) => {
      const target = notes.find((n) => n.id === noteId);
      if (!target) return;

      const markdown = serializeVaultItemToMarkdown(target);
      const safeName = (target.title.trim() || 'untitled')
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-+|-+$/g, '');

      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeName || 'note'}.md`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setExportBanner(`Exported ${safeName || 'note'}.md`);
      setTimeout(() => setExportBanner(null), 2800);
    },
    [notes],
  );

  const handleDeleteNoteById = useCallback(
    async (noteId: string) => {
      if (selectedNoteId === noteId) {
        const remaining = visibleNotesForFilter.filter((n) => n.id !== noteId);
        onSelectNoteId(remaining[0]?.id ?? null);
      }
      await onDeleteNote({ id: noteId, kind: 'note' });
    },
    [visibleNotesForFilter, selectedNoteId, onSelectNoteId, onDeleteNote],
  );

  const handleDeleteNotesBatch = useCallback(
    async (noteIds: string[]) => {
      if (noteIds.length === 0) return;
      const toDelete = new Set(noteIds);
      if (selectedNoteId && toDelete.has(selectedNoteId)) {
        const remaining = visibleNotesForFilter.filter((n) => !toDelete.has(n.id));
        onSelectNoteId(remaining[0]?.id ?? null);
      }
      await Promise.all(noteIds.map((id) => onDeleteNote({ id, kind: 'note' })));
    },
    [visibleNotesForFilter, selectedNoteId, onSelectNoteId, onDeleteNote],
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();

      if (key === 'e' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        setEditorMode((prev) => (prev === 'preview' ? 'edit' : 'preview'));
        return;
      }

      if ((e.code === 'Backslash' || e.key === '\\' || e.key === '|') && e.shiftKey && !e.altKey) {
        e.preventDefault();
        setEditorMode((prev) => (prev === 'split' ? 'edit' : 'split'));
        return;
      }

      if (key === 'n' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        handleCreateNote();
        return;
      }

      if (key === 't' && e.shiftKey && !e.altKey) {
        e.preventDefault();
        setTemplateModalOpen(true);
        return;
      }

      if (key === 's' && e.shiftKey && !e.altKey && activeNoteRef.current) {
        e.preventDefault();
        handleExportNoteMarkdown(activeNoteRef.current.id);
        return;
      }

      if (key === 'f' && !e.shiftKey && !e.altKey && activeNoteRef.current) {
        e.preventDefault();
        if (editorMode === 'preview') {
          setEditorMode('edit');
          requestAnimationFrame(() => editorRef.current?.openFindBar());
        } else {
          editorRef.current?.openFindBar();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editorMode, handleCreateNote, handleExportNoteMarkdown]);

  const handleUpdateActiveNote = useCallback(
    (patch: Partial<NoteItem>) => {
      const current = activeNoteRef.current;
      if (!current) return;
      const updated: NoteItem = {
        ...current,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      activeNoteRef.current = updated;
      onUpsertNote(updated);
    },
    [onUpsertNote],
  );

  const handleCreateNotebook = useCallback((name: string) => {
    setExtraNotebooks((prev) => (prev.includes(name) ? prev : [...prev, name]));
  }, []);

  const handleRenameNotebook = useCallback(
    (oldPath: string, newPath: string) => {
      if (!newPath || oldPath === newPath) return;

      const remapPath = (path: string): string => {
        if (path === oldPath) return newPath;
        if (path.startsWith(`${oldPath}/`)) {
          return `${newPath}${path.slice(oldPath.length)}`;
        }
        return path;
      };

      setExtraNotebooks((prev) => Array.from(new Set(prev.map(remapPath))));

      for (const note of notes) {
        const nb = normalizeNotebook(note.notebook);
        const remapped = remapPath(nb);
        if (remapped !== nb) {
          onUpsertNote({
            ...note,
            notebook: remapped,
            updatedAt: new Date().toISOString(),
          });
        }
      }

      if (filter.kind === 'notebook') {
        const remappedFilter = remapPath(filter.notebook);
        if (remappedFilter !== filter.notebook) {
          setFilterState({ kind: 'notebook', notebook: remappedFilter });
        }
      }
    },
    [notes, filter, onUpsertNote],
  );

  const handleDeleteNotebook = useCallback(
    (folderPath: string, deleteNotes: boolean) => {
      if (folderPath === INBOX_NOTEBOOK_NAME || folderPath === TEMPLATE_NOTEBOOK_NAME) return;
      const isAffected = (path: string) => path === folderPath || path.startsWith(`${folderPath}/`);

      setExtraNotebooks((prev) => prev.filter((p) => !isAffected(p)));

      for (const note of notes) {
        const nb = normalizeNotebook(note.notebook);
        if (isAffected(nb)) {
          if (deleteNotes) {
            void handleDeleteNoteById(note.id);
          } else {
            onUpsertNote({
              ...note,
              notebook: INBOX_NOTEBOOK_NAME,
              updatedAt: new Date().toISOString(),
            });
          }
        }
      }

      if (filter.kind === 'notebook' && isAffected(filter.notebook)) {
        setFilter({ kind: 'all' });
      }
    },
    [notes, filter, handleDeleteNoteById, onUpsertNote, setFilter],
  );

  const handleMoveNoteToNotebook = useCallback(
    (noteId: string, targetNotebook: string) => {
      const target = notes.find((n) => n.id === noteId);
      if (!target || normalizeNotebook(target.notebook) === targetNotebook) return;
      onUpsertNote({
        ...target,
        notebook: targetNotebook,
        updatedAt: new Date().toISOString(),
      });
    },
    [notes, onUpsertNote],
  );

  const handleRenameNoteById = useCallback(
    (noteId: string, newTitle: string) => {
      const target = notes.find((n) => n.id === noteId);
      if (!target) return;
      onUpsertNote({
        ...target,
        title: newTitle,
        updatedAt: new Date().toISOString(),
      });
    },
    [notes, onUpsertNote],
  );

  const handleTogglePinById = useCallback(
    (noteId: string) => {
      const target = notes.find((n) => n.id === noteId);
      if (!target) return;
      onUpsertNote({
        ...target,
        pinned: !target.pinned,
        updatedAt: new Date().toISOString(),
      });
    },
    [notes, onUpsertNote],
  );

  const handleToggleTaskLine = useCallback(
    (lineIndex: number) => {
      const current = activeNoteRef.current;
      if (!current) return;
      const lines = current.content.split(/\r?\n/);
      const targetLine = lines[lineIndex];
      if (!targetLine) return;

      lines[lineIndex] = targetLine.replace(
        /^(\s*[-*]\s+\[)([ xX])(\]\s+)/,
        (_, open, mark, close) => `${open}${mark === ' ' ? 'x' : ' '}${close}`,
      );

      handleUpdateActiveNote({ content: lines.join('\n') });
    },
    [handleUpdateActiveNote],
  );

  const handleOpenWikilink = useCallback(
    (targetTitle: string) => {
      const normalized = targetTitle.trim().toLowerCase();
      const existing = notes.find((n) => n.title.trim().toLowerCase() === normalized);
      if (existing) {
        if (isNoteInTemplateNotebook(existing.notebook)) {
          setFilterState({ kind: 'notebook', notebook: normalizeNotebook(existing.notebook) });
        }
        onSelectNoteId(existing.id);
        return;
      }

      const now = new Date().toISOString();
      const newId = generateNoteId();
      const newNote: NoteItem = {
        id: newId,
        kind: 'note',
        title: targetTitle.trim(),
        content: '',
        notebook: normalizeNotebook(activeNoteRef.current?.notebook),
        tags: [],
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      onUpsertNote(newNote);
      onSelectNoteId(newNote.id);
    },
    [notes, onUpsertNote, onSelectNoteId],
  );

  return {
    filter,
    setFilter,
    extraNotebooks,
    editorMode,
    setEditorMode,
    templateModalOpen,
    setTemplateModalOpen,
    exportBanner,
    titleInputRef,
    editorRef,
    activeNote,
    allNotebooks,
    allVaultTags,
    handleCreateNote,
    handleCreateNoteFromTemplate,
    handleDuplicateNote,
    handleExportNoteMarkdown,
    handleDeleteNoteById,
    handleDeleteNotesBatch,
    handleUpdateActiveNote,
    handleCreateNotebook,
    handleRenameNotebook,
    handleDeleteNotebook,
    handleMoveNoteToNotebook,
    handleRenameNoteById,
    handleTogglePinById,
    handleToggleTaskLine,
    handleOpenWikilink,
  };
}
