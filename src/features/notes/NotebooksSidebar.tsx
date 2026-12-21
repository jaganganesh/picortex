import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  BookMarked,
  Check,
  ChevronDown,
  ChevronRight,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Hash,
  Inbox,
  Layers,
  LayoutTemplate,
  Pencil,
  Pin,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { isNoteInTemplateNotebook, TEMPLATE_NOTEBOOK_NAME } from '../../shared/lib/noteTemplates';
import type { NoteItem } from '../../shared/types/vault';

export const INBOX_NOTEBOOK_NAME = 'Inbox';

export type NotesFilter =
  | { kind: 'all' }
  | { kind: 'pinned' }
  | { kind: 'notebook'; notebook: string }
  | { kind: 'tag'; tag: string };

export type NotebookSortMode = 'az' | 'za' | 'count' | 'manual';

interface NotebooksSidebarProps {
  notes: NoteItem[];
  extraNotebooks: string[];
  filter: NotesFilter;
  onSelectFilter: (filter: NotesFilter) => void;
  onCreateNotebook: (fullPath: string) => void;
  onRenameNotebook: (oldPath: string, newPath: string) => void;
  onDeleteNotebook: (folderPath: string, deleteNotes: boolean) => void;
  onMoveNoteToNotebook: (noteId: string, targetNotebook: string) => void;
}

interface TreeNode {
  name: string;
  fullPath: string;
  directCount: number;
  totalCount: number;
  children: TreeNode[];
}

const SORT_STORAGE_KEY = 'picortex_notebook_sort_mode';
const ORDER_STORAGE_KEY = 'picortex_notebook_manual_order';
const TAGS_COLLAPSED_KEY = 'picortex_tags_section_collapsed';

const SORT_LABELS: Record<NotebookSortMode, string> = {
  az: 'A → Z',
  za: 'Z → A',
  count: 'Most Notes',
  manual: 'Manual',
};

const SORT_SEQUENCE: NotebookSortMode[] = ['az', 'za', 'count', 'manual'];

function normalizeFolderPath(raw: string): string {
  return raw
    .split('/')
    .map((seg) => seg.trim())
    .filter(Boolean)
    .join('/');
}

function isPinnedSystemNotebook(path: string): boolean {
  return path === INBOX_NOTEBOOK_NAME || path === TEMPLATE_NOTEBOOK_NAME;
}

export function NotebooksSidebar({
  notes,
  extraNotebooks,
  filter,
  onSelectFilter,
  onCreateNotebook,
  onRenameNotebook,
  onDeleteNotebook,
  onMoveNoteToNotebook,
}: NotebooksSidebarProps): React.ReactElement {
  const [creatingParentPath, setCreatingParentPath] = useState<string | null>(null);
  const [draftNotebook, setDraftNotebook] = useState('');

  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(() => new Set());
  const [tagsCollapsed, setTagsCollapsed] = useState<boolean>(() => {
    return localStorage.getItem(TAGS_COLLAPSED_KEY) === 'true';
  });
  const [sortMode, setSortMode] = useState<NotebookSortMode>(() => {
    const saved = localStorage.getItem(SORT_STORAGE_KEY) as NotebookSortMode | null;
    return saved && SORT_SEQUENCE.includes(saved) ? saved : 'az';
  });
  const [manualOrder, setManualOrder] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(ORDER_STORAGE_KEY) ?? '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [draggedFolder, setDraggedFolder] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{
    targetPath: string;
    position: 'inside' | 'before' | 'after' | 'root';
  } | null>(null);

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    folderPath: string;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    folderPath: string;
    affectedNotes: number;
  } | null>(null);

  const sidebarRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    localStorage.setItem(SORT_STORAGE_KEY, sortMode);
  }, [sortMode]);

  useEffect(() => {
    localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(manualOrder));
  }, [manualOrder]);

  useEffect(() => {
    localStorage.setItem(TAGS_COLLAPSED_KEY, String(tagsCollapsed));
  }, [tagsCollapsed]);

  useEffect(() => {
    if (!contextMenu) return;
    const handleClose = () => setContextMenu(null);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('mousedown', handleClose);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleClose);
      window.removeEventListener('keydown', handleKey);
    };
  }, [contextMenu]);

  const { inboxNode, customRoots, templateNode, allRoots, directCountsMap } = useMemo(() => {
    const directMap = new Map<string, number>();
    const allPaths = new Set<string>([INBOX_NOTEBOOK_NAME, TEMPLATE_NOTEBOOK_NAME]);

    for (const extra of extraNotebooks) {
      const clean = normalizeFolderPath(extra);
      if (clean && clean !== 'General') allPaths.add(clean);
    }

    for (const note of notes) {
      const raw = normalizeFolderPath(note.notebook || INBOX_NOTEBOOK_NAME);
      const clean = !raw || raw === 'General' ? INBOX_NOTEBOOK_NAME : raw;
      allPaths.add(clean);
      directMap.set(clean, (directMap.get(clean) ?? 0) + 1);
    }

    const expandedPaths = new Set<string>();
    for (const path of allPaths) {
      const segments = path.split('/');
      for (let i = 1; i <= segments.length; i += 1) {
        expandedPaths.add(segments.slice(0, i).join('/'));
      }
    }

    const nodeMap = new Map<string, TreeNode>();
    for (const path of expandedPaths) {
      const segments = path.split('/');
      nodeMap.set(path, {
        name: segments[segments.length - 1] ?? path,
        fullPath: path,
        directCount: directMap.get(path) ?? 0,
        totalCount: directMap.get(path) ?? 0,
        children: [],
      });
    }

    const roots: TreeNode[] = [];
    for (const [path, node] of nodeMap.entries()) {
      const lastSlash = path.lastIndexOf('/');
      if (lastSlash === -1) {
        roots.push(node);
      } else {
        const parentPath = path.slice(0, lastSlash);
        const parentNode = nodeMap.get(parentPath);
        if (parentNode) {
          parentNode.children.push(node);
        } else {
          roots.push(node);
        }
      }
    }

    const orderIndex = new Map<string, number>();
    manualOrder.forEach((p, idx) => orderIndex.set(p, idx));

    const computeTotalsAndSort = (nodes: TreeNode[]): number => {
      let sum = 0;
      for (const n of nodes) {
        const childSum = computeTotalsAndSort(n.children);
        n.totalCount = n.directCount + childSum;
        sum += n.totalCount;
      }

      nodes.sort((a, b) => {
        if (sortMode === 'az') return a.name.localeCompare(b.name);
        if (sortMode === 'za') return b.name.localeCompare(a.name);
        if (sortMode === 'count') {
          if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
          return a.name.localeCompare(b.name);
        }
        const idxA = orderIndex.get(a.fullPath) ?? Number.MAX_SAFE_INTEGER;
        const idxB = orderIndex.get(b.fullPath) ?? Number.MAX_SAFE_INTEGER;
        if (idxA !== idxB) return idxA - idxB;
        return a.name.localeCompare(b.name);
      });

      return sum;
    };

    computeTotalsAndSort(roots);

    const inbox = roots.find((r) => r.fullPath === INBOX_NOTEBOOK_NAME) ?? {
      name: INBOX_NOTEBOOK_NAME,
      fullPath: INBOX_NOTEBOOK_NAME,
      directCount: 0,
      totalCount: 0,
      children: [],
    };
    const template = roots.find((r) => r.fullPath === TEMPLATE_NOTEBOOK_NAME) ?? {
      name: TEMPLATE_NOTEBOOK_NAME,
      fullPath: TEMPLATE_NOTEBOOK_NAME,
      directCount: 0,
      totalCount: 0,
      children: [],
    };
    const custom = roots.filter((r) => !isPinnedSystemNotebook(r.fullPath));

    return {
      inboxNode: inbox,
      customRoots: custom,
      templateNode: template,
      allRoots: [inbox, ...custom, template],
      directCountsMap: directMap,
    };
  }, [notes, extraNotebooks, sortMode, manualOrder]);

  const sortedTags = useMemo(() => {
    const tagCounts = new Map<string, number>();
    for (const note of notes) {
      for (const rawTag of note.tags) {
        const tag = rawTag.trim();
        if (tag) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(tagCounts.entries()).sort((a, b) => b[1] - a[1]);
  }, [notes]);

  const allNonTemplateNotesCount = useMemo(
    () => notes.filter((n) => !isNoteInTemplateNotebook(n.notebook)).length,
    [notes],
  );

  const pinnedCount = useMemo(() => notes.filter((n) => n.pinned).length, [notes]);

  const toggleCollapse = (path: string) => {
    setCollapsedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleCycleSort = () => {
    const idx = SORT_SEQUENCE.indexOf(sortMode);
    const next = SORT_SEQUENCE[(idx + 1) % SORT_SEQUENCE.length] ?? 'az';
    setSortMode(next);
  };

  const startCreatingFolder = (parentPath: string) => {
    setCreatingParentPath(parentPath);
    setDraftNotebook('');
    if (parentPath) {
      setCollapsedPaths((prev) => {
        const next = new Set(prev);
        next.delete(parentPath);
        return next;
      });
    }
  };

  const handleCommitCreateNotebook = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSegment = normalizeFolderPath(draftNotebook);
    if (!cleanedSegment || creatingParentPath === null) return;

    const fullPath = creatingParentPath
      ? `${creatingParentPath}/${cleanedSegment}`
      : cleanedSegment;

    onCreateNotebook(fullPath);
    onSelectFilter({ kind: 'notebook', notebook: fullPath });
    setCreatingParentPath(null);
    setDraftNotebook('');
  };

  const startRenamingFolder = (folderPath: string) => {
    const leafName = folderPath.split('/').pop() ?? folderPath;
    setRenamingPath(folderPath);
    setRenameDraft(leafName);
  };

  const handleCommitRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingPath) return;
    const cleanLeaf = renameDraft.replace(/\//g, '-').trim();
    if (!cleanLeaf) {
      setRenamingPath(null);
      return;
    }

    const lastSlash = renamingPath.lastIndexOf('/');
    const parentPrefix = lastSlash === -1 ? '' : renamingPath.slice(0, lastSlash);
    const nextFullPath = parentPrefix ? `${parentPrefix}/${cleanLeaf}` : cleanLeaf;

    if (nextFullPath !== renamingPath) {
      onRenameNotebook(renamingPath, nextFullPath);
      setManualOrder((prev) =>
        prev.map((p) =>
          p === renamingPath
            ? nextFullPath
            : p.startsWith(`${renamingPath}/`)
              ? `${nextFullPath}${p.slice(renamingPath.length)}`
              : p,
        ),
      );
    }
    setRenamingPath(null);
    setRenameDraft('');
  };

  const countAffectedNotes = (folderPath: string): number => {
    let total = 0;
    for (const [path, count] of directCountsMap.entries()) {
      if (path === folderPath || path.startsWith(`${folderPath}/`)) {
        total += count;
      }
    }
    return total;
  };

  const handleRequestDeleteFolder = (folderPath: string) => {
    if (isPinnedSystemNotebook(folderPath)) return;
    const affected = countAffectedNotes(folderPath);
    if (affected === 0) {
      onDeleteNotebook(folderPath, false);
    } else {
      setDeleteTarget({ folderPath, affectedNotes: affected });
    }
  };

  const handleFolderDragStart = (e: React.DragEvent, folderPath: string) => {
    if (isPinnedSystemNotebook(folderPath)) {
      e.preventDefault();
      return;
    }
    e.stopPropagation();
    setDraggedFolder(folderPath);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/x-picortex-folder', folderPath);
  };

  const handleFolderDragOver = (e: React.DragEvent, targetPath: string) => {
    const hasNote = e.dataTransfer.types.includes('application/x-picortex-note');
    const hasFolder = e.dataTransfer.types.includes('application/x-picortex-folder');
    if (!hasNote && !hasFolder) return;

    e.preventDefault();
    e.stopPropagation();

    if (hasNote) {
      setDropIndicator({ targetPath, position: 'inside' });
      return;
    }

    if (
      draggedFolder &&
      (draggedFolder === targetPath || targetPath.startsWith(`${draggedFolder}/`))
    ) {
      setDropIndicator(null);
      return;
    }

    if (isPinnedSystemNotebook(targetPath)) {
      setDropIndicator({ targetPath, position: 'inside' });
      return;
    }

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const offsetY = e.clientY - rect.top;
    const ratio = offsetY / Math.max(rect.height, 1);

    if (ratio < 0.24) {
      setDropIndicator({ targetPath, position: 'before' });
    } else if (ratio > 0.76) {
      setDropIndicator({ targetPath, position: 'after' });
    } else {
      setDropIndicator({ targetPath, position: 'inside' });
    }
  };

  const handleFolderDrop = (e: React.DragEvent, targetPath: string) => {
    e.preventDefault();
    e.stopPropagation();

    const droppedNoteId = e.dataTransfer.getData('application/x-picortex-note');
    if (droppedNoteId) {
      onMoveNoteToNotebook(droppedNoteId, targetPath);
      setDropIndicator(null);
      return;
    }

    const sourceFolder = e.dataTransfer.getData('application/x-picortex-folder') || draggedFolder;
    const currentDrop = dropIndicator;
    setDraggedFolder(null);
    setDropIndicator(null);

    if (!sourceFolder || isPinnedSystemNotebook(sourceFolder)) return;
    if (sourceFolder === targetPath || targetPath.startsWith(`${sourceFolder}/`)) return;

    const leafName = sourceFolder.split('/').pop() ?? sourceFolder;
    const pos = isPinnedSystemNotebook(targetPath) ? 'inside' : (currentDrop?.position ?? 'inside');

    if (pos === 'inside') {
      const nextPath = `${targetPath}/${leafName}`;
      if (nextPath !== sourceFolder) {
        onRenameNotebook(sourceFolder, nextPath);
        setCollapsedPaths((prev) => {
          const next = new Set(prev);
          next.delete(targetPath);
          return next;
        });
      }
      return;
    }

    const targetParentSlash = targetPath.lastIndexOf('/');
    const targetParent = targetParentSlash === -1 ? '' : targetPath.slice(0, targetParentSlash);
    const effectiveSourcePath = targetParent ? `${targetParent}/${leafName}` : leafName;

    if (effectiveSourcePath !== sourceFolder) {
      onRenameNotebook(sourceFolder, effectiveSourcePath);
    }

    setSortMode('manual');
    setManualOrder((prev) => {
      const allKnown = new Set<string>(prev);
      const collectPaths = (nodes: TreeNode[]) => {
        for (const n of nodes) {
          allKnown.add(n.fullPath);
          collectPaths(n.children);
        }
      };
      collectPaths(allRoots);

      const list = Array.from(allKnown).filter((p) => p !== effectiveSourcePath);
      const targetIdx = list.indexOf(targetPath);
      if (targetIdx === -1) {
        list.push(effectiveSourcePath);
      } else {
        const insertIdx = pos === 'before' ? targetIdx : targetIdx + 1;
        list.splice(insertIdx, 0, effectiveSourcePath);
      }
      return list;
    });
  };

  const handleRootHeaderDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const sourceFolder = e.dataTransfer.getData('application/x-picortex-folder') || draggedFolder;
    setDraggedFolder(null);
    setDropIndicator(null);
    if (!sourceFolder || !sourceFolder.includes('/')) return;

    const leafName = sourceFolder.split('/').pop() ?? sourceFolder;
    if (leafName && leafName !== sourceFolder) {
      onRenameNotebook(sourceFolder, leafName);
    }
  };

  const renderTreeNode = (node: TreeNode, depth: number): React.ReactElement => {
    const active = filter.kind === 'notebook' && filter.notebook === node.fullPath;
    const hasChildren = node.children.length > 0;
    const isCollapsed = collapsedPaths.has(node.fullPath);
    const isRenaming = renamingPath === node.fullPath;
    const isCreatingInside = creatingParentPath === node.fullPath;
    const isInboxRoot = node.fullPath === INBOX_NOTEBOOK_NAME;
    const isTemplateRoot = node.fullPath === TEMPLATE_NOTEBOOK_NAME;

    const isDropInside =
      dropIndicator?.targetPath === node.fullPath && dropIndicator.position === 'inside';
    const isDropBefore =
      dropIndicator?.targetPath === node.fullPath && dropIndicator.position === 'before';
    const isDropAfter =
      dropIndicator?.targetPath === node.fullPath && dropIndicator.position === 'after';

    return (
      <div key={node.fullPath} className="relative">
        {isDropBefore && (
          <div
            style={{ marginLeft: `${depth * 12 + 8}px` }}
            className="mb-0.5 h-0.5 rounded-full bg-primary"
          />
        )}

        {isRenaming ? (
          <form
            onSubmit={handleCommitRename}
            style={{ paddingLeft: `${depth * 12 + 8}px` }}
            className="flex h-9 items-center gap-1 pr-1"
          >
            <input
              type="text"
              autoFocus
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setRenamingPath(null);
                  setRenameDraft('');
                }
              }}
              className="min-w-0 flex-1 rounded-xl border border-primary bg-surface px-2 py-1 text-sm text-on-surface outline-none"
            />
            <button
              type="submit"
              aria-label="Confirm rename"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <div
            draggable={!isPinnedSystemNotebook(node.fullPath)}
            onDragStart={(e) => handleFolderDragStart(e, node.fullPath)}
            onDragEnd={() => {
              setDraggedFolder(null);
              setDropIndicator(null);
            }}
            onDragOver={(e) => handleFolderDragOver(e, node.fullPath)}
            onDragLeave={() => {
              if (dropIndicator?.targetPath === node.fullPath) {
                setDropIndicator(null);
              }
            }}
            onDrop={(e) => handleFolderDrop(e, node.fullPath)}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setContextMenu({ x: e.clientX, y: e.clientY, folderPath: node.fullPath });
            }}
            style={{ paddingLeft: `${depth * 12 + 6}px` }}
            className={`group flex h-9 items-center justify-between gap-1 rounded-2xl pr-2.5 text-sm transition-colors ${
              isDropInside
                ? 'bg-primary/15 ring-2 ring-inset ring-primary'
                : active
                  ? 'bg-secondary-container font-semibold text-on-secondary-container'
                  : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-1">
              {hasChildren ? (
                <button
                  type="button"
                  aria-label={isCollapsed ? 'Expand sub-notebooks' : 'Collapse sub-notebooks'}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCollapse(node.fullPath);
                  }}
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-on-surface-variant/80 hover:bg-surface-container-highest hover:text-on-surface"
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              ) : (
                <span className="w-4 shrink-0" />
              )}

              <button
                type="button"
                onClick={() => onSelectFilter({ kind: 'notebook', notebook: node.fullPath })}
                onDoubleClick={() => {
                  if (!isPinnedSystemNotebook(node.fullPath)) {
                    startRenamingFolder(node.fullPath);
                  }
                }}
                title={
                  isInboxRoot
                    ? 'Inbox — Default landing notebook for new notes'
                    : isTemplateRoot
                      ? `${node.fullPath} — Notes here automatically appear in New from Template`
                      : `${node.fullPath} (${node.totalCount} notes)`
                }
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                {isInboxRoot ? (
                  <Inbox
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-primary' : 'text-on-surface-variant/80'
                    }`}
                  />
                ) : isTemplateRoot ? (
                  <LayoutTemplate
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-primary' : 'text-on-surface-variant/80'
                    }`}
                  />
                ) : active ? (
                  <FolderOpen className="h-4 w-4 shrink-0 text-primary" />
                ) : (
                  <BookMarked className="h-4 w-4 shrink-0 text-on-surface-variant/80" />
                )}
                <span className="truncate">{node.name}</span>
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  startCreatingFolder(node.fullPath);
                }}
                title={`New sub-notebook inside ${node.name}`}
                aria-label={`New sub-notebook inside ${node.name}`}
                className="flex h-5 w-5 items-center justify-center rounded-md text-on-surface-variant opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 hover:bg-surface-container-highest hover:text-primary"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[16px] text-right font-mono text-xs opacity-80">
                {node.totalCount}
              </span>
            </div>
          </div>
        )}

        {isDropAfter && (
          <div
            style={{ marginLeft: `${depth * 12 + 8}px` }}
            className="mt-0.5 h-0.5 rounded-full bg-primary"
          />
        )}

        {/* Inline Sub-Notebook Creation Form */}
        {isCreatingInside && (
          <form
            onSubmit={handleCommitCreateNotebook}
            style={{ paddingLeft: `${(depth + 1) * 12 + 12}px` }}
            className="my-1 flex items-center gap-1 pr-1"
          >
            <input
              type="text"
              autoFocus
              value={draftNotebook}
              onChange={(e) => setDraftNotebook(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setCreatingParentPath(null);
                  setDraftNotebook('');
                }
              }}
              placeholder={`Sub-folder in ${node.name}...`}
              className="min-w-0 flex-1 rounded-xl border border-primary/60 bg-surface px-2 py-1 text-sm text-on-surface outline-none"
            />
            <button
              type="submit"
              aria-label="Create sub-notebook"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Cancel"
              onClick={() => {
                setCreatingParentPath(null);
                setDraftNotebook('');
              }}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        )}

        {/* Nested Children */}
        {hasChildren && !isCollapsed && (
          <div className="mt-0.5 space-y-0.5">
            {node.children.map((child) => renderTreeNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const menuTop = contextMenu ? Math.min(contextMenu.y, window.innerHeight - 175) : 0;
  const menuLeft = contextMenu ? Math.min(contextMenu.x, window.innerWidth - 220) : 0;

  return (
    <aside
      ref={sidebarRef}
      aria-label="Notebooks and Tags"
      className="relative flex h-full w-64 shrink-0 flex-col border-r border-outline-variant/40 bg-surface-container-low/70 select-none"
    >
      <div className="flex-1 space-y-5 overflow-y-auto p-3">
        {/* Smart Views */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onSelectFilter({ kind: 'all' })}
            className={`flex h-9 w-full items-center justify-between rounded-2xl px-3 text-sm transition-colors ${
              filter.kind === 'all'
                ? 'bg-secondary-container font-semibold text-on-secondary-container'
                : 'font-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <span className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" />
              All Notes
            </span>
            <span className="font-mono text-xs">{allNonTemplateNotesCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectFilter({ kind: 'pinned' })}
            className={`flex h-9 w-full items-center justify-between rounded-2xl px-3 text-sm transition-colors ${
              filter.kind === 'pinned'
                ? 'bg-secondary-container font-semibold text-on-secondary-container'
                : 'font-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
            }`}
          >
            <span className="flex items-center gap-2">
              <Pin className="h-4 w-4 text-primary" />
              Pinned
            </span>
            <span className="font-mono text-xs">{pinnedCount}</span>
          </button>
        </div>

        {/* Notebooks Tree Section */}
        <div>
          <div
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('application/x-picortex-folder')) {
                e.preventDefault();
                setDropIndicator({ targetPath: '', position: 'root' });
              }
            }}
            onDragLeave={() => {
              if (dropIndicator?.position === 'root') setDropIndicator(null);
            }}
            onDrop={handleRootHeaderDrop}
            className={`mb-1.5 flex items-center justify-between rounded-xl px-2 py-1 transition-colors ${
              dropIndicator?.position === 'root'
                ? 'bg-primary/15 ring-1 ring-inset ring-primary'
                : ''
            }`}
          >
            <span className="text-xs font-semibold tracking-wider text-on-surface-variant uppercase">
              Notebooks
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={handleCycleSort}
                title={`Sort Notebooks: ${SORT_LABELS[sortMode]} (click to cycle)`}
                className="flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-primary"
              >
                <ArrowUpDown className="h-3 w-3" />
                <span>{SORT_LABELS[sortMode]}</span>
              </button>
              <button
                type="button"
                onClick={() => startCreatingFolder('')}
                title="New Top-Level Notebook"
                className="flex h-6 w-6 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-primary"
              >
                <FolderPlus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {creatingParentPath === '' && (
            <form
              onSubmit={handleCommitCreateNotebook}
              className="mb-2 flex items-center gap-1 px-1"
            >
              <input
                type="text"
                autoFocus
                value={draftNotebook}
                onChange={(e) => setDraftNotebook(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setCreatingParentPath(null);
                    setDraftNotebook('');
                  }
                }}
                placeholder="Notebook or Parent/Child..."
                className="min-w-0 flex-1 rounded-xl border border-primary/60 bg-surface px-2.5 py-1 text-sm text-on-surface outline-none"
              />
              <button
                type="submit"
                aria-label="Save Notebook"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Cancel"
                onClick={() => {
                  setCreatingParentPath(null);
                  setDraftNotebook('');
                }}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          )}

          {/* Fixed Top System Notebook: Inbox */}
          <div>{renderTreeNode(inboxNode, 0)}</div>

          {/* Visual Separator & Spacing before User Notebooks */}
          <div className="my-2.5 border-t border-outline-variant/35" />

          {/* Sortable User Notebooks */}
          {customRoots.length > 0 ? (
            <div className="space-y-0.5">{customRoots.map((root) => renderTreeNode(root, 0))}</div>
          ) : (
            <p className="px-3 py-1 text-xs text-on-surface-variant/65">No custom notebooks yet</p>
          )}

          {/* Visual Separator & Spacing before Fixed Bottom Template Notebook */}
          <div className="my-2.5 border-t border-outline-variant/35" />

          {/* Fixed Bottom System Notebook: Template */}
          <div>{renderTreeNode(templateNode, 0)}</div>

          <p className="mt-2.5 px-2 text-xs text-on-surface-variant/70">
            Drag folders to nest • Drag notes into folders
          </p>
        </div>

        {/* Collapsible Tags Section */}
        <div>
          <button
            type="button"
            onClick={() => setTagsCollapsed((prev) => !prev)}
            aria-expanded={!tagsCollapsed}
            title={tagsCollapsed ? 'Show tags' : 'Hide tags'}
            className="mb-1.5 flex w-full items-center justify-between rounded-xl px-2 py-1 text-left transition-colors hover:bg-surface-container"
          >
            <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-on-surface-variant uppercase">
              <span>Tags</span>
              {sortedTags.length > 0 && (
                <span className="font-mono text-[11px] font-normal opacity-75">
                  ({sortedTags.length})
                </span>
              )}
            </span>
            <span className="flex h-5 w-5 items-center justify-center rounded-md text-on-surface-variant">
              {tagsCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </span>
          </button>

          {!tagsCollapsed && (
            <>
              {sortedTags.length === 0 ? (
                <p className="px-2 text-xs text-on-surface-variant/70">
                  Add tags inside any note to filter here.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 px-1">
                  {sortedTags.map(([tag, count]) => {
                    const active = filter.kind === 'tag' && filter.tag === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          onSelectFilter(active ? { kind: 'all' } : { kind: 'tag', tag })
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm transition-colors ${
                          active
                            ? 'bg-primary font-semibold text-on-primary'
                            : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface'
                        }`}
                      >
                        <Hash className="h-3 w-3" />
                        <span>{tag}</span>
                        <span className="font-mono text-xs opacity-75">{count}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Right-Click Context Menu for Notebooks */}
      {contextMenu && (
        <div
          style={{ top: menuTop, left: menuLeft }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-52 rounded-2xl border border-outline-variant/60 bg-surface-container-highest p-1.5 text-sm shadow-xl"
        >
          <button
            type="button"
            onClick={() => {
              const target = contextMenu.folderPath;
              setContextMenu(null);
              startCreatingFolder(target);
            }}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-on-surface transition-colors hover:bg-primary/15 hover:text-primary"
          >
            <FolderPlus className="h-4 w-4" />
            New Sub-notebook
          </button>

          {contextMenu.folderPath.includes('/') && (
            <button
              type="button"
              onClick={() => {
                const target = contextMenu.folderPath;
                const leaf = target.split('/').pop() ?? target;
                setContextMenu(null);
                onRenameNotebook(target, leaf);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-on-surface transition-colors hover:bg-surface-container"
            >
              <FolderInput className="h-4 w-4" />
              Move to Top Level
            </button>
          )}

          {!isPinnedSystemNotebook(contextMenu.folderPath) && (
            <>
              <button
                type="button"
                onClick={() => {
                  const target = contextMenu.folderPath;
                  setContextMenu(null);
                  startRenamingFolder(target);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-on-surface transition-colors hover:bg-surface-container"
              >
                <Pencil className="h-4 w-4" />
                Rename Folder
              </button>

              <div className="my-1 border-t border-outline-variant/40" />

              <button
                type="button"
                onClick={() => {
                  const target = contextMenu.folderPath;
                  setContextMenu(null);
                  handleRequestDeleteFolder(target);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
                Delete Folder
              </button>
            </>
          )}
        </div>
      )}

      {/* Delete Folder Confirmation Dialog */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-outline-variant/60 bg-surface-container-high p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-on-surface">
              Delete "{deleteTarget.folderPath}"?
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-on-surface-variant">
              This folder contains{' '}
              <strong className="text-on-surface">{deleteTarget.affectedNotes}</strong> encrypted{' '}
              {deleteTarget.affectedNotes === 1 ? 'note' : 'notes'}. How would you like to proceed?
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  onDeleteNotebook(deleteTarget.folderPath, false);
                  setDeleteTarget(null);
                }}
                className="w-full rounded-full bg-secondary-container px-4 py-2 text-sm font-semibold text-on-secondary-container transition-opacity hover:opacity-90"
              >
                Move Notes to "{INBOX_NOTEBOOK_NAME}" & Delete Folder
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteNotebook(deleteTarget.folderPath, true);
                  setDeleteTarget(null);
                }}
                className="w-full rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700"
              >
                Permanently Delete Folder & All Notes
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="w-full rounded-full px-4 py-1.5 text-sm font-medium text-on-surface-variant hover:bg-surface-container"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
