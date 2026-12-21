import React from 'react';
import { FilePlus2, LayoutTemplate, ShieldCheck } from 'lucide-react';
import { countWords } from '../../shared/lib/markdownCodec';
import type { NoteItem, VaultItem } from '../../shared/types/vault';
import { MarkdownEditor } from './MarkdownEditor';
import { MarkdownPreview } from './MarkdownPreview';
import { NoteBacklinks } from './NoteBacklinks';
import { NotebooksSidebar } from './NotebooksSidebar';
import { NoteEditorHeader } from './NoteEditorHeader';
import { NotesListPane } from './NotesListPane';
import { useNotesWorkspace } from './useNotesWorkspace';

interface NotesViewProps {
  notes: NoteItem[];
  selectedNoteId: string | null;
  focusTitleOnMountId?: string | null;
  onClearFocusTitle?: () => void;
  onSelectNoteId: (id: string | null) => void;
  onUpsertNote: (note: NoteItem) => void;
  onDeleteNote: (item: Pick<VaultItem, 'id' | 'kind'>) => Promise<void>;
}

export function NotesView(props: NotesViewProps): React.ReactElement {
  const { notes, onSelectNoteId } = props;
  const ws = useNotesWorkspace(props);

  return (
    <div className="flex h-full w-full overflow-hidden bg-surface">
      {/* Pane 1: Nested Notebooks (Inbox -> User Folders -> Template) & Tags */}
      <NotebooksSidebar
        notes={notes}
        extraNotebooks={ws.extraNotebooks}
        filter={ws.filter}
        onSelectFilter={ws.setFilter}
        onCreateNotebook={ws.handleCreateNotebook}
        onRenameNotebook={ws.handleRenameNotebook}
        onDeleteNotebook={ws.handleDeleteNotebook}
        onMoveNoteToNotebook={ws.handleMoveNoteToNotebook}
      />

      {/* Pane 2: Filtered Notes List (with Multi-Select & Batch Delete) */}
      <NotesListPane
        notes={notes}
        activeNoteId={ws.activeNote?.id ?? null}
        filter={ws.filter}
        onSelectNote={(id) => onSelectNoteId(id)}
        onCreateNote={ws.handleCreateNote}
        onCreateNoteFromTemplate={ws.handleCreateNoteFromTemplate}
        onDuplicateNote={ws.handleDuplicateNote}
        onExportNoteMarkdown={ws.handleExportNoteMarkdown}
        onRenameNote={ws.handleRenameNoteById}
        onTogglePinNote={ws.handleTogglePinById}
        onDeleteNote={(id) => void ws.handleDeleteNoteById(id)}
        onDeleteNotesBatch={(ids) => void ws.handleDeleteNotesBatch(ids)}
        templateModalOpen={ws.templateModalOpen}
        onSetTemplateModalOpen={ws.setTemplateModalOpen}
      />

      {/* Pane 3: Active Note Editor / Split / Preview */}
      {!ws.activeNote ? (
        <main className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="max-w-sm rounded-3xl border border-outline-variant/50 bg-surface-container-low p-7 shadow-xs">
            <h2 className="text-base font-semibold text-on-surface">
              Your Encrypted Notes Workspace
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
              Every note is stored as its own atomic{' '}
              <code className="rounded bg-surface-container-highest px-1.5 py-0.5 text-[11px] text-primary">
                note_*.md.enc.json
              </code>{' '}
              file encrypted with AES-256-GCM before touching disk.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={ws.handleCreateNote}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-xs font-semibold text-on-primary shadow-xs transition-opacity hover:opacity-95"
              >
                <FilePlus2 className="h-4 w-4" />
                Create Blank Note
              </button>
              <button
                type="button"
                onClick={() => ws.setTemplateModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary-container px-4 py-2.5 text-xs font-semibold text-on-secondary-container transition-opacity hover:opacity-95"
              >
                <LayoutTemplate className="h-4 w-4" />
                From Template
              </button>
            </div>
          </div>
        </main>
      ) : (
        <main className="flex min-w-0 flex-1 flex-col bg-surface">
          <NoteEditorHeader
            activeNote={ws.activeNote}
            editorMode={ws.editorMode}
            onChangeEditorMode={ws.setEditorMode}
            allNotebooks={ws.allNotebooks}
            allVaultTags={ws.allVaultTags}
            titleInputRef={ws.titleInputRef}
            editorRef={ws.editorRef}
            onUpdateNote={ws.handleUpdateActiveNote}
            onDuplicateNote={ws.handleDuplicateNote}
            onExportNoteMarkdown={ws.handleExportNoteMarkdown}
            onDeleteNote={ws.handleDeleteNoteById}
          />

          <div
            className={`grid min-h-0 flex-1 ${
              ws.editorMode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {(ws.editorMode === 'edit' || ws.editorMode === 'split') && (
              <div
                className={`min-h-0 ${
                  ws.editorMode === 'split'
                    ? 'border-b border-outline-variant/40 lg:border-r lg:border-b-0'
                    : ''
                }`}
              >
                <MarkdownEditor
                  ref={ws.editorRef}
                  value={ws.activeNote.content}
                  onChange={(nextContent) => ws.handleUpdateActiveNote({ content: nextContent })}
                  availableNotes={notes}
                  currentNoteId={ws.activeNote.id}
                />
              </div>
            )}

            {(ws.editorMode === 'preview' || ws.editorMode === 'split') && (
              <div className="min-h-0 overflow-y-auto bg-surface-container-lowest/40 px-7 py-5 font-sans">
                <MarkdownPreview
                  markdown={ws.activeNote.content}
                  allNotes={notes}
                  onOpenWikiTarget={ws.handleOpenWikilink}
                  onToggleTaskLine={ws.handleToggleTaskLine}
                />
                <NoteBacklinks
                  activeNote={ws.activeNote}
                  allNotes={notes}
                  onSelectNote={(id) => onSelectNoteId(id)}
                  onOpenWikiTarget={ws.handleOpenWikilink}
                />
              </div>
            )}
          </div>

          <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-outline-variant/40 bg-surface-container-low/60 px-6 py-2 text-xs text-on-surface-variant">
            <div
              title={ws.exportBanner ?? `notes/${ws.activeNote.id}.md.enc.json • AES-256-GCM`}
              className="flex min-w-0 flex-1 items-center gap-1.5 font-mono"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="truncate">
                {ws.exportBanner ?? `notes/${ws.activeNote.id}.md.enc.json • AES-256-GCM`}
              </span>
            </div>
            <span className="shrink-0 whitespace-nowrap font-mono tabular-nums">
              {countWords(ws.activeNote.content)} words • {ws.activeNote.content.length} chars
            </span>
          </footer>
        </main>
      )}
    </div>
  );
}
