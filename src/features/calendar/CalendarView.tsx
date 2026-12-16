import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  GripVertical,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { CalendarEvent, TaskItem, VaultItem } from '../../shared/types/vault';

interface CalendarViewProps {
  events: CalendarEvent[];
  tasks: TaskItem[];
  selectedEventId: string | null;
  onSelectEventId: (id: string | null) => void;
  onUpsertEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (item: Pick<VaultItem, 'id' | 'kind'>) => Promise<void>;
  onUpsertTask: (task: TaskItem) => void;
}

type CalendarMode = 'month' | 'week' | 'day';

const MIN_PANEL_WIDTH = 280;
const MAX_PANEL_WIDTH = 460;
const DEFAULT_PANEL_WIDTH = 320;

const EVENT_COLORS = [
  {
    label: 'Purple',
    value: '#7c3aed',
    chipClass: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
  },
  {
    label: 'Indigo',
    value: '#4f46e5',
    chipClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  },
  {
    label: 'Emerald',
    value: '#059669',
    chipClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  {
    label: 'Amber',
    value: '#d97706',
    chipClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  {
    label: 'Rose',
    value: '#e11d48',
    chipClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
] as const;

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function clampPanelWidth(width: number): number {
  return Math.min(MAX_PANEL_WIDTH, Math.max(MIN_PANEL_WIDTH, Math.round(width)));
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDate(iso: string): Date {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

function addMonths(base: Date, months: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth() + months, 1);
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(base.getDate(), lastDay));
  return next;
}

function startOfWeekSunday(base: Date): Date {
  return addDays(new Date(base.getFullYear(), base.getMonth(), base.getDate()), -base.getDay());
}

function formatMonthHeading(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function formatDayShort(date: Date): string {
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatDayFull(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function createEventId(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `event_${Date.now()}_${hex}`;
}

function getColorChipClass(color?: string): string {
  const found = EVENT_COLORS.find((c) => c.value === color);
  return found
    ? found.chipClass
    : 'bg-primary-container/70 text-on-primary-container border-primary/25';
}

export function CalendarView({
  events,
  tasks,
  selectedEventId,
  onSelectEventId,
  onUpsertEvent,
  onDeleteEvent,
  onUpsertTask,
}: CalendarViewProps): React.ReactElement {
  const todayIso = useMemo(() => toIsoDate(new Date()), []);

  const [mode, setMode] = useState<CalendarMode>('month');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [focusedDateIso, setFocusedDateIso] = useState<string>(() => toIsoDate(new Date()));
  const [showDueTasks, setShowDueTasks] = useState<boolean>(true);
  const [showTaskScheduler, setShowTaskScheduler] = useState<boolean>(true);

  const [panelWidth, setPanelWidth] = useState<number>(DEFAULT_PANEL_WIDTH);
  const [isResizingPanel, setIsResizingPanel] = useState<boolean>(false);

  const [draftEvent, setDraftEvent] = useState<CalendarEvent | null>(null);
  const [tagsDraft, setTagsDraft] = useState<string>('');

  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dropDateIso, setDropDateIso] = useState<string | null>(null);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId],
  );

  const activeEditorEvent = draftEvent ?? selectedEvent;
  const hasRightPanel = Boolean(activeEditorEvent) || showTaskScheduler;

  const startPanelResize = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      const startX = e.clientX;
      const initialWidth = panelWidth;
      setIsResizingPanel(true);

      const handleMouseMove = (moveEvent: MouseEvent) => {
        // Dragging left increases panel width; dragging right decreases panel width
        const deltaX = startX - moveEvent.clientX;
        setPanelWidth(clampPanelWidth(initialWidth + deltaX));
      };

      const handleMouseUp = () => {
        setIsResizingPanel(false);
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };

      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    },
    [panelWidth],
  );

  useEffect(() => {
    if (!isResizingPanel) return;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
    };
  }, [isResizingPanel]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      if (!ev.date) continue;
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
        return (a.startTime ?? '').localeCompare(b.startTime ?? '');
      });
    }
    return map;
  }, [events]);

  const tasksByDueDate = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    for (const task of tasks) {
      if (!task.dueDate) continue;
      const list = map.get(task.dueDate) ?? [];
      list.push(task);
      map.set(task.dueDate, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return a.priority.localeCompare(b.priority);
      });
    }
    return map;
  }, [tasks]);

  const unscheduledTasks = useMemo(() => tasks.filter((t) => !t.completed && !t.dueDate), [tasks]);

  const dueTasksList = useMemo(
    () =>
      tasks
        .filter((t) => Boolean(t.dueDate))
        .sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          return (a.dueDate ?? '').localeCompare(b.dueDate ?? '');
        }),
    [tasks],
  );

  const visibleDays = useMemo(() => {
    if (mode === 'day') {
      return [new Date(cursorDate.getFullYear(), cursorDate.getMonth(), cursorDate.getDate())];
    }
    if (mode === 'week') {
      const start = startOfWeekSunday(cursorDate);
      return Array.from({ length: 7 }, (_, idx) => addDays(start, idx));
    }
    const firstOfMonth = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
    const gridStart = startOfWeekSunday(firstOfMonth);
    return Array.from({ length: 42 }, (_, idx) => addDays(gridStart, idx));
  }, [mode, cursorDate]);

  const handleNavigate = (direction: -1 | 1) => {
    if (mode === 'month') {
      const next = addMonths(cursorDate, direction);
      setCursorDate(next);
      setFocusedDateIso(toIsoDate(next));
      return;
    }
    if (mode === 'week') {
      const next = addDays(cursorDate, direction * 7);
      setCursorDate(next);
      setFocusedDateIso(toIsoDate(next));
      return;
    }
    const next = addDays(cursorDate, direction);
    setCursorDate(next);
    setFocusedDateIso(toIsoDate(next));
  };

  const handleJumpToday = () => {
    const now = new Date();
    setCursorDate(now);
    setFocusedDateIso(toIsoDate(now));
  };

  const handleJumpToDate = (isoDate: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return;
    const parsed = parseIsoDate(isoDate);
    setCursorDate(parsed);
    setFocusedDateIso(isoDate);
  };

  const openNewEventModal = (dateIso: string) => {
    const now = new Date().toISOString();
    const created: CalendarEvent = {
      id: createEventId(),
      kind: 'event',
      title: '',
      date: dateIso || focusedDateIso || todayIso,
      startTime: '09:00',
      endTime: '10:00',
      allDay: false,
      location: '',
      color: EVENT_COLORS[0].value,
      tags: [],
      notes: '',
      createdAt: now,
      updatedAt: now,
    };
    setDraftEvent(created);
    setTagsDraft('');
    onSelectEventId(null);
  };

  const openExistingEvent = (ev: CalendarEvent) => {
    setDraftEvent(null);
    setTagsDraft(ev.tags.join(', '));
    onSelectEventId(ev.id);
    setFocusedDateIso(ev.date);
  };

  const handleSaveEditorEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEditorEvent) return;

    const cleanTitle = activeEditorEvent.title.trim() || 'Untitled Event';
    const parsedTags = tagsDraft
      .split(',')
      .map((t) => t.trim().replace(/^#+/, '').toLowerCase())
      .filter(Boolean);

    const stamped: CalendarEvent = {
      ...activeEditorEvent,
      title: cleanTitle,
      date: activeEditorEvent.date || focusedDateIso || todayIso,
      tags: Array.from(new Set(parsedTags)),
      updatedAt: new Date().toISOString(),
    };

    onUpsertEvent(stamped);
    setDraftEvent(null);
    onSelectEventId(stamped.id);
  };

  const handleDeleteCurrentEvent = async () => {
    if (!activeEditorEvent) return;
    const targetId = activeEditorEvent.id;
    setDraftEvent(null);
    if (selectedEventId === targetId) {
      onSelectEventId(null);
    }
    await onDeleteEvent({ id: targetId, kind: 'event' });
  };

  const handleScheduleTaskOnDate = (taskId: string, targetDateIso: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || !targetDateIso) return;
    onUpsertTask({
      ...task,
      dueDate: targetDateIso,
      updatedAt: new Date().toISOString(),
    });
    setFocusedDateIso(targetDateIso);
  };

  const handleUnscheduleTask = (task: TaskItem) => {
    const { dueDate: _omittedDate, dueTime: _omittedTime, ...rest } = task;
    onUpsertTask({
      ...rest,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleTaskComplete = (task: TaskItem) => {
    onUpsertTask({
      ...task,
      completed: !task.completed,
      updatedAt: new Date().toISOString(),
    });
  };

  const headingLabel = useMemo(() => {
    if (mode === 'day') return formatDayFull(cursorDate);
    if (mode === 'week') {
      const start = startOfWeekSunday(cursorDate);
      const end = addDays(start, 6);
      return `${formatDayShort(start)} – ${formatDayShort(end)}, ${end.getFullYear()}`;
    }
    return formatMonthHeading(cursorDate);
  }, [mode, cursorDate]);

  const renderDayCellContent = (day: Date, cellMode: CalendarMode) => {
    const iso = toIsoDate(day);
    const isToday = iso === todayIso;
    const isFocused = iso === focusedDateIso;
    const isCurrentMonth = day.getMonth() === cursorDate.getMonth();
    const isDropHere = dropDateIso === iso && Boolean(draggedTaskId);

    const dayEvents = eventsByDate.get(iso) ?? [];
    const dayTasks = showDueTasks ? (tasksByDueDate.get(iso) ?? []) : [];

    const heightClass =
      cellMode === 'month'
        ? 'min-h-[84px]'
        : cellMode === 'week'
          ? 'min-h-[210px]'
          : 'min-h-[260px]';

    return (
      <div
        key={iso}
        onClick={() => {
          setFocusedDateIso(iso);
          if (cellMode === 'month') {
            setCursorDate(day);
          }
        }}
        onDoubleClick={() => openNewEventModal(iso)}
        onDragOver={(e) => {
          if (!draggedTaskId) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dropDateIso !== iso) {
            setDropDateIso(iso);
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          if (dropDateIso === iso) {
            setDropDateIso(null);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
          setDraggedTaskId(null);
          setDropDateIso(null);
          if (taskId) {
            handleScheduleTaskOnDate(taskId, iso);
          }
        }}
        className={`group flex min-w-0 flex-col rounded-2xl border p-2 transition ${heightClass} ${
          isDropHere
            ? 'border-primary bg-primary-container/30 ring-2 ring-primary/35'
            : isFocused
              ? 'border-primary/65 bg-secondary-container/25'
              : 'border-outline-variant/40 bg-surface-container-low/75 hover:border-outline-variant hover:bg-surface-container/70'
        } ${cellMode === 'month' && !isCurrentMonth ? 'opacity-50' : 'opacity-100'}`}
      >
        <div className="mb-1 flex items-center justify-between gap-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className={`inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-semibold ${
                isToday ? 'bg-primary text-on-primary shadow-2xs' : 'text-on-surface'
              }`}
            >
              {day.getDate()}
            </span>
            {cellMode === 'week' && (
              <span className="truncate text-[11px] font-medium text-on-surface-variant">
                {WEEKDAYS_SHORT[day.getDay()]}
              </span>
            )}
            {cellMode === 'day' && (
              <span className="truncate text-xs font-medium text-on-surface-variant">{iso}</span>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openNewEventModal(iso);
            }}
            title={`Add event on ${iso}`}
            aria-label={`Add event on ${iso}`}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-on-surface-variant opacity-0 transition hover:bg-primary-container hover:text-on-primary-container group-hover:opacity-100 focus:opacity-100"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        {isDropHere && (
          <div className="mb-1 truncate rounded-xl border border-dashed border-primary bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary">
            Drop task on {iso}
          </div>
        )}

        <div className="flex-1 space-y-1 overflow-y-auto">
          {dayEvents.map((ev) => {
            const active = activeEditorEvent?.id === ev.id;
            return (
              <button
                key={ev.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openExistingEvent(ev);
                }}
                className={`flex w-full min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2 py-1 text-left text-[11px] font-medium transition ${getColorChipClass(
                  ev.color,
                )} ${active ? 'ring-2 ring-primary' : 'hover:brightness-95'}`}
              >
                <span className="truncate">{ev.title || 'Untitled Event'}</span>
                {!ev.allDay && ev.startTime && (
                  <span className="shrink-0 font-mono text-[10px] opacity-85">{ev.startTime}</span>
                )}
              </button>
            );
          })}

          {dayTasks.map((task) => (
            <div
              key={task.id}
              draggable
              onDragStart={(e) => {
                setDraggedTaskId(task.id);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', task.id);
              }}
              onDragEnd={() => {
                setDraggedTaskId(null);
                setDropDateIso(null);
              }}
              onClick={(e) => {
                e.stopPropagation();
                handleToggleTaskComplete(task);
              }}
              title="Click to toggle complete, or drag to reschedule on another date"
              className="flex min-w-0 cursor-pointer items-center gap-1.5 rounded-xl border border-outline-variant/40 bg-surface px-2 py-1 text-[11px] transition hover:border-primary/50"
            >
              {task.completed ? (
                <CheckCircle2 className="h-3 w-3 shrink-0 text-primary" />
              ) : (
                <Circle className="h-3 w-3 shrink-0 text-on-surface-variant" />
              )}
              <span
                className={`truncate ${
                  task.completed ? 'line-through text-on-surface-variant' : 'text-on-surface'
                }`}
              >
                {task.title}
              </span>
              <span className="ml-auto shrink-0 rounded bg-surface-container-highest px-1 py-0.5 font-mono text-[9px] uppercase text-on-surface-variant">
                {task.priority}
              </span>
            </div>
          ))}

          {cellMode === 'day' && dayEvents.length === 0 && dayTasks.length === 0 && (
            <div className="flex h-36 flex-col items-center justify-center rounded-2xl border border-dashed border-outline-variant/40 bg-surface/50 p-4 text-center">
              <p className="text-xs font-medium text-on-surface-variant">
                No events or due tasks scheduled for this day
              </p>
              <button
                type="button"
                onClick={() => openNewEventModal(iso)}
                className="mt-2 inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-primary-container px-3 py-1 text-xs font-semibold text-on-primary-container transition hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Event
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="Unified Calendar Workspace"
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-surface"
    >
      {/* Top Toolbar */}
      <header className="shrink-0 border-b border-outline-variant/40 bg-surface-container-low/60 px-4 py-2.5 sm:px-5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-surface-container p-1">
              <button
                type="button"
                onClick={() => handleNavigate(-1)}
                title="Previous period"
                aria-label="Previous period"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-surface-container-highest hover:text-on-surface"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleJumpToday}
                className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold text-on-surface transition hover:bg-surface-container-highest"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => handleNavigate(1)}
                title="Next period"
                aria-label="Next period"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-surface-container-highest hover:text-on-surface"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <input
              type="date"
              aria-label="Jump to date"
              value={focusedDateIso}
              onChange={(e) => handleJumpToDate(e.target.value)}
              className="shrink-0 rounded-xl border border-outline/40 bg-surface px-2.5 py-1 text-xs text-on-surface focus:border-primary focus:outline-none"
            />

            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-on-surface">{headingLabel}</h2>
              <p className="truncate text-[11px] text-on-surface-variant">
                {events.length} events • {dueTasksList.length} scheduled tasks • Double-click a day
                to add
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setShowDueTasks((prev) => !prev)}
              className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                showDueTasks
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-outline-variant/50 bg-surface text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Due Tasks
            </button>

            <button
              type="button"
              onClick={() => setShowTaskScheduler((prev) => !prev)}
              className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                showTaskScheduler
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-outline-variant/50 bg-surface text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Task Queue
            </button>

            <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-surface-container p-1 text-xs">
              {(['month', 'week', 'day'] as const).map((itemMode) => (
                <button
                  key={itemMode}
                  type="button"
                  onClick={() => setMode(itemMode)}
                  className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 font-medium capitalize transition ${
                    mode === itemMode
                      ? 'bg-primary text-on-primary shadow-2xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {itemMode}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => openNewEventModal(focusedDateIso || todayIso)}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary shadow-xs transition hover:opacity-95"
            >
              <Plus className="h-3.5 w-3.5" />
              New Event
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace: Calendar Grid + Resizable Right Panel */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="mx-auto max-w-7xl">
            {mode !== 'day' && (
              <div className="mb-2 grid grid-cols-7 gap-2 px-0.5">
                {WEEKDAYS_SHORT.map((dayName) => (
                  <div
                    key={dayName}
                    className="truncate text-center text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant"
                  >
                    {dayName}
                  </div>
                ))}
              </div>
            )}

            {mode === 'month' && (
              <div className="grid grid-cols-2 gap-2 md:grid-cols-7">
                {visibleDays.map((day) => renderDayCellContent(day, 'month'))}
              </div>
            )}

            {mode === 'week' && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-7">
                {visibleDays.map((day) => renderDayCellContent(day, 'week'))}
              </div>
            )}

            {mode === 'day' && (
              <div className="mx-auto max-w-2xl">
                {visibleDays.map((day) => renderDayCellContent(day, 'day'))}
              </div>
            )}
          </div>
        </div>

        {/* Resizable Right Panel (Event Editor OR Drag-and-Drop Task Scheduler) */}
        {hasRightPanel && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize side panel"
              tabIndex={0}
              onMouseDown={startPanelResize}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  setPanelWidth((prev) => clampPanelWidth(prev + 16));
                } else if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  setPanelWidth((prev) => clampPanelWidth(prev - 16));
                }
              }}
              title="Drag to resize panel (280px–460px)"
              className={`group relative flex w-2 shrink-0 cursor-col-resize items-center justify-center border-l border-outline-variant/40 bg-transparent transition hover:bg-primary/15 ${
                isResizingPanel ? 'bg-primary/20' : ''
              }`}
            >
              <span className="h-8 w-0.5 rounded-full bg-outline-variant/60 transition group-hover:bg-primary" />
            </div>

            {activeEditorEvent ? (
              <aside
                aria-label="Event editor"
                style={{ width: `${panelWidth}px` }}
                className="flex shrink-0 flex-col overflow-hidden bg-surface-container-low/85"
              >
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-outline-variant/40 px-3.5 py-2.5">
                  <span className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                    <CalendarDays className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span className="truncate">{draftEvent ? 'New Event' : 'Edit Event'}</span>
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    {!draftEvent && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteCurrentEvent()}
                        title="Delete Event"
                        aria-label="Delete Event"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDraftEvent(null);
                        onSelectEventId(null);
                      }}
                      aria-label="Close event panel"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-surface-container-highest hover:text-on-surface"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <form
                  onSubmit={handleSaveEditorEvent}
                  className="flex-1 space-y-3 overflow-y-auto p-3.5"
                >
                  <div>
                    <label className="mb-1 block whitespace-nowrap text-[11px] font-medium text-on-surface-variant">
                      Event Title
                    </label>
                    <input
                      type="text"
                      required
                      value={activeEditorEvent.title}
                      onChange={(e) => {
                        const nextTitle = e.target.value;
                        if (draftEvent) {
                          setDraftEvent({ ...draftEvent, title: nextTitle });
                        } else {
                          onUpsertEvent({
                            ...activeEditorEvent,
                            title: nextTitle,
                            updatedAt: new Date().toISOString(),
                          });
                        }
                      }}
                      placeholder="Design review, focus block, release..."
                      className="w-full min-w-0 rounded-xl border border-outline/40 bg-surface px-3 py-1.5 text-sm font-medium text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="min-w-0">
                      <label className="mb-1 block whitespace-nowrap text-[11px] font-medium text-on-surface-variant">
                        Date
                      </label>
                      <input
                        type="date"
                        value={activeEditorEvent.date}
                        onChange={(e) => {
                          const nextDate = e.target.value || todayIso;
                          if (draftEvent) {
                            setDraftEvent({ ...draftEvent, date: nextDate });
                          } else {
                            onUpsertEvent({
                              ...activeEditorEvent,
                              date: nextDate,
                              updatedAt: new Date().toISOString(),
                            });
                          }
                        }}
                        className="w-full min-w-0 rounded-xl border border-outline/40 bg-surface px-2 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div className="flex min-w-0 items-end pb-1.5">
                      <label className="flex cursor-pointer items-center gap-2 whitespace-nowrap text-xs font-medium text-on-surface">
                        <input
                          type="checkbox"
                          checked={activeEditorEvent.allDay}
                          onChange={(e) => {
                            const allDay = e.target.checked;
                            if (draftEvent) {
                              setDraftEvent({ ...draftEvent, allDay });
                            } else {
                              onUpsertEvent({
                                ...activeEditorEvent,
                                allDay,
                                updatedAt: new Date().toISOString(),
                              });
                            }
                          }}
                          className="h-4 w-4 shrink-0 rounded accent-primary"
                        />
                        All-day
                      </label>
                    </div>
                  </div>

                  {!activeEditorEvent.allDay && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <label className="mb-1 flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-on-surface-variant">
                          <Clock className="h-3 w-3 shrink-0" />
                          Start Time
                        </label>
                        <input
                          type="time"
                          value={activeEditorEvent.startTime ?? ''}
                          onChange={(e) => {
                            const startTime = e.target.value || undefined;
                            if (draftEvent) {
                              setDraftEvent({ ...draftEvent, startTime });
                            } else {
                              onUpsertEvent({
                                ...activeEditorEvent,
                                startTime,
                                updatedAt: new Date().toISOString(),
                              });
                            }
                          }}
                          className="w-full min-w-0 rounded-xl border border-outline/40 bg-surface px-2 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
                        />
                      </div>

                      <div className="min-w-0">
                        <label className="mb-1 flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-on-surface-variant">
                          <Clock className="h-3 w-3 shrink-0" />
                          End Time
                        </label>
                        <input
                          type="time"
                          value={activeEditorEvent.endTime ?? ''}
                          onChange={(e) => {
                            const endTime = e.target.value || undefined;
                            if (draftEvent) {
                              setDraftEvent({ ...draftEvent, endTime });
                            } else {
                              onUpsertEvent({
                                ...activeEditorEvent,
                                endTime,
                                updatedAt: new Date().toISOString(),
                              });
                            }
                          }}
                          className="w-full min-w-0 rounded-xl border border-outline/40 bg-surface px-2 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-on-surface-variant">
                      <MapPin className="h-3 w-3 shrink-0" />
                      Location
                    </label>
                    <input
                      type="text"
                      value={activeEditorEvent.location ?? ''}
                      onChange={(e) => {
                        const location = e.target.value;
                        if (draftEvent) {
                          setDraftEvent({ ...draftEvent, location });
                        } else {
                          onUpsertEvent({
                            ...activeEditorEvent,
                            location,
                            updatedAt: new Date().toISOString(),
                          });
                        }
                      }}
                      placeholder="Optional room, link, or place..."
                      className="w-full min-w-0 rounded-xl border border-outline/40 bg-surface px-3 py-1.5 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block whitespace-nowrap text-[11px] font-medium text-on-surface-variant">
                      Accent Color
                    </label>
                    <div className="flex items-center gap-2">
                      {EVENT_COLORS.map((swatch) => {
                        const selectedColor =
                          (activeEditorEvent.color ?? EVENT_COLORS[0].value) === swatch.value;
                        return (
                          <button
                            key={swatch.value}
                            type="button"
                            onClick={() => {
                              if (draftEvent) {
                                setDraftEvent({ ...draftEvent, color: swatch.value });
                              } else {
                                onUpsertEvent({
                                  ...activeEditorEvent,
                                  color: swatch.value,
                                  updatedAt: new Date().toISOString(),
                                });
                              }
                            }}
                            title={swatch.label}
                            aria-label={swatch.label}
                            style={{ backgroundColor: swatch.value }}
                            className={`h-6 w-6 shrink-0 rounded-full transition ${
                              selectedColor
                                ? 'scale-110 ring-2 ring-primary ring-offset-2 ring-offset-surface'
                                : 'opacity-80 hover:opacity-100'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block whitespace-nowrap text-[11px] font-medium text-on-surface-variant">
                      Tags (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={tagsDraft}
                      onChange={(e) => setTagsDraft(e.target.value)}
                      placeholder="focus, sprint, personal"
                      className="w-full min-w-0 rounded-xl border border-outline/40 bg-surface px-3 py-1.5 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block whitespace-nowrap text-[11px] font-medium text-on-surface-variant">
                      Notes
                    </label>
                    <textarea
                      rows={3}
                      value={activeEditorEvent.notes}
                      onChange={(e) => {
                        const notes = e.target.value;
                        if (draftEvent) {
                          setDraftEvent({ ...draftEvent, notes });
                        } else {
                          onUpsertEvent({
                            ...activeEditorEvent,
                            notes,
                            updatedAt: new Date().toISOString(),
                          });
                        }
                      }}
                      placeholder="Agenda, notes, or reminders..."
                      className="w-full min-w-0 resize-y rounded-xl border border-outline/40 bg-surface px-3 py-2 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
                    />
                  </div>

                  {draftEvent && (
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setDraftEvent(null)}
                        className="shrink-0 whitespace-nowrap rounded-xl border border-outline-variant/60 bg-surface px-3 py-1.5 text-xs font-medium text-on-surface transition hover:bg-surface-container"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="shrink-0 whitespace-nowrap rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-on-primary shadow-xs transition hover:opacity-95"
                      >
                        Save Event
                      </button>
                    </div>
                  )}
                </form>
              </aside>
            ) : (
              <aside
                aria-label="Drag-and-drop task scheduler"
                style={{ width: `${panelWidth}px` }}
                className="flex shrink-0 flex-col overflow-hidden bg-surface-container-low/80"
              >
                <div className="flex shrink-0 items-start justify-between gap-2 border-b border-outline-variant/40 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span className="truncate">Task Scheduler</span>
                    </span>
                    <p className="mt-0.5 truncate text-[11px] text-on-surface-variant">
                      Target: <span className="font-mono text-on-surface">{focusedDateIso}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTaskScheduler(false)}
                    aria-label="Hide task scheduler"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-surface-container-highest hover:text-on-surface"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5">
                  {/* Unscheduled Tasks */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <h3 className="truncate whitespace-nowrap text-xs font-semibold text-on-surface">
                        Unscheduled Tasks
                      </h3>
                      <span className="shrink-0 rounded-full bg-surface-container-highest px-2 py-0.5 font-mono text-[10px] text-on-surface-variant">
                        {unscheduledTasks.length}
                      </span>
                    </div>

                    {unscheduledTasks.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-outline-variant/50 bg-surface/60 p-3 text-center text-xs text-on-surface-variant">
                        All active tasks already have a due date.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {unscheduledTasks.map((task) => (
                          <div
                            key={task.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggedTaskId(task.id);
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', task.id);
                            }}
                            onDragEnd={() => {
                              setDraggedTaskId(null);
                              setDropDateIso(null);
                            }}
                            className="group flex min-w-0 cursor-grab items-center justify-between gap-2 rounded-xl border border-outline-variant/40 bg-surface px-2.5 py-1.5 text-xs transition hover:border-primary/50 active:cursor-grabbing"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-1.5">
                              <GripVertical className="h-3.5 w-3.5 shrink-0 text-on-surface-variant/60" />
                              <span className="truncate font-medium text-on-surface">
                                {task.title}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleScheduleTaskOnDate(task.id, focusedDateIso || todayIso)
                              }
                              title={`Schedule on ${focusedDateIso || todayIso}`}
                              className="shrink-0 whitespace-nowrap rounded-lg bg-primary-container px-2 py-0.5 text-[10px] font-semibold text-on-primary-container transition hover:opacity-90"
                            >
                              Schedule
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Scheduled Due Tasks */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <h3 className="truncate whitespace-nowrap text-xs font-semibold text-on-surface">
                        Scheduled on Calendar
                      </h3>
                      <span className="shrink-0 rounded-full bg-surface-container-highest px-2 py-0.5 font-mono text-[10px] text-on-surface-variant">
                        {dueTasksList.length}
                      </span>
                    </div>

                    {dueTasksList.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-outline-variant/50 bg-surface/60 p-3 text-center text-xs text-on-surface-variant">
                        <CalendarIcon className="mx-auto mb-1 h-4 w-4 text-primary" />
                        Drag a task onto any calendar day to schedule it.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {dueTasksList.map((task) => (
                          <div
                            key={task.id}
                            draggable
                            onDragStart={(e) => {
                              setDraggedTaskId(task.id);
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', task.id);
                            }}
                            onDragEnd={() => {
                              setDraggedTaskId(null);
                              setDropDateIso(null);
                            }}
                            className="flex min-w-0 cursor-grab items-center justify-between gap-2 rounded-xl border border-outline-variant/40 bg-surface px-2.5 py-1.5 text-xs active:cursor-grabbing"
                          >
                            <div className="min-w-0 flex-1">
                              <p
                                className={`truncate font-medium ${
                                  task.completed
                                    ? 'line-through text-on-surface-variant'
                                    : 'text-on-surface'
                                }`}
                              >
                                {task.title}
                              </p>
                              <p className="truncate font-mono text-[10px] text-on-surface-variant">
                                {task.dueDate}
                                {task.dueTime ? ` • ${task.dueTime}` : ''}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleUnscheduleTask(task)}
                              title="Remove due date"
                              aria-label="Remove due date"
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-surface-container-highest hover:text-on-surface"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </aside>
            )}
          </>
        )}
      </div>
    </section>
  );
}
