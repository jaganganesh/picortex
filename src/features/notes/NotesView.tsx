import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Check,
  CheckSquare,
  Code,
  Columns2,
  Eye,
  FilePlus2,
  FolderClosed,
  Hash,
  Heading2,
  Italic,
  Link2,
  List,
  PenLine,
  Pin,
  Plus,
  Quote,
  Trash2,
} from 'lucide-react';
import { countWords } from '../../shared/lib/markdownCodec';
import { findNoteByWikiTarget } from '../../shared/lib/wikilinks';
import type { NoteItem, VaultItem } from '../../shared/types/vault';
import { MarkdownPreview } from './MarkdownPreview';
import { NoteBacklinks } from './NoteBacklinks';
import { NotebooksSidebar, type NotesFilter } from './NotebooksSidebar';
import { NotesListPane } from './NotesListPane';

type EditorMode = 'edit' | 'split' | 'preview';

interface NotesViewProps {
  notes: NoteItem[];
  selectedNoteId: string | null;
  onSelectNoteId: (noteId: string | null) => void;
  onUpsertNote: (note: NoteItem) => void;
  onDeleteNote: (item: Pick<VaultItem, 'id' | 'kind'>) => Promise<void>;
}

export function NotesView({
  notes,
  selectedNoteId,
  onSelectNoteId,
  onUpsertNote,
  onDeleteNote,
}: NotesViewProps): React.ReactElement {
  const [filter, setFilter] = useState<NotesFilter>({ kind: 'all' });
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [extraNotebooks, setExtraNotebooks] = useState<string[]>(['General']);
  const [editorMode, setEditorMode] = useState<EditorMode>('split');
  const [tagDraft, setTagDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeNote = useMemo(() => {
    if (notes.length === 0) return null;
    if (selectedNoteId) {
      const found = notes.find((n) => n.id === selectedNoteId);
      if (found) return found;
    }
    return notes[0];
  }, [notes, selectedNoteId]);

  useEffect(() => {
    if (!selectedNoteId && notes.length > 0) {
      onSelectNoteId(notes[0].id);
    }
  }, [selectedNoteId, notes, onSelectNoteId]);

  useEffect(() => {
    setConfirmDeleteId(null);
    setTagDraft('');
  }, [activeNote?.id]);

  const allNotebookNames = useMemo(() => {
    const set = new Set<string>(['General', ...extraNotebooks]);
    for (const n of notes) {
      if (n.notebook?.trim()) set.add(n.notebook.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [notes, extraNotebooks]);

  // Collect all unique tags across the vault for 1-click toggle pills
  const allVaultTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      for (const raw of n.tags) {
        const cleaned = raw.trim().toLowerCase();
        if (cleaned) set.add(cleaned);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [notes]);

  const handleToggleTagFilter = useCallback((tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  }, []);

  const handleRenameNotebook = useCallback(
    (oldName: string, newName: string) => {
      const trimmedNew = newName.trim();
      if (!trimmedNew || trimmedNew === oldName || oldName === 'General') return;

      setExtraNotebooks((prev) => {
        const withoutOld = prev.filter((nb) => nb !== oldName);
        return withoutOld.includes(trimmedNew) ? withoutOld : [...withoutOld, trimmedNew];
      });

      for (const note of notes) {
        if ((note.notebook || 'General') === oldName) {
          onUpsertNote({ ...note, notebook: trimmedNew });
        }
      }

      setFilter((prev) =>
        prev.kind === 'notebook' && prev.notebook === oldName
          ? { kind: 'notebook', notebook: trimmedNew }
          : prev,
      );
    },
    [notes, onUpsertNote],
  );

  const handleDeleteNotebook = useCallback(
    async (name: string, deleteNotesInside: boolean) => {
      if (name === 'General') return;

      setExtraNotebooks((prev) => prev.filter((nb) => nb !== name));

      const affectedNotes = notes.filter((n) => (n.notebook || 'General') === name);

      if (deleteNotesInside) {
        const affectedIds = new Set(affectedNotes.map((n) => n.id));
        for (const note of affectedNotes) {
          await onDeleteNote({ id: note.id, kind: 'note' });
        }
        if (activeNote && affectedIds.has(activeNote.id)) {
          const remaining = notes.find((n) => !affectedIds.has(n.id));
          onSelectNoteId(remaining?.id ?? null);
        }
      } else {
        for (const note of affectedNotes) {
          onUpsertNote({ ...note, notebook: 'General' });
        }
      }

      setFilter((prev) =>
        prev.kind === 'notebook' && prev.notebook === name ? { kind: 'all' } : prev,
      );
    },
    [notes, activeNote, onDeleteNote, onUpsertNote, onSelectNoteId],
  );

  const handleCreateNote = useCallback(
    (customTitle?: string) => {
      const now = new Date().toISOString();
      const id = crypto.randomUUID().slice(0, 8);
      const targetNotebook =
        filter.kind === 'notebook' ? filter.notebook : activeNote?.notebook || 'General';
      const initialTags = [...selectedTags];
      const title = customTitle?.trim() || `Untitled Note ${notes.length + 1}`;

      const created: NoteItem = {
        id,
        kind: 'note',
        title,
        notebook: targetNotebook,
        tags: initialTags,
        pinned: filter.kind === 'pinned',
        createdAt: now,
        updatedAt: now,
        content: `# ${title}\n\n`,
      };

      onUpsertNote(created);
      onSelectNoteId(created.id);
      if (editorMode === 'preview') {
        setEditorMode('split');
      }
      window.setTimeout(() => textareaRef.current?.focus(), 20);
    },
    [
      filter,
      selectedTags,
      activeNote?.notebook,
      notes.length,
      onUpsertNote,
      onSelectNoteId,
      editorMode,
    ],
  );

  const handleRenameNote = useCallback(
    (note: NoteItem, newTitle: string) => {
      const trimmed = newTitle.trim();
      if (!trimmed || trimmed === note.title) return;
      onUpsertNote({ ...note, title: trimmed });
    },
    [onUpsertNote],
  );

  const handleTogglePinNote = useCallback(
    (note: NoteItem) => {
      onUpsertNote({ ...note, pinned: !note.pinned });
    },
    [onUpsertNote],
  );

  const handleDeleteNoteFromList = useCallback(
    async (note: NoteItem) => {
      const remaining = notes.filter((n) => n.id !== note.id);
      await onDeleteNote({ id: note.id, kind: 'note' });
      if (activeNote?.id === note.id) {
        onSelectNoteId(remaining[0]?.id ?? null);
      }
    },
    [notes, activeNote?.id, onDeleteNote, onSelectNoteId],
  );

  const handleOpenWikiTarget = useCallback(
    (targetTitle: string) => {
      const existing = findNoteByWikiTarget(notes, targetTitle);
      if (existing) {
        setFilter({ kind: 'all' });
        setSelectedTags([]);
        onSelectNoteId(existing.id);
        return;
      }
      setFilter({ kind: 'all' });
      setSelectedTags([]);
      handleCreateNote(targetTitle);
    },
    [notes, onSelectNoteId, handleCreateNote],
  );

  const applyWrapSyntax = useCallback(
    (prefix: string, suffix = prefix, placeholder = 'text') => {
      if (!activeNote || !textareaRef.current) return;
      const el = textareaRef.current;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const selected = activeNote.content.slice(start, end) || placeholder;
      const nextContent =
        activeNote.content.slice(0, start) +
        prefix +
        selected +
        suffix +
        activeNote.content.slice(end);

      onUpsertNote({ ...activeNote, content: nextContent });

      window.requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
      });
    },
    [activeNote, onUpsertNote],
  );

  const applyLinePrefix = useCallback(
    (linePrefix: string) => {
      if (!activeNote || !textareaRef.current) return;
      const el = textareaRef.current;
      const start = el.selectionStart;
      const lineStart = activeNote.content.lastIndexOf('\n', start - 1) + 1;
      const nextContent =
        activeNote.content.slice(0, lineStart) + linePrefix + activeNote.content.slice(lineStart);

      onUpsertNote({ ...activeNote, content: nextContent });

      window.requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + linePrefix.length, start + linePrefix.length);
      });
    },
    [activeNote, onUpsertNote],
  );

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;

    if (e.key.toLowerCase() === 'b') {
      e.preventDefault();
      applyWrapSyntax('**', '**', 'bold text');
    } else if (e.key.toLowerCase() === 'i') {
      e.preventDefault();
      applyWrapSyntax('*', '*', 'italic text');
    }
  };

  const handleToggleTaskLine = useCallback(
    (lineIndex: number) => {
      if (!activeNote) return;
      const lines = activeNote.content.split(/\r?\n/);
      const targetLine = lines[lineIndex];
      if (!targetLine) return;

      lines[lineIndex] = targetLine.replace(
        /^(\s*[-*]\s+\[)([ xX])(\]\s+)/,
        (_, open, mark, close) => `${open}${mark === ' ' ? 'x' : ' '}${close}`,
      );

      onUpsertNote({ ...activeNote, content: lines.join('\n') });
    },
    [activeNote, onUpsertNote],
  );

  // Toggle any tag on/off for the active note with a single click
  const handleToggleNoteTag = useCallback(
    (tag: string) => {
      if (!activeNote) return;
      const normalized = tag.trim().toLowerCase();
      if (!normalized) return;

      const exists = activeNote.tags.includes(normalized);
      const nextTags = exists
        ? activeNote.tags.filter((t) => t !== normalized)
        : [...activeNote.tags, normalized];

      onUpsertNote({
        ...activeNote,
        tags: nextTags,
      });
    },
    [activeNote, onUpsertNote],
  );

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNote) return;
    const cleaned = tagDraft.trim().replace(/^#/, '').toLowerCase();
    if (!cleaned) {
      setTagDraft('');
      return;
    }
    if (!activeNote.tags.includes(cleaned)) {
      onUpsertNote({
        ...activeNote,
        tags: [...activeNote.tags, cleaned],
      });
    }
    setTagDraft('');
  };

  const handleConfirmDelete = async () => {
    if (!activeNote) return;
    const deletingId = activeNote.id;
    const remaining = notes.filter((n) => n.id !== deletingId);
    await onDeleteNote({ id: deletingId, kind: 'note' });
    setConfirmDeleteId(null);
    onSelectNoteId(remaining[0]?.id ?? null);
  };

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden bg-surface-container-lowest">
      {/* Pane 1: Notebooks & Toggleable Tags Sidebar */}
      <NotebooksSidebar
        notes={notes}
        extraNotebooks={extraNotebooks}
        filter={filter}
        selectedTags={selectedTags}
        onSelectFilter={setFilter}
        onToggleTagFilter={handleToggleTagFilter}
        onClearTagFilters={() => setSelectedTags([])}
        onCreateNotebook={(nb) =>
          setExtraNotebooks((prev) => (prev.includes(nb) ? prev : [...prev, nb]))
        }
        onRenameNotebook={handleRenameNotebook}
        onDeleteNotebook={handleDeleteNotebook}
      />

      {/* Pane 2: Filterable Notes List with Right-Click & F2/Enter Rename */}
      <NotesListPane
        notes={notes}
        activeNoteId={activeNote?.id ?? null}
        filter={filter}
        selectedTags={selectedTags}
        onSelectNote={(id) => onSelectNoteId(id)}
        onCreateNote={() => handleCreateNote()}
        onRenameNote={handleRenameNote}
        onTogglePinNote={handleTogglePinNote}
        onDeleteNote={handleDeleteNoteFromList}
      />

      {/* Pane 3: Markdown Editor / Split / Preview + Backlinks */}
      <div className="flex min-w-0 flex-1 flex-col bg-surface">
        {!activeNote ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-3xl bg-primary-container text-on-primary-container">
              <FilePlus2 className="h-6 w-6" />
            </div>
            <h2 className="text-sm font-semibold text-on-surface">Your Encrypted Knowledge Base</h2>
            <p className="mt-1 max-w-sm text-xs text-on-surface-variant">
              Every note is stored as its own atomic AES-256-GCM file and linked together with{' '}
              <span className="font-mono">[[wikilinks]]</span>.
            </p>
            <button
              type="button"
              onClick={() => handleCreateNote()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-on-primary shadow-xs transition hover:opacity-95"
            >
              <Plus className="h-4 w-4" />
              Create First Encrypted Note
            </button>
          </div>
        ) : (
          <>
            {/* Editor Header: Title, Mode Switcher, Pin & Delete */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/40 px-4 py-2.5">
              <input
                type="text"
                value={activeNote.title}
                onChange={(e) => onUpsertNote({ ...activeNote, title: e.target.value })}
                placeholder="Note title..."
                className="min-w-[180px] flex-1 bg-transparent text-base font-bold tracking-tight text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none"
              />

              <div className="flex items-center gap-2">
                {/* M3 Segmented Control: Edit | Split | Preview */}
                <div
                  role="group"
                  aria-label="Editor View Mode"
                  className="inline-flex rounded-full border border-outline-variant/60 bg-surface-container-low p-0.5 text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => setEditorMode('edit')}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
                      editorMode === 'edit'
                        ? 'bg-secondary-container text-on-secondary-container font-semibold'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <PenLine className="h-3 w-3" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorMode('split')}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
                      editorMode === 'split'
                        ? 'bg-secondary-container text-on-secondary-container font-semibold'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <Columns2 className="h-3 w-3" />
                    Split
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorMode('preview')}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
                      editorMode === 'preview'
                        ? 'bg-secondary-container text-on-secondary-container font-semibold'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <Eye className="h-3 w-3" />
                    Preview
                  </button>
                </div>

                {/* Pin Toggle */}
                <button
                  type="button"
                  onClick={() => handleTogglePinNote(activeNote)}
                  title={activeNote.pinned ? 'Unpin note' : 'Pin note to top'}
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                    activeNote.pinned
                      ? 'bg-primary-container text-on-primary-container'
                      : 'text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface'
                  }`}
                >
                  <Pin className={`h-3.5 w-3.5 ${activeNote.pinned ? 'fill-current' : ''}`} />
                </button>

                {/* Delete Note (2-step confirmation) */}
                {confirmDeleteId === activeNote.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleConfirmDelete()}
                      className="rounded-full bg-error px-2.5 py-1 text-[11px] font-semibold text-on-error transition hover:opacity-90"
                    >
                      Delete File
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-full bg-surface-container px-2 py-1 text-[11px] text-on-surface-variant"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeNote.id)}
                    title="Delete encrypted note file"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-error-container/70 hover:text-error"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Metadata Bar: Notebook Picker + One-Click Toggleable Tag Pills */}
            <div className="flex flex-wrap items-center gap-2 border-b border-outline-variant/30 bg-surface-container-low/50 px-4 py-1.5 text-[11px]">
              <label className="inline-flex items-center gap-1.5 text-on-surface-variant">
                <FolderClosed className="h-3.5 w-3.5 text-primary" />
                <select
                  aria-label="Note Notebook"
                  value={activeNote.notebook || 'General'}
                  onChange={(e) => onUpsertNote({ ...activeNote, notebook: e.target.value })}
                  className="rounded-lg bg-surface-container px-2 py-0.5 font-medium text-on-surface outline-none focus:ring-1 focus:ring-primary"
                >
                  {allNotebookNames.map((nb) => (
                    <option key={nb} value={nb}>
                      {nb}
                    </option>
                  ))}
                </select>
              </label>

              <span className="text-outline-variant">•</span>

              {/* Toggleable Tag Chips (Click any vault tag to toggle it on/off for this note) */}
              <div className="flex flex-wrap items-center gap-1">
                {allVaultTags.map((tag) => {
                  const isAssigned = activeNote.tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={isAssigned}
                      onClick={() => handleToggleNoteTag(tag)}
                      title={isAssigned ? `Click to remove #${tag}` : `Click to apply #${tag}`}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] transition ${
                        isAssigned
                          ? 'bg-primary font-semibold text-on-primary shadow-2xs'
                          : 'border border-outline-variant/60 bg-surface text-on-surface-variant hover:border-primary/50 hover:text-on-surface'
                      }`}
                    >
                      {isAssigned ? (
                        <Check className="h-2.5 w-2.5" />
                      ) : (
                        <Hash className="h-2.5 w-2.5 opacity-70" />
                      )}
                      <span>{tag}</span>
                    </button>
                  );
                })}

                <form onSubmit={handleAddTag} className="inline-flex items-center">
                  <input
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    placeholder="+ new tag"
                    className="w-16 rounded-full bg-transparent px-2 py-0.5 text-[11px] text-on-surface placeholder:text-on-surface-variant/65 focus:w-24 focus:bg-surface-container focus:outline-none"
                  />
                </form>
              </div>

              <span className="ml-auto font-mono text-[10px] text-on-surface-variant">
                {countWords(activeNote.content)} words • notes/note_{activeNote.id}.md.enc.json
              </span>
            </div>

            {/* Markdown Formatting Toolbar (visible in Edit & Split modes) */}
            {editorMode !== 'preview' && (
              <div className="flex items-center gap-1 border-b border-outline-variant/30 bg-surface px-4 py-1 text-on-surface-variant">
                <button
                  type="button"
                  onClick={() => applyLinePrefix('## ')}
                  title="Heading 2"
                  className="rounded-lg p-1.5 transition hover:bg-surface-container hover:text-on-surface"
                >
                  <Heading2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyWrapSyntax('**', '**', 'bold')}
                  title="Bold (Ctrl+B)"
                  className="rounded-lg p-1.5 transition hover:bg-surface-container hover:text-on-surface"
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyWrapSyntax('*', '*', 'italic')}
                  title="Italic (Ctrl+I)"
                  className="rounded-lg p-1.5 transition hover:bg-surface-container hover:text-on-surface"
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyWrapSyntax('`', '`', 'code')}
                  title="Inline Code"
                  className="rounded-lg p-1.5 transition hover:bg-surface-container hover:text-on-surface"
                >
                  <Code className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyWrapSyntax('[[', ']]', 'Linked Note')}
                  title="Insert [[Wikilink]]"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-primary transition hover:bg-primary-container/50"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>[[Link]]</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyLinePrefix('- ')}
                  title="Bullet List"
                  className="rounded-lg p-1.5 transition hover:bg-surface-container hover:text-on-surface"
                >
                  <List className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyLinePrefix('- [ ] ')}
                  title="Task Checklist"
                  className="rounded-lg p-1.5 transition hover:bg-surface-container hover:text-on-surface"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyLinePrefix('> ')}
                  title="Blockquote"
                  className="rounded-lg p-1.5 transition hover:bg-surface-container hover:text-on-surface"
                >
                  <Quote className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Main Split / Edit / Preview Canvas */}
            <div className="flex min-h-0 flex-1 overflow-hidden">
              {editorMode !== 'preview' && (
                <textarea
                  ref={textareaRef}
                  value={activeNote.content}
                  onChange={(e) => onUpsertNote({ ...activeNote, content: e.target.value })}
                  onKeyDown={handleEditorKeyDown}
                  placeholder="Write encrypted Markdown... Use [[Note Title]] to connect ideas."
                  spellCheck={false}
                  className={`h-full min-h-0 flex-1 resize-none bg-surface p-5 font-mono text-xs leading-relaxed text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none ${
                    editorMode === 'split' ? 'border-r border-outline-variant/40' : ''
                  }`}
                />
              )}

              {editorMode !== 'edit' && (
                <div className="h-full min-h-0 flex-1 overflow-y-auto bg-surface-container-lowest/60 p-5">
                  <MarkdownPreview
                    markdown={activeNote.content}
                    allNotes={notes}
                    onOpenWikiTarget={handleOpenWikiTarget}
                    onToggleTaskLine={handleToggleTaskLine}
                  />
                </div>
              )}
            </div>

            {/* Collapsible Bi-Directional Backlinks & Outgoing Links */}
            <NoteBacklinks
              activeNote={activeNote}
              allNotes={notes}
              onSelectNote={(id) => onSelectNoteId(id)}
              onOpenWikiTarget={handleOpenWikiTarget}
            />
          </>
        )}
      </div>
    </div>
  );
}
