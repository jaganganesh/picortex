import type {
  CalendarEvent,
  JournalEntry,
  NoteItem,
  SubtaskItem,
  TaskItem,
  TaskPriority,
  VaultItem,
  VaultItemKind,
} from '../types/vault';

export function getAtomicItemPath(
  item: Pick<VaultItem, 'id' | 'kind'> & { date?: string },
): string {
  switch (item.kind) {
    case 'journal': {
      const slug = item.date && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : item.id;
      return `journal/${slug}.md.enc.json`;
    }
    case 'note':
      return `notes/note_${item.id}.md.enc.json`;
    case 'task':
      return `tasks/task_${item.id}.md.enc.json`;
    case 'event':
      return `events/event_${item.id}.md.enc.json`;
  }
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function escapeYamlString(value: string): string {
  return JSON.stringify(value);
}

function formatTagsYaml(tags: string[]): string {
  if (!tags || tags.length === 0) return '[]';
  return `[${tags.map((t) => escapeYamlString(t)).join(', ')}]`;
}

export function serializeVaultItemToMarkdown(item: VaultItem): string {
  const baseLines = [
    '---',
    `id: ${escapeYamlString(item.id)}`,
    `kind: ${item.kind}`,
    `title: ${escapeYamlString(item.title)}`,
    `tags: ${formatTagsYaml(item.tags)}`,
    `createdAt: ${escapeYamlString(item.createdAt)}`,
    `updatedAt: ${escapeYamlString(item.updatedAt)}`,
  ];

  switch (item.kind) {
    case 'journal':
      // Inside serializeVaultItemToMarkdown -> case 'journal':
      return [
        ...baseLines,
        `date: ${escapeYamlString(item.date)}`,
        ...(item.mood ? [`mood: ${escapeYamlString(item.mood)}`] : []),
        `wordCount: ${item.wordCount}`,
        '---',
        '',
        item.content,
      ].join('\n');

    case 'note':
      return [
        ...baseLines,
        `notebook: ${escapeYamlString(item.notebook)}`,
        `pinned: ${Boolean(item.pinned)}`,
        '---',
        '',
        item.content,
      ].join('\n');

    case 'task': {
      const subtaskLines = item.subtasks.map(
        (st) => `- [${st.completed ? 'x' : ' '}] ${st.title} <!-- id:${st.id} -->`,
      );
      const bodyParts = [item.notes.trim(), subtaskLines.join('\n')].filter(Boolean);
      return [
        ...baseLines,
        `completed: ${item.completed}`,
        `priority: ${item.priority}`,
        `project: ${escapeYamlString(item.project)}`,
        ...(item.dueDate ? [`dueDate: ${escapeYamlString(item.dueDate)}`] : []),
        ...(item.dueTime ? [`dueTime: ${escapeYamlString(item.dueTime)}`] : []),
        ...(item.recurrence ? [`recurrence: ${escapeYamlString(item.recurrence)}`] : []),
        '---',
        '',
        bodyParts.join('\n\n'),
      ].join('\n');
    }

    case 'event':
      return [
        ...baseLines,
        `date: ${escapeYamlString(item.date)}`,
        `allDay: ${item.allDay}`,
        ...(item.startTime ? [`startTime: ${escapeYamlString(item.startTime)}`] : []),
        ...(item.endTime ? [`endTime: ${escapeYamlString(item.endTime)}`] : []),
        ...(item.location ? [`location: ${escapeYamlString(item.location)}`] : []),
        ...(item.color ? [`color: ${escapeYamlString(item.color)}`] : []),
        '---',
        '',
        item.notes,
      ].join('\n');
  }
}

function parseScalar(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return String(JSON.parse(trimmed));
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

function parseTagsYaml(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '[]') return [];
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v));
      }
    } catch {
      return trimmed
        .slice(1, -1)
        .split(',')
        .map((s) => parseScalar(s))
        .filter(Boolean);
    }
  }
  return [];
}

export function parseMarkdownToVaultItem(markdown: string): VaultItem {
  const normalized = markdown.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    throw new Error('Invalid Markdown document: missing YAML frontmatter');
  }

  const endIdx = normalized.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    throw new Error('Invalid Markdown document: unterminated YAML frontmatter');
  }

  const frontmatterRaw = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 5).replace(/^\n/, '');

  const meta: Record<string, string> = {};
  for (const line of frontmatterRaw.split('\n')) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim();
    meta[key] = val;
  }

  const id = parseScalar(meta.id ?? '');
  const kind = parseScalar(meta.kind ?? '') as VaultItemKind;
  const title = parseScalar(meta.title ?? '');
  const tags = parseTagsYaml(meta.tags ?? '[]');
  const createdAt = parseScalar(meta.createdAt ?? new Date().toISOString());
  const updatedAt = parseScalar(meta.updatedAt ?? createdAt);

  if (!id || !kind) {
    throw new Error('Invalid Markdown frontmatter: missing id or kind');
  }

  switch (kind) {
    case 'journal': {
      const date = parseScalar(meta.date ?? id);
      const mood = meta.mood ? parseScalar(meta.mood) : undefined;
      const wordCount = meta.wordCount ? Number(meta.wordCount) : countWords(body);
      const entry: JournalEntry = {
        id,
        kind: 'journal',
        title,
        tags,
        createdAt,
        updatedAt,
        date,
        ...(mood ? { mood } : {}),
        content: body,
        wordCount,
      };
      return entry;
    }

    case 'note': {
      const note: NoteItem = {
        id,
        kind: 'note',
        title,
        tags,
        createdAt,
        updatedAt,
        notebook: parseScalar(meta.notebook ?? 'Personal'),
        pinned: meta.pinned === 'true',
        content: body,
      };
      return note;
    }

    case 'task': {
      const subtasks: SubtaskItem[] = [];
      const noteLines: string[] = [];

      for (const line of body.split('\n')) {
        const match = line.match(/^- \[([ xX])\] (.*?)(?:\s*<!-- id:([^\s>]+) -->)?$/);
        if (match) {
          subtasks.push({
            id: match[3] || `sub_${subtasks.length + 1}`,
            title: match[2].trim(),
            completed: match[1].toLowerCase() === 'x',
          });
        } else {
          noteLines.push(line);
        }
      }

      const task: TaskItem = {
        id,
        kind: 'task',
        title,
        tags,
        createdAt,
        updatedAt,
        completed: meta.completed === 'true',
        priority: (parseScalar(meta.priority ?? 'p4') as TaskPriority) || 'p4',
        project: parseScalar(meta.project ?? 'Inbox'),
        ...(meta.dueDate ? { dueDate: parseScalar(meta.dueDate) } : {}),
        ...(meta.dueTime ? { dueTime: parseScalar(meta.dueTime) } : {}),
        ...(meta.recurrence ? { recurrence: parseScalar(meta.recurrence) } : {}),
        subtasks,
        notes: noteLines.join('\n').trim(),
      };
      return task;
    }

    case 'event': {
      const event: CalendarEvent = {
        id,
        kind: 'event',
        title,
        tags,
        createdAt,
        updatedAt,
        date: parseScalar(meta.date ?? ''),
        allDay: meta.allDay === 'true',
        ...(meta.startTime ? { startTime: parseScalar(meta.startTime) } : {}),
        ...(meta.endTime ? { endTime: parseScalar(meta.endTime) } : {}),
        ...(meta.location ? { location: parseScalar(meta.location) } : {}),
        ...(meta.color ? { color: parseScalar(meta.color) } : {}),
        notes: body,
      };
      return event;
    }

    default:
      throw new Error(`Unsupported vault item kind: ${String(kind)}`);
  }
}
