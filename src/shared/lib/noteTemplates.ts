import type { NoteItem } from '../types/vault';

export interface NoteTemplate {
  id: string;
  name: string;
  description: string;
  defaultTitle: string;
  tags: string[];
  content: string;
  source: 'builtin' | 'vault';
}

export const TEMPLATE_NOTEBOOK_NAME = 'Template';

export const BUILTIN_NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'builtin_meeting',
    name: 'Meeting Notes',
    description: 'Agenda, attendees, discussion notes & action items',
    defaultTitle: 'Meeting Notes — {{date}}',
    tags: ['meeting'],
    source: 'builtin',
    content: `## Attendees
- 

## Agenda
1. 

## Discussion Notes
- 

## Action Items
- [ ] `,
  },
  {
    id: 'builtin_zettelkasten',
    name: 'Zettelkasten Literature Note',
    description: 'Atomic permanent concept card with source & links',
    defaultTitle: 'Zettelkasten Note — {{date}}',
    tags: ['zettelkasten'],
    source: 'builtin',
    content: `## Core Idea
> 

## In My Own Words


## Source & References
- 

## Connected Ideas
- [[]]`,
  },
  {
    id: 'builtin_project_brief',
    name: 'Project Brief',
    description: 'Problem statement, goals, scope & milestones',
    defaultTitle: 'Project Brief',
    tags: ['project'],
    source: 'builtin',
    content: `## Objective


## Non-Goals
- 

## Key Milestones
- [ ] Phase 1: 
- [ ] Phase 2: 

## Open Questions
- `,
  },
];

export function resolveTemplateTokens(raw: string, now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');

  return raw
    .replace(/\{\{\s*date\s*\}\}/gi, `${yyyy}-${mm}-${dd}`)
    .replace(/\{\{\s*time\s*\}\}/gi, `${hh}:${min}`);
}

export function isNoteInTemplateNotebook(notebook?: string): boolean {
  const normalized = (notebook || '').trim().toLowerCase();
  return (
    normalized === 'template' ||
    normalized === 'templates' ||
    normalized.startsWith('template/') ||
    normalized.startsWith('templates/')
  );
}

export function getAvailableNoteTemplates(notes: NoteItem[]): NoteTemplate[] {
  return notes
    .filter(
      (note) =>
        isNoteInTemplateNotebook(note.notebook) ||
        note.tags.some((t) => t.toLowerCase() === 'template'),
    )
    .map((note) => {
      const inTemplateFolder = isNoteInTemplateNotebook(note.notebook);
      return {
        id: `vault_${note.id}`,
        name: note.title.trim() || 'Untitled Template',
        description: inTemplateFolder
          ? `From ${note.notebook} notebook`
          : `From ${note.notebook || 'Inbox'} (#template)`,
        defaultTitle: note.title.trim(),
        tags: note.tags.filter((t) => t.toLowerCase() !== 'template'),
        content: note.content,
        source: 'vault',
      };
    });
}
