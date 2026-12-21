import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  Link2,
} from 'lucide-react';
import type { NoteItem } from '../../shared/types/vault';
import {
  computeBacklinks,
  extractWikiLinks,
  findNoteByWikiTarget,
} from '../../shared/lib/wikilinks';

interface NoteBacklinksProps {
  activeNote: NoteItem;
  allNotes: NoteItem[];
  onSelectNote: (noteId: string) => void;
  onOpenWikiTarget: (targetTitle: string) => void;
}

export function NoteBacklinks({
  activeNote,
  allNotes,
  onSelectNote,
  onOpenWikiTarget,
}: NoteBacklinksProps): React.ReactElement {
  const [expanded, setExpanded] = useState(true);

  const inbound = useMemo(() => computeBacklinks(activeNote, allNotes), [activeNote, allNotes]);

  const outbound = useMemo(() => extractWikiLinks(activeNote.content), [activeNote.content]);

  const totalConnections = inbound.length + outbound.length;

  return (
    <section
      aria-label="Bi-directional Note Connections"
      className="shrink-0 border-t border-outline-variant/40 bg-surface-container-low/75"
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between px-4 py-2 text-left text-xs font-semibold text-on-surface transition hover:bg-surface-container/70"
      >
        <span className="flex items-center gap-2">
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-primary" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-primary" />
          )}
          <span>Linked Knowledge</span>
          <span className="rounded-full bg-secondary-container px-2 py-0.5 font-mono text-[10px] font-semibold text-on-secondary-container">
            {totalConnections}
          </span>
        </span>
        <span className="text-[11px] font-normal text-on-surface-variant">
          {inbound.length} {inbound.length === 1 ? 'backlink' : 'backlinks'} • {outbound.length}{' '}
          outgoing
        </span>
      </button>

      {expanded && (
        <div className="grid max-h-44 grid-cols-1 gap-3 overflow-y-auto px-4 pb-3.5 md:grid-cols-2">
          {/* Inbound Backlinks */}
          <div className="rounded-2xl border border-outline-variant/40 bg-surface p-2.5">
            <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-on-surface-variant uppercase">
              <ArrowDownLeft className="h-3 w-3 text-primary" />
              <span>Mentioned In ({inbound.length})</span>
            </div>

            {inbound.length === 0 ? (
              <p className="text-[11px] text-on-surface-variant/75">
                No notes link to <span className="font-mono">[[{activeNote.title}]]</span> yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                {inbound.map(({ sourceNote, snippet }) => (
                  <button
                    key={sourceNote.id}
                    type="button"
                    onClick={() => onSelectNote(sourceNote.id)}
                    className="flex w-full flex-col gap-0.5 rounded-xl bg-surface-container-low px-2.5 py-1.5 text-left transition hover:bg-secondary-container/70"
                  >
                    <span className="truncate text-xs font-semibold text-on-surface">
                      {sourceNote.title || 'Untitled Note'}
                    </span>
                    <span className="line-clamp-1 font-mono text-[10px] text-on-surface-variant">
                      {snippet}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Outgoing [[Wikilinks]] */}
          <div className="rounded-2xl border border-outline-variant/40 bg-surface p-2.5">
            <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-on-surface-variant uppercase">
              <ArrowUpRight className="h-3 w-3 text-primary" />
              <span>Outgoing Links ({outbound.length})</span>
            </div>

            {outbound.length === 0 ? (
              <p className="text-[11px] text-on-surface-variant/75">
                Type <span className="font-mono">[[Note Title]]</span> in your note to link ideas.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {outbound.map((link) => {
                  const targetNote = findNoteByWikiTarget(allNotes, link.target);
                  return (
                    <button
                      key={link.target}
                      type="button"
                      onClick={() => onOpenWikiTarget(link.target)}
                      title={
                        targetNote
                          ? `Open "${targetNote.title}"`
                          : `Create linked note "${link.target}"`
                      }
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        targetNote
                          ? 'bg-primary-container/80 text-on-primary-container hover:bg-primary hover:text-on-primary'
                          : 'border border-dashed border-primary/50 bg-surface-container-low text-primary hover:bg-primary-container/40'
                      }`}
                    >
                      {targetNote ? (
                        <Link2 className="h-3 w-3" />
                      ) : (
                        <FilePlus2 className="h-3 w-3" />
                      )}
                      <span>{link.alias || link.target}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
