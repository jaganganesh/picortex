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

export interface FormatTimeOptions {
  use12Hour?: boolean;
  includeSeconds?: boolean;
  meridiemCase?: 'upper' | 'lower' | 'none';
}

function formatDateByPattern(pattern: string, now: Date): string {
  const yyyy = String(now.getFullYear());
  const yy = yyyy.slice(-2);
  const monthNum = now.getMonth() + 1;
  const mm = String(monthNum).padStart(2, '0');
  const m = String(monthNum);
  const dayNum = now.getDate();
  const dd = String(dayNum).padStart(2, '0');
  const d = String(dayNum);

  // Replace longer tokens first (`yyyy` before `yy`, `mm`/`dd` before `m`/`d`)
  return pattern
    .replace(/yyyy/g, yyyy)
    .replace(/yy/g, yy)
    .replace(/mm/g, mm)
    .replace(/dd/g, dd)
    .replace(/(?<![a-zA-Z])m(?![a-zA-Z])/g, m)
    .replace(/(?<![a-zA-Z])d(?![a-zA-Z])/g, d);
}

function formatTimeByPattern(
  pattern: string,
  now: Date,
  fallbackOptions?: FormatTimeOptions,
): string {
  const hours24 = now.getHours();
  const isPm = hours24 >= 12;
  const meridiemRaw = isPm ? 'PM' : 'AM';

  const hasExplicit12h = /\b12h\b/i.test(pattern) || /\b(a|A)\b/.test(pattern);
  const use12Hour = hasExplicit12h ? true : Boolean(fallbackOptions?.use12Hour);

  const displayHours = use12Hour ? hours24 % 12 || 12 : hours24;
  const hh = String(displayHours).padStart(2, '0');
  const h = String(displayHours);
  const minNum = now.getMinutes();
  const mm = String(minNum).padStart(2, '0');
  const secNum = now.getSeconds();
  const ss = String(secNum).padStart(2, '0');
  const s = String(secNum);

  let out = pattern
    .replace(/\b(12h|24h)\b/gi, '')
    .replace(/hh/g, hh)
    .replace(/mm/g, mm)
    .replace(/ss/g, ss)
    .replace(/(?<![a-zA-Z])h(?![a-zA-Z])/g, h)
    .replace(/(?<![a-zA-Z])s(?![a-zA-Z])/g, s);

  if (/\bA\b/.test(out)) {
    out = out.replace(/\bA\b/g, meridiemRaw);
  } else if (/\ba\b/.test(out)) {
    out = out.replace(/\ba\b/g, meridiemRaw.toLowerCase());
  } else if (fallbackOptions?.meridiemCase === 'upper') {
    out = `${out.trim()} ${meridiemRaw}`;
  } else if (fallbackOptions?.meridiemCase === 'lower') {
    out = `${out.trim()} ${meridiemRaw.toLowerCase()}`;
  }

  return out.replace(/\s{2,}/g, ' ').trim();
}

const DATE_PATTERN_RE = /^(?:[dmy]{1,4}(?:[-/._\s][dmy]{1,4})+)$/i;

const TIME_PATTERN_RE = /^(?:(?:12h|24h)\s+)?(?:[hms]{1,2}(?:[:.\-_][hms]{1,2})*)(?:\s+(?:a|A))?$/i;

export function resolveTemplateTokens(
  raw: string,
  now: Date = new Date(),
  timeOptions: FormatTimeOptions = {},
): string {
  const defaultDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;

  const defaultTime = formatTimeByPattern(
    timeOptions.includeSeconds ? 'hh:mm:ss' : 'hh:mm',
    now,
    timeOptions,
  );

  return raw.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (fullMatch, innerRaw: string) => {
    const token = innerRaw.trim();
    const lower = token.toLowerCase();

    if (lower === 'date') {
      return defaultDate;
    }

    if (lower === 'time') {
      return defaultTime;
    }

    if (lower === 'ampm' || lower === 'am/pm') {
      const meridiem = now.getHours() >= 12 ? 'PM' : 'AM';
      return timeOptions.meridiemCase === 'lower' ? meridiem.toLowerCase() : meridiem;
    }

    if (lower.startsWith('date:')) {
      const expr = token.slice(5).trim();
      return formatDateByPattern(expr, now);
    }

    if (lower.startsWith('time:')) {
      const expr = token.slice(5).trim();
      return formatTimeByPattern(expr, now, timeOptions);
    }

    if (DATE_PATTERN_RE.test(lower)) {
      return formatDateByPattern(lower, now);
    }

    if (TIME_PATTERN_RE.test(token)) {
      return formatTimeByPattern(token, now, timeOptions);
    }

    return fullMatch;
  });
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
