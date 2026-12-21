import type { NoteItem } from '../types/vault';

export interface ParsedWikiLink {
  raw: string;
  target: string;
  alias?: string;
}

export interface BacklinkMatch {
  sourceNote: NoteItem;
  snippet: string;
}

const WIKILINK_REGEX = /\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/g;

export function extractWikiLinks(markdown: string): ParsedWikiLink[] {
  const results: ParsedWikiLink[] = [];
  const seen = new Set<string>();
  WIKILINK_REGEX.lastIndex = 0;

  let match = WIKILINK_REGEX.exec(markdown);
  while (match !== null) {
    const target = match[1].trim();
    const alias = match[2]?.trim();
    if (target && !seen.has(target.toLowerCase())) {
      seen.add(target.toLowerCase());
      results.push({
        raw: match[0],
        target,
        alias,
      });
    }
    match = WIKILINK_REGEX.exec(markdown);
  }

  return results;
}

export function findNoteByWikiTarget(notes: NoteItem[], target: string): NoteItem | undefined {
  const normalized = target.trim().toLowerCase();
  if (!normalized) return undefined;
  return notes.find((n) => n.title.trim().toLowerCase() === normalized);
}

export function computeBacklinks(activeNote: NoteItem, allNotes: NoteItem[]): BacklinkMatch[] {
  const targetTitle = activeNote.title.trim().toLowerCase();
  if (!targetTitle) return [];

  const matches: BacklinkMatch[] = [];

  for (const candidate of allNotes) {
    if (candidate.id === activeNote.id) continue;

    const links = extractWikiLinks(candidate.content);
    const hasLink = links.some((l) => l.target.toLowerCase() === targetTitle);
    if (!hasLink) continue;

    const lines = candidate.content.split(/\r?\n/);
    const matchingLine =
      lines.find((line) => line.toLowerCase().includes(`[[${targetTitle}`)) ??
      candidate.content.slice(0, 140);

    matches.push({
      sourceNote: candidate,
      snippet: matchingLine.trim().slice(0, 160),
    });
  }

  return matches;
}
