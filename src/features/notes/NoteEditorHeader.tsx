import React, { useState } from 'react';
import {
  Columns2,
  Copy,
  Download,
  Edit3,
  Eye,
  FolderOpen,
  Hash,
  Pin,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { NoteItem } from '../../shared/types/vault';
import type { MarkdownEditorHandle } from './MarkdownEditor';
import { normalizeNotebook, type EditorMode } from './useNotesWorkspace';

interface NoteEditorHeaderProps {
  activeNote: NoteItem;
  editorMode: EditorMode;
  onChangeEditorMode: (mode: EditorMode) => void;
  allNotebooks: string[];
  allVaultTags: string[];
  titleInputRef: React.RefObject<HTMLInputElement | null>;
  editorRef: React.RefObject<MarkdownEditorHandle | null>;
  onUpdateNote: (patch: Partial<NoteItem>) => void;
  onDuplicateNote: (noteId: string) => void;
  onExportNoteMarkdown: (noteId: string) => void;
  onDeleteNote: (noteId: string) => Promise<void>;
}

export function NoteEditorHeader({
  activeNote,
  editorMode,
  onChangeEditorMode,
  allNotebooks,
  allVaultTags,
  titleInputRef,
  editorRef,
  onUpdateNote,
  onDuplicateNote,
  onExportNoteMarkdown,
  onDeleteNote,
}: NoteEditorHeaderProps): React.ReactElement {
  const [tagDraft, setTagDraft] = useState('');

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tagDraft.replace(/^#/, '').trim().toLowerCase().replace(/\s+/g, '-');
    if (!cleaned) return;
    if (!activeNote.tags.includes(cleaned)) {
      onUpdateNote({ tags: [...activeNote.tags, cleaned] });
    }
    setTagDraft('');
  };

  const handleToggleTag = (tag: string) => {
    const exists = activeNote.tags.includes(tag);
    const nextTags = exists ? activeNote.tags.filter((t) => t !== tag) : [...activeNote.tags, tag];
    onUpdateNote({ tags: nextTags });
  };

  return (
    <header className="border-b border-outline-variant/40 bg-surface-container-low/40 px-5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <input
          ref={titleInputRef}
          type="text"
          value={activeNote.title}
          onChange={(e) => onUpdateNote({ title: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (editorMode === 'preview') {
                onChangeEditorMode('edit');
                requestAnimationFrame(() => editorRef.current?.focusEditor());
              } else {
                editorRef.current?.focusEditor();
              }
            }
          }}
          placeholder="Untitled"
          aria-label="Note title"
          className="min-w-[180px] flex-1 bg-transparent font-sans text-lg font-bold tracking-tight text-on-surface placeholder:text-on-surface-variant/45 focus:outline-none"
        />

        {/* Mode Toggle + Duplicate + Export + Pin + Delete */}
        <div className="flex shrink-0 items-center gap-1.5">
          <div
            role="group"
            aria-label="Editor View Mode"
            className="inline-flex rounded-full border border-outline-variant/50 bg-surface-container p-0.5 text-[11px]"
          >
            <button
              type="button"
              onClick={() => onChangeEditorMode('edit')}
              title="Edit Mode (Ctrl+E)"
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors ${
                editorMode === 'edit'
                  ? 'bg-primary text-on-primary shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Edit3 className="h-3 w-3" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => onChangeEditorMode('split')}
              title="Split Mode (Ctrl+Shift+\)"
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors ${
                editorMode === 'split'
                  ? 'bg-primary text-on-primary shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Columns2 className="h-3 w-3" />
              Split
            </button>
            <button
              type="button"
              onClick={() => onChangeEditorMode('preview')}
              title="Preview Mode (Ctrl+E)"
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors ${
                editorMode === 'preview'
                  ? 'bg-primary text-on-primary shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Eye className="h-3 w-3" />
              Preview
            </button>
          </div>

          <button
            type="button"
            onClick={() => onDuplicateNote(activeNote.id)}
            title="Duplicate Note (Ctrl+D)"
            aria-label="Duplicate Note"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-container text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onExportNoteMarkdown(activeNote.id)}
            title="Export Decrypted Markdown (.md) (Ctrl+Shift+S)"
            aria-label="Export Decrypted Markdown"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-container text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onUpdateNote({ pinned: !activeNote.pinned })}
            title={activeNote.pinned ? 'Unpin Note' : 'Pin Note'}
            aria-label={activeNote.pinned ? 'Unpin Note' : 'Pin Note'}
            className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
              activeNote.pinned
                ? 'bg-primary-container text-on-primary-container'
                : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface'
            }`}
          >
            <Pin className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void onDeleteNote(activeNote.id)}
            title="Delete Encrypted Note"
            aria-label="Delete Encrypted Note"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-container text-on-surface-variant transition-colors hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Notebook Selector + Toggleable Tag Pills */}
      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
        <label className="inline-flex items-center gap-1.5 rounded-full bg-surface-container px-2.5 py-1 text-[11px] font-medium text-on-surface-variant">
          <FolderOpen className="h-3 w-3 text-primary" />
          <select
            aria-label="Select Notebook"
            value={normalizeNotebook(activeNote.notebook)}
            onChange={(e) => onUpdateNote({ notebook: e.target.value })}
            className="bg-transparent text-[11px] font-medium text-on-surface focus:outline-none"
          >
            {allNotebooks.map((nb) => (
              <option key={nb} value={nb}>
                {nb}
              </option>
            ))}
          </select>
        </label>

        {allVaultTags.map((tag) => {
          const applied = activeNote.tags.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() => handleToggleTag(tag)}
              title={applied ? `Remove #${tag}` : `Apply #${tag}`}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                applied
                  ? 'bg-primary-container text-on-primary-container'
                  : 'border border-outline-variant/50 bg-surface text-on-surface-variant/80 hover:border-primary/50 hover:text-on-surface'
              }`}
            >
              <Hash className="h-2.5 w-2.5" />
              {tag}
              {applied && <X className="h-2.5 w-2.5 opacity-75" />}
            </button>
          );
        })}

        <form onSubmit={handleAddTag} className="inline-flex items-center gap-1">
          <input
            type="text"
            value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            placeholder="+ tag"
            aria-label="Add tag"
            className="w-20 rounded-full border border-dashed border-outline-variant/70 bg-transparent px-2.5 py-0.5 text-[11px] text-on-surface placeholder:text-on-surface-variant/60 focus:w-28 focus:border-primary focus:outline-none"
          />
          {tagDraft.trim() && (
            <button
              type="submit"
              aria-label="Confirm tag"
              className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-on-primary"
            >
              <Plus className="h-3 w-3" />
            </button>
          )}
        </form>
      </div>
    </header>
  );
}
