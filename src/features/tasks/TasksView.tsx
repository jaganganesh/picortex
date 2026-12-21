import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Columns3,
  Flag,
  FolderKanban,
  GripVertical,
  Hash,
  ListTodo,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { buildTaskFromQuickAdd, parseNaturalLanguageTask } from '../../shared/lib/taskParser';
import type { SubtaskItem, TaskItem, TaskPriority, VaultItem } from '../../shared/types/vault';

interface TasksViewProps {
  tasks: TaskItem[];
  selectedTaskId: string | null;
  onSelectTaskId: (id: string | null) => void;
  onUpsertTask: (task: TaskItem) => void;
  onDeleteTask: (item: Pick<VaultItem, 'id' | 'kind'>) => Promise<void>;
}

type StatusFilter = 'all' | 'active' | 'completed';
type ViewMode = 'list' | 'board';

const PRIORITIES: TaskPriority[] = ['p1', 'p2', 'p3', 'p4'];

const PRIORITY_RANK: Record<TaskPriority, number> = {
  p1: 1,
  p2: 2,
  p3: 3,
  p4: 4,
};

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  p1: 'P1 • Urgent',
  p2: 'P2 • High',
  p3: 'P3 • Medium',
  p4: 'P4 • Low',
};

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  p1: 'bg-red-500/15 text-red-700 dark:text-red-300',
  p2: 'bg-primary-container text-on-primary-container',
  p3: 'bg-secondary-container text-on-secondary-container',
  p4: 'bg-surface-container-highest text-on-surface-variant',
};

function createSubtaskId(): string {
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `sub_${Date.now()}_${hex}`;
}

export function TasksView({
  tasks,
  selectedTaskId,
  onSelectTaskId,
  onUpsertTask,
  onDeleteTask,
}: TasksViewProps): React.ReactElement {
  const [quickInput, setQuickInput] = useState('');
  const [defaultPriority, setDefaultPriority] = useState<TaskPriority>('p2');
  const [defaultProject, setDefaultProject] = useState('Inbox');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [subtaskDraft, setSubtaskDraft] = useState('');

  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dropTargetTaskId, setDropTargetTaskId] = useState<string | null>(null);
  const [dropTargetPriority, setDropTargetPriority] = useState<TaskPriority | null>(null);

  const parsedPreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    return parseNaturalLanguageTask(quickInput, {
      priority: defaultPriority,
      project: defaultProject,
    });
  }, [quickInput, defaultPriority, defaultProject]);

  const projects = useMemo(() => {
    const set = new Set<string>(['Inbox']);
    for (const t of tasks) {
      if (t.project?.trim()) set.add(t.project.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [tasks]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId],
  );

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;

    const task = buildTaskFromQuickAdd(quickInput, {
      priority: defaultPriority,
      project: defaultProject,
    });

    onUpsertTask(task);
    onSelectTaskId(task.id);
    setQuickInput('');
    setSubtaskDraft('');
  };

  const handleToggleComplete = (task: TaskItem, forceCompleted?: boolean) => {
    const nextCompleted = typeof forceCompleted === 'boolean' ? forceCompleted : !task.completed;
    onUpsertTask({
      ...task,
      completed: nextCompleted,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleUpdateSelected = (patch: Partial<TaskItem>) => {
    if (!selectedTask) return;
    onUpsertTask({
      ...selectedTask,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask) return;
    const title = subtaskDraft.trim();
    if (!title) return;

    const nextSubtasks: SubtaskItem[] = [
      ...selectedTask.subtasks,
      {
        id: createSubtaskId(),
        title,
        completed: false,
      },
    ];

    handleUpdateSelected({ subtasks: nextSubtasks });
    setSubtaskDraft('');
  };

  const handleToggleSubtask = (subtaskId: string) => {
    if (!selectedTask) return;
    const nextSubtasks = selectedTask.subtasks.map((st) =>
      st.id === subtaskId ? { ...st, completed: !st.completed } : st,
    );
    handleUpdateSelected({ subtasks: nextSubtasks });
  };

  const handleDeleteSubtask = (subtaskId: string) => {
    if (!selectedTask) return;
    const nextSubtasks = selectedTask.subtasks.filter((st) => st.id !== subtaskId);
    handleUpdateSelected({ subtasks: nextSubtasks });
  };

  const clearDragState = () => {
    setDraggedTaskId(null);
    setDropTargetTaskId(null);
    setDropTargetPriority(null);
  };

  const handleConvertTaskToSubtask = async (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const sourceTask = tasks.find((t) => t.id === sourceId);
    const targetTask = tasks.find((t) => t.id === targetId);
    if (!sourceTask || !targetTask) return;

    const now = new Date().toISOString();
    const promotedSubtasks: SubtaskItem[] = [
      {
        id: createSubtaskId(),
        title: sourceTask.title,
        completed: sourceTask.completed,
      },
      ...sourceTask.subtasks.map((st) => ({
        ...st,
        id: st.id || createSubtaskId(),
      })),
    ];

    const mergedNotes = sourceTask.notes.trim()
      ? [targetTask.notes.trim(), sourceTask.notes.trim()].filter(Boolean).join('\n\n')
      : targetTask.notes;

    onUpsertTask({
      ...targetTask,
      subtasks: [...targetTask.subtasks, ...promotedSubtasks],
      notes: mergedNotes,
      updatedAt: now,
    });

    if (selectedTaskId === sourceTask.id) {
      onSelectTaskId(targetTask.id);
    }

    await onDeleteTask({ id: sourceTask.id, kind: 'task' });
  };

  const handleMoveTaskToPriority = (taskId: string, nextPriority: TaskPriority) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    if (task.priority === nextPriority && !task.completed) return;

    onUpsertTask({
      ...task,
      priority: nextPriority,
      completed: false,
      updatedAt: new Date().toISOString(),
    });
  };

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return [...tasks]
      .filter((task) => {
        if (statusFilter === 'active' && task.completed) return false;
        if (statusFilter === 'completed' && !task.completed) return false;
        if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
        if (projectFilter !== 'all' && (task.project || 'Inbox') !== projectFilter) return false;
        if (!q) return true;
        return (
          task.title.toLowerCase().includes(q) ||
          task.project.toLowerCase().includes(q) ||
          task.notes.toLowerCase().includes(q) ||
          task.tags.some((t) => t.toLowerCase().includes(q)) ||
          task.subtasks.some((s) => s.title.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (pDiff !== 0) return pDiff;
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
          return a.dueDate.localeCompare(b.dueDate);
        }
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [tasks, statusFilter, priorityFilter, projectFilter, searchQuery]);

  const activeCount = useMemo(() => tasks.filter((t) => !t.completed).length, [tasks]);
  const completedCount = tasks.length - activeCount;

  const boardColumns = useMemo(() => {
    return PRIORITIES.map((priority) => ({
      priority,
      title: PRIORITY_LABELS[priority],
      items: filteredTasks.filter((t) => t.priority === priority),
    }));
  }, [filteredTasks]);

  const renderTaskCard = (task: TaskItem, compact = false) => {
    const isSelected = task.id === selectedTaskId;
    const isDragging = draggedTaskId === task.id;
    const isDropTarget = dropTargetTaskId === task.id && draggedTaskId !== task.id;
    const completedSubtasks = task.subtasks.filter((s) => s.completed).length;

    return (
      <div
        key={task.id}
        draggable
        onDragStart={(e) => {
          setDraggedTaskId(task.id);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', task.id);
        }}
        onDragOver={(e) => {
          if (!draggedTaskId || draggedTaskId === task.id) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'move';
          if (dropTargetTaskId !== task.id) {
            setDropTargetTaskId(task.id);
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          if (dropTargetTaskId === task.id) {
            setDropTargetTaskId(null);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const sourceId = e.dataTransfer.getData('text/plain') || draggedTaskId;
          clearDragState();
          if (sourceId && sourceId !== task.id) {
            void handleConvertTaskToSubtask(sourceId, task.id);
          }
        }}
        onDragEnd={clearDragState}
        onClick={() => onSelectTaskId(task.id)}
        className={`group flex cursor-pointer items-start justify-between gap-2 rounded-2xl border p-3 transition ${
          isDropTarget
            ? 'border-primary bg-primary-container/35 ring-2 ring-primary/40'
            : isSelected
              ? 'border-primary/70 bg-secondary-container/45'
              : 'border-outline-variant/40 bg-surface-container-low hover:border-outline-variant hover:bg-surface-container'
        } ${isDragging ? 'opacity-50' : 'opacity-100'}`}
      >
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <span
            title="Drag onto another task to make it a subtask, or onto a P1–P4 column"
            className="mt-0.5 shrink-0 cursor-grab text-on-surface-variant/50 transition group-hover:text-on-surface-variant active:cursor-grabbing"
          >
            <GripVertical className="h-4 w-4" />
          </span>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleToggleComplete(task);
            }}
            aria-label={task.completed ? 'Mark task incomplete' : 'Mark task complete'}
            className="mt-0.5 shrink-0 text-primary transition hover:scale-105"
          >
            {task.completed ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <Circle className="h-4 w-4 text-on-surface-variant group-hover:text-primary" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <p
              className={`text-sm font-medium leading-snug ${
                compact ? 'line-clamp-2' : 'truncate'
              } ${
                task.completed
                  ? 'text-on-surface-variant line-through opacity-75'
                  : 'text-on-surface'
              }`}
            >
              {task.title}
            </p>

            {isDropTarget && (
              <p className="mt-1 text-[10px] font-semibold text-primary">Drop to add as subtask</p>
            )}

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-on-surface-variant">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                  PRIORITY_STYLES[task.priority]
                }`}
              >
                <Flag className="h-2.5 w-2.5" />
                {task.priority}
              </span>

              <span className="inline-flex items-center gap-1 rounded-full bg-surface-container-highest px-2 py-0.5 font-medium">
                <FolderKanban className="h-3 w-3 text-primary" />
                {task.project || 'Inbox'}
              </span>

              {task.dueDate && (
                <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                  <Calendar className="h-3 w-3" />
                  {task.dueDate}
                  {task.dueTime ? ` ${task.dueTime}` : ''}
                </span>
              )}

              {task.subtasks.length > 0 && (
                <span className="rounded-full bg-surface-container-highest px-2 py-0.5 font-mono text-[10px]">
                  {completedSubtasks}/{task.subtasks.length} subtasks
                </span>
              )}

              {task.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary"
                >
                  <Hash className="h-2.5 w-2.5" />
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void onDeleteTask({ id: task.id, kind: 'task' });
          }}
          title="Delete Task"
          aria-label="Delete Task"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-on-surface-variant opacity-70 transition hover:bg-red-500/15 hover:text-red-600 group-hover:opacity-100 dark:hover:text-red-400"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  };

  return (
    <section
      aria-label="Tasks Workspace"
      className="flex h-full w-full flex-col overflow-hidden bg-surface"
    >
      {/* Top Header & Quick-Add Bar */}
      <header className="border-b border-outline-variant/40 bg-surface-container-low/60 px-5 py-3.5">
        <div className="mx-auto max-w-7xl space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-on-surface">Tasks</h2>
              <p className="text-xs text-on-surface-variant">
                {activeCount} active • {completedCount} completed • Drag a task onto another task
                for subtasks, or onto P1–P4 columns in Board view
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-full bg-surface-container p-1 text-xs">
                {(['all', 'active', 'completed'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`rounded-full px-3 py-1 font-medium capitalize transition ${
                      statusFilter === tab
                        ? 'bg-primary text-on-primary shadow-2xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 rounded-full bg-surface-container p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-medium transition ${
                    viewMode === 'list'
                      ? 'bg-primary text-on-primary shadow-2xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <ListTodo className="h-3.5 w-3.5" />
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('board')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-medium transition ${
                    viewMode === 'board'
                      ? 'bg-primary text-on-primary shadow-2xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Columns3 className="h-3.5 w-3.5" />
                  Board
                </button>
              </div>
            </div>
          </div>

          {/* Natural Language Quick Add */}
          <form onSubmit={handleAddTask} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="Quick add: e.g. Ship Kanban & subtasks tomorrow 14:00 p1 #tasks @Picortex"
              className="min-w-[240px] flex-1 rounded-2xl border border-outline/40 bg-surface px-3.5 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
            />

            <select
              aria-label="Default task priority"
              value={defaultPriority}
              onChange={(e) => setDefaultPriority(e.target.value as TaskPriority)}
              className="rounded-2xl border border-outline/40 bg-surface px-3 py-2 text-xs font-semibold uppercase text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="p1">P1</option>
              <option value="p2">P2</option>
              <option value="p3">P3</option>
              <option value="p4">P4</option>
            </select>

            <input
              type="text"
              value={defaultProject}
              onChange={(e) => setDefaultProject(e.target.value)}
              placeholder="Project"
              aria-label="Default task project"
              className="w-28 rounded-2xl border border-outline/40 bg-surface px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
            />

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-2xl bg-primary px-4 py-2 text-xs font-semibold text-on-primary shadow-xs transition hover:opacity-95"
            >
              <Plus className="h-4 w-4" />
              Add Task
            </button>
          </form>

          {/* Live Parser Preview Chips */}
          {parsedPreview && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-on-surface-variant">
              <span className="inline-flex items-center gap-1 font-medium text-primary">
                <Sparkles className="h-3 w-3" />
                Parsed:
              </span>
              <span className="rounded-full bg-surface-container-highest px-2.5 py-0.5 font-medium text-on-surface">
                {parsedPreview.title}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                  PRIORITY_STYLES[parsedPreview.priority]
                }`}
              >
                {parsedPreview.priority}
              </span>
              <span className="rounded-full bg-surface-container-highest px-2 py-0.5">
                @{parsedPreview.project}
              </span>
              {parsedPreview.dueDate && (
                <span className="rounded-full bg-surface-container-highest px-2 py-0.5 font-mono text-[10px]">
                  {parsedPreview.dueDate}
                  {parsedPreview.dueTime ? ` ${parsedPreview.dueTime}` : ''}
                </span>
              )}
              {parsedPreview.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {/* Filter & Search Row */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-2xl bg-surface-container px-3 py-1.5">
              <Search className="h-3.5 w-3.5 text-on-surface-variant" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, notes, subtasks, project, or #tag..."
                className="min-w-0 flex-1 bg-transparent text-xs text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
              className="rounded-2xl border border-outline-variant/50 bg-surface px-3 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="all">All Priorities</option>
              <option value="p1">P1 Urgent</option>
              <option value="p2">P2 High</option>
              <option value="p3">P3 Medium</option>
              <option value="p4">P4 Low</option>
            </select>

            <select
              aria-label="Filter by project"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="rounded-2xl border border-outline-variant/50 bg-surface px-3 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="all">All Projects</option>
              {projects.map((proj) => (
                <option key={proj} value={proj}>
                  {proj}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      {/* Main Content: List or 4-Column Priority Board + Optional Task Detail & Subtask Inspector */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="min-w-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="mx-auto max-w-7xl">
            {viewMode === 'list' ? (
              filteredTasks.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-outline-variant/60 bg-surface-container-low/50 p-10 text-center">
                  <p className="text-sm font-medium text-on-surface">No tasks match your filters</p>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    Add a task above or clear your active filters.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredTasks.map((task) => renderTaskCard(task, false))}
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
                {boardColumns.map((col) => {
                  const isColumnDropTarget = dropTargetPriority === col.priority;

                  return (
                    <div
                      key={col.priority}
                      onDragOver={(e) => {
                        if (!draggedTaskId) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dropTargetPriority !== col.priority) {
                          setDropTargetPriority(col.priority);
                        }
                      }}
                      onDragLeave={(e) => {
                        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                        if (dropTargetPriority === col.priority) {
                          setDropTargetPriority(null);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const sourceId = e.dataTransfer.getData('text/plain') || draggedTaskId;
                        clearDragState();
                        if (sourceId) {
                          handleMoveTaskToPriority(sourceId, col.priority);
                        }
                      }}
                      className={`flex min-h-[260px] flex-col rounded-3xl border p-3.5 transition ${
                        isColumnDropTarget
                          ? 'border-primary bg-primary-container/25 ring-2 ring-primary/30'
                          : 'border-outline-variant/40 bg-surface-container-low/70'
                      }`}
                    >
                      <div className="mb-3 flex items-center justify-between px-1">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                            PRIORITY_STYLES[col.priority]
                          }`}
                        >
                          {col.title}
                        </span>
                        <span className="rounded-full bg-surface-container-highest px-2 py-0.5 font-mono text-[11px] text-on-surface">
                          {col.items.length}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {col.items.length === 0 ? (
                          <div className="rounded-2xl border border-dashed border-outline-variant/40 p-5 text-center text-xs text-on-surface-variant/75">
                            Drop task here for {col.priority.toUpperCase()}
                          </div>
                        ) : (
                          col.items.map((task) => renderTaskCard(task, true))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Detail & Subtasks Pane */}
        {selectedTask && (
          <aside
            aria-label="Task details and subtasks"
            className="flex w-80 shrink-0 flex-col border-l border-outline-variant/40 bg-surface-container-low/80 lg:w-96"
          >
            <div className="flex items-center justify-between border-b border-outline-variant/40 px-4 py-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                Task Details & Subtasks
              </span>
              <button
                type="button"
                onClick={() => onSelectTaskId(null)}
                aria-label="Close task details"
                className="flex h-7 w-7 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-surface-container-highest hover:text-on-surface"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-on-surface-variant">
                  Title
                </label>
                <input
                  type="text"
                  value={selectedTask.title}
                  onChange={(e) => handleUpdateSelected({ title: e.target.value })}
                  className="w-full rounded-xl border border-outline/40 bg-surface px-3 py-2 text-sm font-medium text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-on-surface-variant">
                    Priority
                  </label>
                  <select
                    value={selectedTask.priority}
                    onChange={(e) =>
                      handleUpdateSelected({ priority: e.target.value as TaskPriority })
                    }
                    className="w-full rounded-xl border border-outline/40 bg-surface px-2.5 py-1.5 text-xs font-semibold uppercase text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="p1">P1</option>
                    <option value="p2">P2</option>
                    <option value="p3">P3</option>
                    <option value="p4">P4</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-on-surface-variant">
                    Project
                  </label>
                  <input
                    type="text"
                    value={selectedTask.project}
                    onChange={(e) => handleUpdateSelected({ project: e.target.value })}
                    className="w-full rounded-xl border border-outline/40 bg-surface px-2.5 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-on-surface-variant">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={selectedTask.dueDate ?? ''}
                    onChange={(e) => handleUpdateSelected({ dueDate: e.target.value || undefined })}
                    className="w-full rounded-xl border border-outline/40 bg-surface px-2.5 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-on-surface-variant">
                    <Clock className="h-3 w-3" />
                    Due Time
                  </label>
                  <input
                    type="time"
                    value={selectedTask.dueTime ?? ''}
                    onChange={(e) => handleUpdateSelected({ dueTime: e.target.value || undefined })}
                    className="w-full rounded-xl border border-outline/40 bg-surface px-2.5 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* Subtasks Section */}
              <div className="rounded-2xl border border-outline-variant/40 bg-surface p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-on-surface">Subtasks</span>
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    {selectedTask.subtasks.filter((s) => s.completed).length}/
                    {selectedTask.subtasks.length}
                  </span>
                </div>

                <form onSubmit={handleAddSubtask} className="mb-2.5 flex gap-1.5">
                  <input
                    type="text"
                    value={subtaskDraft}
                    onChange={(e) => setSubtaskDraft(e.target.value)}
                    placeholder="Add subtask..."
                    className="min-w-0 flex-1 rounded-xl border border-outline/40 bg-surface-container-low px-2.5 py-1.5 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary transition hover:opacity-95"
                  >
                    Add
                  </button>
                </form>

                {selectedTask.subtasks.length === 0 ? (
                  <p className="text-xs text-on-surface-variant/75">No subtasks yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {selectedTask.subtasks.map((st) => (
                      <li
                        key={st.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-surface-container-low px-2.5 py-1.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleSubtask(st.id)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          {st.completed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />
                          ) : (
                            <Circle className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" />
                          )}
                          <span
                            className={`truncate ${
                              st.completed
                                ? 'line-through text-on-surface-variant'
                                : 'text-on-surface'
                            }`}
                          >
                            {st.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubtask(st.id)}
                          aria-label="Delete subtask"
                          className="text-on-surface-variant transition hover:text-red-600 dark:hover:text-red-400"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Notes Field */}
              <div>
                <label className="mb-1 block text-[11px] font-medium text-on-surface-variant">
                  Task Notes
                </label>
                <textarea
                  rows={4}
                  value={selectedTask.notes}
                  onChange={(e) => handleUpdateSelected({ notes: e.target.value })}
                  placeholder="Context, links, or details..."
                  className="w-full resize-y rounded-xl border border-outline/40 bg-surface px-3 py-2 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
