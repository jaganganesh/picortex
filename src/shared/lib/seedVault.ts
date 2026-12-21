import type { VaultItem } from '../types/vault';
import { countWords } from './markdownCodec';
import { BUILTIN_NOTE_TEMPLATES, TEMPLATE_NOTEBOOK_NAME } from './noteTemplates';

export function createSeedVaultItems(now = new Date()): VaultItem[] {
  const iso = now.toISOString();
  const today = iso.slice(0, 10);

  const journalBody =
    'Welcome to your Morning Pages. Write freely each morning—every entry is stored as its own encrypted Markdown file.';

  const seededTemplates: VaultItem[] = BUILTIN_NOTE_TEMPLATES.map((tpl) => ({
    id: tpl.id,
    kind: 'note',
    title: tpl.defaultTitle || tpl.name,
    notebook: TEMPLATE_NOTEBOOK_NAME,
    tags: tpl.tags,
    pinned: false,
    createdAt: iso,
    updatedAt: iso,
    content: tpl.content,
  }));

  return [
    {
      id: today,
      kind: 'journal',
      date: today,
      title: `Morning Pages — ${today}`,
      tags: ['morning-pages'],
      wordCount: countWords(journalBody),
      createdAt: iso,
      updatedAt: iso,
      content: journalBody,
    },
    {
      id: 'welcome',
      kind: 'note',
      title: 'Welcome to Picortex',
      notebook: 'Inbox',
      tags: ['picortex', 'e2ee'],
      pinned: true,
      createdAt: iso,
      updatedAt: iso,
      content: [
        '# Welcome to Picortex',
        '',
        'Your notes, Morning Pages, tasks, and calendar events are encrypted locally with **AES-256-GCM** before touching disk.',
        '',
        '- Every item is stored as an individual `*.md.enc.json` file for conflict-free Git syncing.',
        '- Link ideas together using `[[wikilinks]]` and explore them in the Knowledge Graph.',
      ].join('\n'),
    },
    {
      id: 'starter_task',
      kind: 'task',
      title: 'Explore Morning Pages, Notes, Tasks, Calendar & Graph',
      completed: false,
      priority: 'p2',
      project: 'Getting Started',
      dueDate: today,
      tags: ['onboarding'],
      createdAt: iso,
      updatedAt: iso,
      notes: 'Try creating a new note or scheduling a task on the calendar.',
      subtasks: [
        { id: 'sub_1', title: 'Write your first Morning Pages reflection', completed: false },
        { id: 'sub_2', title: 'Inspect an encrypted *.md.enc.json file', completed: false },
      ],
    },
    ...seededTemplates,
  ];
}
