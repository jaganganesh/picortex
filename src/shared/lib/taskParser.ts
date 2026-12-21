import type { TaskItem, TaskPriority } from '../types/vault';

export interface ParsedTaskInput {
  title: string;
  priority: TaskPriority;
  project: string;
  tags: string[];
  dueDate?: string;
  dueTime?: string;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

function parseTimeToken(raw: string): string | undefined {
  // 24h HH:mm (e.g., 14:00, 09:30)
  const match24 = raw.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (match24) {
    return `${match24[1].padStart(2, '0')}:${match24[2]}`;
  }

  // 12h with am/pm (e.g., 2pm, 2:30pm, 11:15am)
  const match12 = raw.match(/^(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)$/i);
  if (match12) {
    let hour = Number(match12[1]);
    const minute = match12[2] ?? '00';
    const meridiem = match12[3].toLowerCase();
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
    return `${String(hour).padStart(2, '0')}:${minute}`;
  }

  return undefined;
}

export function parseNaturalLanguageTask(
  input: string,
  defaults: {
    priority?: TaskPriority;
    project?: string;
    now?: Date;
  } = {},
): ParsedTaskInput {
  const now = defaults.now ?? new Date();
  let priority: TaskPriority = defaults.priority ?? 'p2';
  let project: string = (defaults.project ?? 'Inbox').trim() || 'Inbox';
  let dueDate: string | undefined;
  let dueTime: string | undefined;
  const tags: string[] = [];

  const tokens = input.trim().split(/\s+/).filter(Boolean);
  const titleParts: string[] = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const lower = token.toLowerCase();

    // Priority flag: p1..p4 or !1.. !4
    const prioMatch = lower.match(/^(?:p|!)([1-4])$/);
    if (prioMatch) {
      priority = `p${prioMatch[1]}` as TaskPriority;
      continue;
    }

    // Project flag: @ProjectName
    if (token.startsWith('@') && token.length > 1) {
      project = token.slice(1).replace(/[-_]+/g, ' ');
      continue;
    }

    // Tag flag: #tagname
    if (token.startsWith('#') && token.length > 1) {
      const tag = token.slice(1).replace(/^#+/, '').toLowerCase();
      if (tag && !tags.includes(tag)) {
        tags.push(tag);
      }
      continue;
    }

    // Relative & ISO dates
    if (lower === 'today') {
      dueDate = toIsoDate(now);
      continue;
    }
    if (lower === 'tomorrow' || lower === 'tmrw') {
      dueDate = toIsoDate(addDays(now, 1));
      continue;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(token)) {
      dueDate = token;
      continue;
    }

    // Time token (handles "14:00", "2pm", or split "2 pm")
    const parsedTime = parseTimeToken(token);
    if (parsedTime) {
      dueTime = parsedTime;
      if (!dueDate) {
        dueDate = toIsoDate(now);
      }
      continue;
    }

    const nextToken = tokens[i + 1];
    if (
      /^(1[0-2]|0?[1-9])(?::([0-5]\d))?$/.test(token) &&
      nextToken &&
      /^(am|pm)$/i.test(nextToken)
    ) {
      const combined = parseTimeToken(`${token}${nextToken}`);
      if (combined) {
        dueTime = combined;
        if (!dueDate) {
          dueDate = toIsoDate(now);
        }
        i += 1;
        continue;
      }
    }

    titleParts.push(token);
  }

  const title = titleParts.join(' ').trim() || input.trim();

  return {
    title,
    priority,
    project,
    tags,
    ...(dueDate ? { dueDate } : {}),
    ...(dueTime ? { dueTime } : {}),
  };
}

export function buildTaskFromQuickAdd(
  input: string,
  defaults: {
    priority?: TaskPriority;
    project?: string;
    now?: Date;
  } = {},
): TaskItem {
  const parsed = parseNaturalLanguageTask(input, defaults);
  const nowDate = defaults.now ?? new Date();
  const iso = nowDate.toISOString();
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

  return {
    id: `task_${Date.now()}_${hex}`,
    kind: 'task',
    title: parsed.title,
    completed: false,
    priority: parsed.priority,
    project: parsed.project,
    ...(parsed.dueDate ? { dueDate: parsed.dueDate } : {}),
    ...(parsed.dueTime ? { dueTime: parsed.dueTime } : {}),
    tags: parsed.tags,
    subtasks: [],
    notes: '',
    createdAt: iso,
    updatedAt: iso,
  };
}
