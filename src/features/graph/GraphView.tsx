import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  CheckSquare,
  FileText,
  Hash,
  Network,
  Pause,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { isNoteInTemplateNotebook } from '../../shared/lib/noteTemplates';
import type {
  CalendarEvent,
  DecryptedVaultState,
  JournalEntry,
  NoteItem,
  TaskItem,
  VaultItem,
} from '../../shared/types/vault';

export interface GraphZoomCommand {
  type: 'in' | 'out' | 'reset';
  seq: number;
}

interface GraphViewProps {
  vault: DecryptedVaultState;
  onSelectVaultItem: (item: VaultItem) => void;
  zoomCommand?: GraphZoomCommand | null;
}

type GraphNodeKind = 'note' | 'journal' | 'task' | 'event' | 'tag';

interface GraphNode {
  id: string;
  label: string;
  kind: GraphNodeKind;
  subtitle: string;
  vaultItem?: VaultItem;
  x: number;
  y: number;
  vx: number;
  vy: number;
  pinned?: boolean;
}

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  reason: 'tag' | 'link';
}

interface FilterState {
  note: boolean;
  journal: boolean;
  task: boolean;
  event: boolean;
  tag: boolean;
}

interface GraphPrefs {
  repulsion: number;
  linkDistance: number;
}

const LABEL_MIN_ZOOM = 0.72;
const DOT_GRID_SPACING = 24;
const MAX_NODE_DISPLACEMENT_PER_FRAME = 12;
const MAX_REPULSION_DIST_SQ = 560 * 560;
const GRAPH_PREFS_STORAGE_KEY = 'picortex.graph.prefs';

const DEFAULT_GRAPH_PREFS: GraphPrefs = {
  repulsion: 2800,
  linkDistance: 110,
};

const NODE_META: Record<
  GraphNodeKind,
  {
    fill: string;
    stroke: string;
    badge: string;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  note: {
    fill: '#7c3aed',
    stroke: '#a78bfa',
    badge: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
    label: 'Notes',
    Icon: FileText,
  },
  journal: {
    fill: '#059669',
    stroke: '#34d399',
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    label: 'Journals',
    Icon: FileText,
  },
  task: {
    fill: '#d97706',
    stroke: '#fbbf24',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    label: 'Tasks',
    Icon: CheckSquare,
  },
  event: {
    fill: '#4f46e5',
    stroke: '#818cf8',
    badge: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
    label: 'Events',
    Icon: Calendar,
  },
  tag: {
    fill: '#db2777',
    stroke: '#f472b6',
    badge: 'bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-500/30',
    label: 'Tags',
    Icon: Hash,
  },
};

const GRAPH_KINDS = Object.keys(NODE_META) as GraphNodeKind[];

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function loadGraphPrefs(): GraphPrefs {
  try {
    const raw = localStorage.getItem(GRAPH_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_GRAPH_PREFS;
    const parsed = JSON.parse(raw) as Partial<GraphPrefs>;
    return {
      repulsion: clampNumber(parsed.repulsion, 600, 6000, DEFAULT_GRAPH_PREFS.repulsion),
      linkDistance: clampNumber(parsed.linkDistance, 50, 220, DEFAULT_GRAPH_PREFS.linkDistance),
    };
  } catch {
    return DEFAULT_GRAPH_PREFS;
  }
}

function saveGraphPrefs(prefs: GraphPrefs): void {
  try {
    localStorage.setItem(GRAPH_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or restricted environment errors
  }
}

function extractWikilinks(text: string): string[] {
  const matches = text.matchAll(/\[\[([^\]]+)\]\]/g);
  const results: string[] = [];
  for (const m of matches) {
    const raw = (m[1] ?? '').split('|')[0]?.trim().toLowerCase();
    if (raw) results.push(raw);
  }
  return results;
}

function getItemSearchableText(item: VaultItem): string {
  if (item.kind === 'note') return `${item.title} ${item.notebook} ${item.content}`;
  if (item.kind === 'journal') return `${item.title} ${item.date} ${item.content}`;
  if (item.kind === 'task') return `${item.title} ${item.project} ${item.notes}`;
  return `${item.title} ${item.date} ${item.location ?? ''} ${item.notes}`;
}

function buildGraphData(
  vault: DecryptedVaultState,
  filters: FilterState,
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const rawItems: Array<{
    item: VaultItem;
    kind: Exclude<GraphNodeKind, 'tag'>;
    subtitle: string;
  }> = [];

  if (filters.note) {
    for (const n of vault.notes as NoteItem[]) {
      if (isNoteInTemplateNotebook(n.notebook)) continue;
      rawItems.push({ item: n, kind: 'note', subtitle: n.notebook || 'Note' });
    }
  }
  if (filters.journal) {
    for (const j of vault.journals as JournalEntry[]) {
      rawItems.push({ item: j, kind: 'journal', subtitle: j.date });
    }
  }
  if (filters.task) {
    for (const t of vault.tasks as TaskItem[]) {
      rawItems.push({
        item: t,
        kind: 'task',
        subtitle: `${t.completed ? 'Done' : 'Open'} • ${t.priority.toUpperCase()}`,
      });
    }
  }
  if (filters.event) {
    for (const e of vault.events as CalendarEvent[]) {
      rawItems.push({
        item: e,
        kind: 'event',
        subtitle: e.date + (e.startTime ? ` • ${e.startTime}` : ''),
      });
    }
  }

  const count = rawItems.length;
  const radius = Math.max(140, Math.min(340, count * 14));

  const nodes: GraphNode[] = rawItems.map((entry, idx) => {
    const angle = (idx / Math.max(1, count)) * Math.PI * 2;
    const jitter = ((idx % 5) - 2) * 14;
    return {
      id: `${entry.kind}:${entry.item.id}`,
      label: entry.item.title.trim() || `Untitled ${entry.kind}`,
      kind: entry.kind,
      subtitle: entry.subtitle,
      vaultItem: entry.item,
      x: Math.cos(angle) * (radius + jitter),
      y: Math.sin(angle) * (radius + jitter),
      vx: 0,
      vy: 0,
      pinned: false,
    };
  });

  const titleToNodeIds = new Map<string, string[]>();
  for (const node of nodes) {
    const key = node.label.toLowerCase();
    const list = titleToNodeIds.get(key) ?? [];
    list.push(node.id);
    titleToNodeIds.set(key, list);
  }

  const tagNodeMap = new Map<string, GraphNode>();
  const edgeMap = new Map<string, GraphEdge>();

  const addEdge = (source: string, target: string, reason: 'tag' | 'link') => {
    if (source === target) return;
    const [a, b] = source < target ? [source, target] : [target, source];
    const edgeId = `${reason}:${a}--${b}`;
    if (!edgeMap.has(edgeId)) {
      edgeMap.set(edgeId, { id: edgeId, source: a, target: b, reason });
    }
  };

  for (let i = 0; i < rawItems.length; i++) {
    const { item } = rawItems[i];
    const sourceNodeId = nodes[i].id;

    for (const targetTitle of extractWikilinks(getItemSearchableText(item))) {
      for (const targetId of titleToNodeIds.get(targetTitle) ?? []) {
        addEdge(sourceNodeId, targetId, 'link');
      }
    }

    for (const rawTag of item.tags) {
      const cleanTag = rawTag.trim().replace(/^#+/, '').toLowerCase();
      if (!cleanTag) continue;
      const tagNodeId = `tag:${cleanTag}`;

      if (filters.tag) {
        if (!tagNodeMap.has(tagNodeId)) {
          const tagIdx = tagNodeMap.size;
          const tAngle = (tagIdx / Math.max(1, tagNodeMap.size + 4)) * Math.PI * 2;
          tagNodeMap.set(tagNodeId, {
            id: tagNodeId,
            label: `#${cleanTag}`,
            kind: 'tag',
            subtitle: 'Tag hub',
            x: Math.cos(tAngle) * 90,
            y: Math.sin(tAngle) * 90,
            vx: 0,
            vy: 0,
            pinned: false,
          });
        }
        addEdge(sourceNodeId, tagNodeId, 'tag');
      }
    }
  }

  if (filters.tag) {
    for (const tagNode of tagNodeMap.values()) {
      nodes.push(tagNode);
    }
  }

  return { nodes, edges: Array.from(edgeMap.values()) };
}

export function GraphView({
  vault,
  onSelectVaultItem,
  zoomCommand,
}: GraphViewProps): React.ReactElement {
  const initialPrefs = useMemo(() => loadGraphPrefs(), []);

  const [filters, setFilters] = useState<FilterState>({
    note: true,
    journal: true,
    task: true,
    event: true,
    tag: true,
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [repulsion, setRepulsion] = useState(initialPrefs.repulsion);
  const [linkDistance, setLinkDistance] = useState(initialPrefs.linkDistance);
  const [paused, setPaused] = useState(false);
  const [showControls, setShowControls] = useState(false);

  const targetRepulsionRef = useRef(initialPrefs.repulsion);
  const targetLinkDistanceRef = useRef(initialPrefs.linkDistance);
  const activeRepulsionRef = useRef(initialPrefs.repulsion);
  const activeLinkDistanceRef = useRef(initialPrefs.linkDistance);
  const lastZoomSeqRef = useRef<number>(zoomCommand?.seq ?? 0);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const panRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState<number>(1);
  const zoomRef = useRef<number>(1);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const nodeGroupRefs = useRef(new Map<string, SVGGElement>());
  const edgeLineRefs = useRef(new Map<string, SVGLineElement>());

  const dragStateRef = useRef<{
    type: 'pan' | 'node';
    nodeId?: string;
    pointerOffsetX: number;
    pointerOffsetY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    targetRepulsionRef.current = repulsion;
    targetLinkDistanceRef.current = linkDistance;
    saveGraphPrefs({ repulsion, linkDistance });
  }, [repulsion, linkDistance]);

  useEffect(() => {
    panRef.current = pan;
  }, [pan]);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    if (!zoomCommand || zoomCommand.seq === lastZoomSeqRef.current) return;
    lastZoomSeqRef.current = zoomCommand.seq;
    if (zoomCommand.type === 'reset') {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const factor = zoomCommand.type === 'in' ? 1.1 : 0.9;
    setZoom((prev) => Math.min(2.4, Math.max(0.4, Number((prev * factor).toFixed(2)))));
  }, [zoomCommand]);

  const { nodes: initialNodes, edges } = useMemo(
    () => buildGraphData(vault, filters),
    [vault, filters],
  );

  const [simNodes, setSimNodes] = useState<GraphNode[]>(initialNodes);
  const simNodesRef = useRef<GraphNode[]>(initialNodes);

  const syncSvgPositionsToDom = useCallback(() => {
    const byId = new Map<string, GraphNode>();
    for (const n of simNodesRef.current) {
      byId.set(n.id, n);
      const el = nodeGroupRefs.current.get(n.id);
      if (el) {
        el.setAttribute('transform', `translate(${n.x.toFixed(2)}, ${n.y.toFixed(2)})`);
      }
    }
    for (const e of edges) {
      const src = byId.get(e.source);
      const tgt = byId.get(e.target);
      const line = edgeLineRefs.current.get(e.id);
      if (src && tgt && line) {
        line.setAttribute('x1', src.x.toFixed(2));
        line.setAttribute('y1', src.y.toFixed(2));
        line.setAttribute('x2', tgt.x.toFixed(2));
        line.setAttribute('y2', tgt.y.toFixed(2));
      }
    }
  }, [edges]);

  useEffect(() => {
    setSimNodes(initialNodes);
    simNodesRef.current = initialNodes;
    setSelectedNodeId((prev) => (prev && initialNodes.some((n) => n.id === prev) ? prev : null));
  }, [initialNodes]);

  const toGraphCoords = useCallback((clientX: number, clientY: number) => {
    const fallback = {
      x: (clientX - panRef.current.x) / zoomRef.current,
      y: (clientY - panRef.current.y) / zoomRef.current,
    };
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return fallback;

    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const svgPt = pt.matrixTransform(ctm.inverse());
    return {
      x: (svgPt.x - panRef.current.x) / zoomRef.current,
      y: (svgPt.y - panRef.current.y) / zoomRef.current,
    };
  }, []);

  const reheatGraph = useCallback(() => {
    const next = simNodesRef.current.map((n, idx) => {
      const angle = (idx / Math.max(1, simNodesRef.current.length)) * Math.PI * 2;
      return {
        ...n,
        pinned: false,
        vx: Math.cos(angle) * 2.4,
        vy: Math.sin(angle) * 2.4,
      };
    });
    simNodesRef.current = next;
    setSimNodes(next);
    setPaused(false);
  }, []);

  useEffect(() => {
    if (paused) return;

    let rafId = 0;
    let frameCounter = 0;

    const step = () => {
      activeRepulsionRef.current += (targetRepulsionRef.current - activeRepulsionRef.current) * 0.2;
      activeLinkDistanceRef.current +=
        (targetLinkDistanceRef.current - activeLinkDistanceRef.current) * 0.2;

      const currentRepulsion = activeRepulsionRef.current;
      const currentLinkDistance = activeLinkDistanceRef.current;
      const current = simNodesRef.current;
      const draggedId =
        dragStateRef.current?.type === 'node' ? dragStateRef.current.nodeId : undefined;

      if (current.length > 0) {
        const indexById = new Map<string, number>();
        for (let i = 0; i < current.length; i++) {
          indexById.set(current[i].id, i);
        }

        const fx = new Float64Array(current.length);
        const fy = new Float64Array(current.length);

        for (let i = 0; i < current.length; i++) {
          for (let j = i + 1; j < current.length; j++) {
            const dx = current[j].x - current[i].x;
            const dy = current[j].y - current[i].y;
            const distSq = dx * dx + dy * dy + 64;
            if (distSq > MAX_REPULSION_DIST_SQ) continue;
            const dist = Math.sqrt(distSq);
            const force = Math.min(60, currentRepulsion / distSq);
            const ux = dx / dist;
            const uy = dy / dist;

            fx[i] -= ux * force;
            fy[i] -= uy * force;
            fx[j] += ux * force;
            fy[j] += uy * force;
          }
        }

        const springK = 0.032;
        for (const edge of edges) {
          const i = indexById.get(edge.source);
          const j = indexById.get(edge.target);
          if (i === undefined || j === undefined) continue;

          const dx = current[j].x - current[i].x;
          const dy = current[j].y - current[i].y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
          const diff = dist - currentLinkDistance;
          const force = Math.max(-45, Math.min(45, diff * springK));
          const ux = dx / dist;
          const uy = dy / dist;

          fx[i] += ux * force;
          fy[i] += uy * force;
          fx[j] -= ux * force;
          fy[j] -= uy * force;
        }

        const damping = 0.84;
        for (let i = 0; i < current.length; i++) {
          const node = current[i];
          if (node.id === draggedId || node.pinned) {
            node.vx = 0;
            node.vy = 0;
            continue;
          }
          const gravityX = -node.x * 0.002;
          const gravityY = -node.y * 0.002;
          let vx = (node.vx + fx[i] + gravityX) * damping;
          let vy = (node.vy + fy[i] + gravityY) * damping;

          const speed = Math.hypot(vx, vy);
          if (speed > MAX_NODE_DISPLACEMENT_PER_FRAME) {
            const scale = MAX_NODE_DISPLACEMENT_PER_FRAME / speed;
            vx *= scale;
            vy *= scale;
          }

          node.vx = vx;
          node.vy = vy;
          node.x += vx;
          node.y += vy;
        }

        syncSvgPositionsToDom();

        frameCounter += 1;
        if (frameCounter % 4 === 0) {
          setSimNodes([...current]);
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [paused, edges, syncSvgPositionsToDom]);

  const nodeById = useMemo(() => {
    const map = new Map<string, GraphNode>();
    for (const n of simNodes) map.set(n.id, n);
    return map;
  }, [simNodes]);

  const activeFocusId = hoveredNodeId ?? selectedNodeId;

  const connectedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (!activeFocusId) return set;
    set.add(activeFocusId);
    for (const e of edges) {
      if (e.source === activeFocusId) set.add(e.target);
      if (e.target === activeFocusId) set.add(e.source);
    }
    return set;
  }, [activeFocusId, edges]);

  const matchingNodeIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    const set = new Set<string>();
    for (const n of simNodes) {
      if (n.label.toLowerCase().includes(q) || n.subtitle.toLowerCase().includes(q)) {
        set.add(n.id);
      }
    }
    return set;
  }, [simNodes, searchQuery]);

  const selectedNode = useMemo(
    () => (selectedNodeId ? (nodeById.get(selectedNodeId) ?? null) : null),
    [selectedNodeId, nodeById],
  );

  const showLabels = zoom >= LABEL_MIN_ZOOM;

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    const target = e.target as Element;
    const isBackgroundClick =
      target === svgRef.current || target.getAttribute('data-graph-canvas') === 'true';
    if (!isBackgroundClick) return;
    dragStateRef.current = {
      type: 'pan',
      pointerOffsetX: e.clientX - panRef.current.x,
      pointerOffsetY: e.clientY - panRef.current.y,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
    };
  };

  const handleNodeMouseDown = (e: React.MouseEvent<SVGGElement>, node: GraphNode) => {
    e.stopPropagation();
    setSelectedNodeId(node.id);
    const gPt = toGraphCoords(e.clientX, e.clientY);
    node.pinned = true;
    node.vx = 0;
    node.vy = 0;
    dragStateRef.current = {
      type: 'node',
      nodeId: node.id,
      pointerOffsetX: node.x - gPt.x,
      pointerOffsetY: node.y - gPt.y,
      lastX: node.x,
      lastY: node.y,
      moved: false,
    };
  };

  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;

      if (drag.type === 'pan') {
        const nextPan = {
          x: e.clientX - drag.pointerOffsetX,
          y: e.clientY - drag.pointerOffsetY,
        };
        panRef.current = nextPan;
        setPan(nextPan);
        return;
      }

      if (drag.type === 'node' && drag.nodeId) {
        const targetNode = simNodesRef.current.find((n) => n.id === drag.nodeId);
        if (!targetNode) return;
        const gPt = toGraphCoords(e.clientX, e.clientY);
        const nextX = gPt.x + drag.pointerOffsetX;
        const nextY = gPt.y + drag.pointerOffsetY;
        const dx = nextX - drag.lastX;
        const dy = nextY - drag.lastY;
        drag.lastX = nextX;
        drag.lastY = nextY;
        drag.moved = true;

        targetNode.x = nextX;
        targetNode.y = nextY;
        targetNode.vx = 0;
        targetNode.vy = 0;
        targetNode.pinned = true;

        for (const edge of edges) {
          let neighborId: string | null = null;
          if (edge.source === drag.nodeId) neighborId = edge.target;
          else if (edge.target === drag.nodeId) neighborId = edge.source;
          if (!neighborId) continue;
          const neighbor = simNodesRef.current.find((n) => n.id === neighborId);
          if (neighbor && !neighbor.pinned) {
            neighbor.vx += dx * 0.14;
            neighbor.vy += dy * 0.14;
          }
        }

        syncSvgPositionsToDom();
      }
    };

    const handleUp = () => {
      const drag = dragStateRef.current;
      dragStateRef.current = null;
      if (drag?.type === 'node' && drag.moved) {
        setSimNodes([...simNodesRef.current]);
      }
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [edges, syncSvgPositionsToDom, toGraphCoords]);

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setZoom((prev) => Math.min(2.4, Math.max(0.4, Number((prev * factor).toFixed(2)))));
  };

  const toggleFilter = (key: keyof FilterState) => {
    setFilters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const dotStep = DOT_GRID_SPACING * zoom;
  const dotRadius = Math.max(0.8, Math.min(1.6, 1.15 * zoom));
  const SelectedIcon = selectedNode ? NODE_META[selectedNode.kind].Icon : null;

  return (
    <section
      aria-label="Knowledge Graph Workspace"
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-surface"
    >
      {/* Top Toolbar */}
      <header className="shrink-0 border-b border-outline-variant/40 bg-surface-container-low/60 px-4 py-2 sm:px-5">
        <div className="mx-auto flex max-w-7xl flex-nowrap items-center justify-between gap-2 overflow-x-auto">
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-on-surface-variant" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter nodes or tags..."
                aria-label="Filter graph nodes"
                className="w-40 rounded-xl border border-outline/40 bg-surface py-1 pl-8 pr-6 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none sm:w-48"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {GRAPH_KINDS.map((kind) => {
                const active = filters[kind];
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => toggleFilter(kind)}
                    className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
                      active
                        ? NODE_META[kind].badge
                        : 'border-outline-variant/40 bg-surface text-on-surface-variant/60'
                    }`}
                  >
                    {NODE_META[kind].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="hidden shrink-0 whitespace-nowrap font-mono text-[11px] text-on-surface-variant xl:inline">
              {simNodes.length} nodes • {edges.length} links • {Math.round(zoom * 100)}%
            </span>

            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              title={paused ? 'Resume physics' : 'Pause physics'}
              aria-label={paused ? 'Resume physics' : 'Pause physics'}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-outline-variant/50 bg-surface px-2 py-1 text-xs font-medium text-on-surface transition hover:bg-surface-container"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {paused ? 'Resume' : 'Pause'}
            </button>

            <button
              type="button"
              onClick={() => {
                setPan({ x: 0, y: 0 });
                setZoom(1);
                reheatGraph();
              }}
              title="Unpin all & reheat layout"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-outline-variant/50 bg-surface px-2 py-1 text-xs font-medium text-on-surface transition hover:bg-surface-container"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>

            <button
              type="button"
              onClick={() => setShowControls((s) => !s)}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border px-2 py-1 text-xs font-medium transition ${
                showControls
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-outline-variant/50 bg-surface text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Physics
            </button>
          </div>
        </div>

        {showControls && (
          <div className="mx-auto mt-2 flex max-w-7xl flex-wrap items-center gap-6 rounded-xl border border-outline-variant/40 bg-surface px-3.5 py-2 text-xs">
            <label className="flex items-center gap-2.5 text-on-surface-variant">
              <span className="w-28 shrink-0 whitespace-nowrap font-mono tabular-nums">
                Repulsion: {repulsion}
              </span>
              <input
                type="range"
                min={600}
                max={6000}
                step={200}
                value={repulsion}
                onChange={(e) => setRepulsion(Number(e.target.value))}
                className="w-32 shrink-0 accent-primary"
              />
            </label>

            <label className="flex items-center gap-2.5 text-on-surface-variant">
              <span className="w-28 shrink-0 whitespace-nowrap font-mono tabular-nums">
                Link Length: {linkDistance}px
              </span>
              <input
                type="range"
                min={50}
                max={220}
                step={10}
                value={linkDistance}
                onChange={(e) => setLinkDistance(Number(e.target.value))}
                className="w-32 shrink-0 accent-primary"
              />
            </label>
          </div>
        )}
      </header>

      {/* Main Graph Canvas + Optional Node Inspector */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {simNodes.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <Network className="mb-2 h-7 w-7 text-primary" />
            <h3 className="text-sm font-semibold text-on-surface">No graph nodes match filters</h3>
            <p className="mt-1 max-w-sm text-xs text-on-surface-variant">
              Create notes, journal entries, tasks, or calendar events—or re-enable node filters
              above to map connections.
            </p>
          </div>
        ) : (
          <svg
            ref={svgRef}
            onMouseDown={handleSvgMouseDown}
            onWheel={handleWheel}
            viewBox="-500 -340 1000 680"
            className="h-full w-full cursor-grab bg-surface-container-lowest active:cursor-grabbing"
          >
            <defs>
              <pattern
                id="graph-dot-grid"
                width={dotStep}
                height={dotStep}
                patternUnits="userSpaceOnUse"
                patternTransform={`translate(${pan.x % dotStep}, ${pan.y % dotStep})`}
              >
                <circle
                  cx={dotStep / 2}
                  cy={dotStep / 2}
                  r={dotRadius}
                  fill="currentColor"
                  className="text-on-surface-variant/25"
                />
              </pattern>
            </defs>

            <rect
              data-graph-canvas="true"
              x="-4000"
              y="-4000"
              width="8000"
              height="8000"
              fill="url(#graph-dot-grid)"
            />

            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {edges.map((edge) => {
                const src = nodeById.get(edge.source);
                const tgt = nodeById.get(edge.target);
                if (!src || !tgt) return null;

                const highlighted =
                  activeFocusId && (edge.source === activeFocusId || edge.target === activeFocusId);
                const dimmed = activeFocusId && !highlighted;

                return (
                  <line
                    key={edge.id}
                    ref={(el) => {
                      if (el) edgeLineRefs.current.set(edge.id, el);
                      else edgeLineRefs.current.delete(edge.id);
                    }}
                    x1={src.x}
                    y1={src.y}
                    x2={tgt.x}
                    y2={tgt.y}
                    stroke={highlighted ? '#a78bfa' : 'currentColor'}
                    strokeOpacity={dimmed ? 0.08 : highlighted ? 0.85 : 0.22}
                    strokeWidth={highlighted ? 2 : 1.2}
                    strokeDasharray={edge.reason === 'tag' ? '3 3' : undefined}
                    className="text-on-surface-variant"
                  />
                );
              })}

              {simNodes.map((node) => {
                const palette = NODE_META[node.kind];
                const isSelected = selectedNodeId === node.id;
                const isHovered = hoveredNodeId === node.id;
                const isConnected = connectedNodeIds.has(node.id);
                const isDimmedByFocus = activeFocusId && !isConnected;
                const isDimmedBySearch = matchingNodeIds && !matchingNodeIds.has(node.id);
                const opacity = isDimmedByFocus || isDimmedBySearch ? 0.2 : 1;
                const radius = node.kind === 'tag' ? 6.5 : isSelected ? 9.5 : 7.5;
                const shouldRenderLabel = showLabels || isSelected || isHovered;

                return (
                  <g
                    key={node.id}
                    ref={(el) => {
                      if (el) nodeGroupRefs.current.set(node.id, el);
                      else nodeGroupRefs.current.delete(node.id);
                    }}
                    transform={`translate(${node.x}, ${node.y})`}
                    opacity={opacity}
                    onMouseDown={(e) => handleNodeMouseDown(e, node)}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      node.pinned = false;
                      setPaused(false);
                    }}
                    className="cursor-pointer"
                  >
                    <circle
                      r={radius}
                      fill={palette.fill}
                      stroke={isSelected ? '#ffffff' : palette.stroke}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                    />
                    {shouldRenderLabel && (
                      <text
                        y={radius + 13}
                        textAnchor="middle"
                        fontSize={11}
                        className="pointer-events-none select-none fill-on-surface font-medium"
                      >
                        {node.label.length > 22 ? `${node.label.slice(0, 20)}…` : node.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        )}

        {/* Selected Node Inspector */}
        {selectedNode && SelectedIcon && (
          <aside
            aria-label="Selected graph node details"
            className="absolute bottom-4 right-4 z-10 w-72 rounded-2xl border border-outline-variant/60 bg-surface-container-low/95 p-3.5 shadow-lg backdrop-blur-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    NODE_META[selectedNode.kind].badge
                  }`}
                >
                  <SelectedIcon className="h-2.5 w-2.5" />
                  {selectedNode.kind}
                </span>
                <h4 className="mt-1.5 truncate text-xs font-semibold text-on-surface">
                  {selectedNode.label}
                </h4>
                <p className="truncate font-mono text-[10px] text-on-surface-variant">
                  {selectedNode.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                aria-label="Close node details"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-outline-variant/30 pt-2 text-[11px] text-on-surface-variant">
              <span>{Math.max(0, connectedNodeIds.size - 1)} connections</span>
              {selectedNode.vaultItem && (
                <button
                  type="button"
                  onClick={() => onSelectVaultItem(selectedNode.vaultItem!)}
                  className="inline-flex items-center gap-1 rounded-xl bg-primary px-2.5 py-1 text-[11px] font-semibold text-on-primary transition hover:opacity-95"
                >
                  Open
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              )}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
