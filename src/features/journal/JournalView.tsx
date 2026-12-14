import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { countWords } from '../../shared/lib/markdownCodec';
import type { JournalEntry, VaultItem } from '../../shared/types/vault';

interface JournalViewProps {
  journals: JournalEntry[];
  selectedJournalId: string | null;
  onSelectJournalId: (id: string | null) => void;
  onUpsertJournal: (entry: JournalEntry) => void;
  onDeleteJournal: (item: Pick<VaultItem, 'id' | 'kind'> & { date?: string }) => Promise<void>;
}

const DAILY_WORD_GOAL = 750;

const MOOD_OPTIONS = [
  { id: 'calm', label: 'Calm', emoji: '🌿' },
  { id: 'focused', label: 'Focused', emoji: '🎯' },
  { id: 'energized', label: 'Energized', emoji: '⚡' },
  { id: 'reflective', label: 'Reflective', emoji: '🌙' },
  { id: 'tired', label: 'Tired', emoji: '🪫' },
] as const;

const WRITING_PROMPTS = [
  'What is taking up mental bandwidth today, and what can wait until tomorrow?',
  'What small win or progress from this week deserves credit?',
  'If today went smoothly, what is the single most important thing to move forward?',
  'What assumption am I holding right now that might be worth questioning?',
];

function getTodayIsoDate(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatReadableDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function JournalView({
  journals,
  selectedJournalId,
  onSelectJournalId,
  onUpsertJournal,
  onDeleteJournal,
}: JournalViewProps): React.ReactElement {
  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const [activeDate, setActiveDate] = useState<string>(() => {
    if (selectedJournalId) {
      const found = journals.find(
        (j) => j.id === selectedJournalId || j.date === selectedJournalId,
      );
      if (found) return found.date;
    }
    return todayIso;
  });
  const [moodFilter, setMoodFilter] = useState<string>('all');
  const [promptIdx, setPromptIdx] = useState<number>(0);

  const sortedJournals = useMemo(
    () => [...journals].sort((a, b) => b.date.localeCompare(a.date)),
    [journals],
  );

  const filteredStream = useMemo(() => {
    if (moodFilter === 'all') return sortedJournals;
    return sortedJournals.filter((j) => j.mood === moodFilter);
  }, [sortedJournals, moodFilter]);

  useEffect(() => {
    if (!selectedJournalId) return;
    const found = journals.find((j) => j.id === selectedJournalId || j.date === selectedJournalId);
    if (found && found.date !== activeDate) {
      setActiveDate(found.date);
    }
  }, [selectedJournalId, journals, activeDate]);

  const currentEntry = useMemo(
    () => journals.find((j) => j.date === activeDate || j.id === activeDate) ?? null,
    [journals, activeDate],
  );

  const ensureEntryForDate = (targetDate: string): JournalEntry => {
    const existing = journals.find((j) => j.date === targetDate || j.id === targetDate);
    if (existing) return existing;
    const now = new Date().toISOString();
    return {
      id: targetDate,
      kind: 'journal',
      date: targetDate,
      title: `Morning Pages — ${targetDate}`,
      tags: ['morning-pages'],
      mood: undefined,
      wordCount: 0,
      createdAt: now,
      updatedAt: now,
      content: '',
    };
  };

  const handleContentChange = (nextContent: string) => {
    const base = ensureEntryForDate(activeDate);
    const words = countWords(nextContent);
    const updated: JournalEntry = {
      ...base,
      content: nextContent,
      wordCount: words,
      updatedAt: new Date().toISOString(),
    };
    onUpsertJournal(updated);
    onSelectJournalId(updated.id);
  };

  const handleSelectMood = (moodId: string) => {
    const base = ensureEntryForDate(activeDate);
    const nextMood = base.mood === moodId ? undefined : moodId;
    const updated: JournalEntry = {
      ...base,
      mood: nextMood,
      updatedAt: new Date().toISOString(),
    };
    onUpsertJournal(updated);
    onSelectJournalId(updated.id);
  };

  const handleInsertPrompt = () => {
    const prompt = WRITING_PROMPTS[promptIdx % WRITING_PROMPTS.length];
    const base = ensureEntryForDate(activeDate);
    const separator = base.content.trim().length > 0 ? '\n\n' : '';
    const nextContent = `${base.content}${separator}> ${prompt}\n\n`;
    handleContentChange(nextContent);
    setPromptIdx((prev) => (prev + 1) % WRITING_PROMPTS.length);
  };

  const handleDeleteCurrent = async () => {
    if (!currentEntry) return;
    const prevDate = shiftIsoDate(currentEntry.date, -1);
    setActiveDate(prevDate);
    onSelectJournalId(null);
    await onDeleteJournal({ id: currentEntry.id, kind: 'journal', date: currentEntry.date });
  };

  const words = currentEntry ? countWords(currentEntry.content) : 0;
  const goalPercent = Math.min(100, Math.round((words / DAILY_WORD_GOAL) * 100));

  return (
    <div className="flex h-full w-full overflow-hidden bg-surface">
      {/* Left Stream: Daily Entries & Mood Filter */}
      <aside
        aria-label="Morning Pages Stream"
        className="flex h-full w-64 shrink-0 flex-col border-r border-outline-variant/40 bg-surface-container-low/70"
      >
        <div className="border-b border-outline-variant/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-on-surface">Morning Pages</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveDate(todayIso);
                onSelectJournalId(todayIso);
                if (!journals.some((j) => j.date === todayIso)) {
                  onUpsertJournal(ensureEntryForDate(todayIso));
                }
              }}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-on-primary transition hover:opacity-95"
            >
              <Plus className="h-3.5 w-3.5" />
              Today
            </button>
          </div>

          {/* Mood Filter Pills */}
          <div className="mt-2.5 flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setMoodFilter('all')}
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                moodFilter === 'all'
                  ? 'bg-secondary-container font-semibold text-on-secondary-container'
                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
              }`}
            >
              All moods
            </button>
            {MOOD_OPTIONS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMoodFilter((prev) => (prev === m.id ? 'all' : m.id))}
                title={`Filter by ${m.label}`}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                  moodFilter === m.id
                    ? 'bg-primary-container font-semibold text-on-primary-container'
                    : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span>{m.emoji}</span>
                <span>{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
          {filteredStream.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-outline-variant/60 p-4 text-center text-xs text-on-surface-variant">
              No journal entries match this mood yet.
            </div>
          ) : (
            filteredStream.map((entry) => {
              const isSelected = entry.date === activeDate;
              const moodMeta = MOOD_OPTIONS.find((m) => m.id === entry.mood);
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    setActiveDate(entry.date);
                    onSelectJournalId(entry.id);
                  }}
                  className={`flex w-full flex-col gap-1 rounded-2xl border p-3 text-left transition ${
                    isSelected
                      ? 'border-primary/60 bg-secondary-container/75 text-on-secondary-container'
                      : 'border-transparent bg-surface-container-low/70 text-on-surface hover:border-outline-variant/50 hover:bg-surface-container'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold">{entry.date}</span>
                    {moodMeta ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary-container/70 px-2 py-0.5 text-[10px] font-medium text-on-primary-container">
                        <span>{moodMeta.emoji}</span>
                        <span>{moodMeta.label}</span>
                      </span>
                    ) : null}
                  </div>
                  <p className="line-clamp-2 text-xs text-on-surface-variant">
                    {entry.content.trim() || 'Empty morning entry'}
                  </p>
                  <span className="font-mono text-[10px] text-on-surface-variant">
                    {countWords(entry.content)} / {DAILY_WORD_GOAL} words
                  </span>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Writing Canvas */}
      <main className="flex min-w-0 flex-1 flex-col bg-surface">
        {/* Top Date Navigation & Mood Selector */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/40 bg-surface-container-low/40 px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveDate((d) => shiftIsoDate(d, -1))}
              aria-label="Previous day"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-container text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-surface-container px-3 py-1 text-xs font-semibold text-on-surface">
              <Calendar className="h-3.5 w-3.5 text-primary" />
              <span>{formatReadableDate(activeDate)}</span>
              <span className="font-mono text-[11px] text-on-surface-variant">({activeDate})</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveDate((d) => shiftIsoDate(d, 1))}
              aria-label="Next day"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-container text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-on-surface-variant">Mood:</span>
            {MOOD_OPTIONS.map((mood) => {
              const active = currentEntry?.mood === mood.id;
              return (
                <button
                  key={mood.id}
                  type="button"
                  onClick={() => handleSelectMood(mood.id)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-primary text-on-primary shadow-2xs'
                      : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface'
                  }`}
                >
                  <span>{mood.emoji}</span>
                  <span>{mood.label}</span>
                  {active && <Check className="h-3 w-3" />}
                </button>
              );
            })}

            {currentEntry && (
              <button
                type="button"
                onClick={() => void handleDeleteCurrent()}
                title="Delete Journal Entry"
                aria-label="Delete Journal Entry"
                className="ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-surface-container text-on-surface-variant transition hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* Prompt Bar + 750-Word Goal Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/30 bg-surface-container-lowest/60 px-5 py-2 text-xs">
          <button
            type="button"
            onClick={handleInsertPrompt}
            className="inline-flex items-center gap-1.5 rounded-full bg-secondary-container/70 px-3 py-1 font-medium text-on-secondary-container transition hover:bg-secondary-container"
          >
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <span>
              Insert prompt: {WRITING_PROMPTS[promptIdx % WRITING_PROMPTS.length].slice(0, 48)}…
            </span>
          </button>

          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[11px] text-on-surface-variant">
              {words} / {DAILY_WORD_GOAL} words ({goalPercent}%)
            </span>
            <div className="h-2 w-28 overflow-hidden rounded-full bg-surface-container-highest">
              <div
                style={{ width: `${goalPercent}%` }}
                className="h-full rounded-full bg-primary transition-all duration-300"
              />
            </div>
          </div>
        </div>

        {/* Distraction-Free Editor */}
        <textarea
          value={currentEntry?.content ?? ''}
          onChange={(e) => handleContentChange(e.target.value)}
          placeholder="Clear your mind for today's Morning Pages..."
          className="min-h-0 flex-1 resize-none bg-transparent px-7 py-6 font-sans text-sm leading-relaxed text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none"
        />

        <footer className="flex shrink-0 items-center justify-between border-t border-outline-variant/40 bg-surface-container-low/60 px-6 py-2 font-mono text-xs text-on-surface-variant">
          <span className="truncate">journal/{activeDate}.md.enc.json • AES-256-GCM</span>
          <span className="shrink-0">{words} words</span>
        </footer>
      </main>
    </div>
  );
}
