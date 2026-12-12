import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Bold,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Code,
  FileText,
  Heading2,
  Italic,
  Link2,
  List,
  MoreHorizontal,
  Quote,
  Redo2,
  Search,
  Undo2,
  X,
} from 'lucide-react';
import type { NoteItem } from '../../shared/types/vault';

export interface MarkdownEditorHandle {
  focusEditor: () => void;
  openFindBar: () => void;
}

interface MarkdownEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  availableNotes: NoteItem[];
  currentNoteId: string;
  placeholder?: string;
}

interface WikilinkTriggerState {
  startIdx: number;
  query: string;
}

interface ToolbarAction {
  id: string;
  label: string;
  shortName: string;
  shortcut?: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

/**
 * Replaces a range inside a <textarea> while preserving Chromium/Electron's
 * native Ctrl+Z / Ctrl+Y undo-redo stack.
 */
function replaceTextareaRangeWithUndo(
  el: HTMLTextAreaElement,
  start: number,
  end: number,
  replacement: string,
  fallbackOnChange: (nextValue: string) => void,
): void {
  el.focus();
  el.setSelectionRange(start, end);

  const inserted =
    typeof document.execCommand === 'function' &&
    document.execCommand('insertText', false, replacement);

  if (!inserted) {
    const nextValue = el.value.slice(0, start) + replacement + el.value.slice(end);
    fallbackOnChange(nextValue);
  }
}

export const MarkdownEditor = forwardRef<MarkdownEditorHandle, MarkdownEditorProps>(
  function MarkdownEditor(
    {
      value,
      onChange,
      availableNotes,
      currentNoteId,
      placeholder = 'Start writing encrypted Markdown... (Type [[ for wikilinks, Ctrl+F to find)',
    },
    ref,
  ): React.ReactElement {
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const findInputRef = useRef<HTMLInputElement | null>(null);
    const toolbarRowRef = useRef<HTMLDivElement | null>(null);

    // [[Wikilink]] autocomplete state
    const [wikilinkTrigger, setWikilinkTrigger] = useState<WikilinkTriggerState | null>(null);
    const [selectedSuggestionIdx, setSelectedSuggestionIdx] = useState(0);

    // In-Note Find (Ctrl+F) state
    const [findOpen, setFindOpen] = useState(false);
    const [findQuery, setFindQuery] = useState('');
    const [activeMatchIdx, setActiveMatchIdx] = useState(0);

    // Responsive Toolbar Overflow state
    const [visibleCount, setVisibleCount] = useState<number>(10);
    const [overflowOpen, setOverflowOpen] = useState(false);

    useImperativeHandle(ref, () => ({
      focusEditor: () => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      },
      openFindBar: () => {
        setFindOpen(true);
        requestAnimationFrame(() => {
          findInputRef.current?.focus();
          findInputRef.current?.select();
        });
      },
    }));

    // Detect `[[query` immediately before caret
    const updateWikilinkTrigger = (text: string, caretPos: number) => {
      const beforeCaret = text.slice(0, caretPos);
      const lastOpen = beforeCaret.lastIndexOf('[[');
      if (lastOpen === -1) {
        setWikilinkTrigger(null);
        return;
      }

      const fragment = beforeCaret.slice(lastOpen + 2);
      if (fragment.includes(']]') || fragment.includes('\n')) {
        setWikilinkTrigger(null);
        return;
      }

      setWikilinkTrigger({ startIdx: lastOpen, query: fragment });
      setSelectedSuggestionIdx(0);
    };

    const wikilinkSuggestions = useMemo(() => {
      if (!wikilinkTrigger) return [];
      const q = wikilinkTrigger.query.trim().toLowerCase();
      return availableNotes
        .filter((n) => n.id !== currentNoteId && n.title.trim().length > 0)
        .filter((n) => !q || n.title.toLowerCase().includes(q))
        .slice(0, 8);
    }, [wikilinkTrigger, availableNotes, currentNoteId]);

    const insertWikilinkSuggestion = (targetTitle: string) => {
      const el = textareaRef.current;
      if (!el || !wikilinkTrigger) return;

      const caretPos = el.selectionStart;
      const afterCaret = el.value.slice(caretPos);
      const hasClosingBrackets = afterCaret.startsWith(']]');
      const endReplace = hasClosingBrackets ? caretPos + 2 : caretPos;

      const insertion = `[[${targetTitle}]]`;
      replaceTextareaRangeWithUndo(el, wikilinkTrigger.startIdx, endReplace, insertion, onChange);
      setWikilinkTrigger(null);

      requestAnimationFrame(() => {
        const nextPos = wikilinkTrigger.startIdx + insertion.length;
        el.setSelectionRange(nextPos, nextPos);
      });
    };

    // Compute all match start indices for Ctrl+F Find
    const findMatches = useMemo(() => {
      if (!findOpen || !findQuery) return [];
      const needle = findQuery.toLowerCase();
      const haystack = value.toLowerCase();
      const positions: number[] = [];
      let pos = 0;
      while (pos <= haystack.length - needle.length) {
        const found = haystack.indexOf(needle, pos);
        if (found === -1) break;
        positions.push(found);
        pos = found + Math.max(needle.length, 1);
      }
      return positions;
    }, [findOpen, findQuery, value]);

    useEffect(() => {
      if (findMatches.length === 0) {
        setActiveMatchIdx(0);
      } else if (activeMatchIdx >= findMatches.length) {
        setActiveMatchIdx(0);
      }
    }, [findMatches.length, activeMatchIdx]);

    const jumpToFindMatch = (index: number, refocusEditor = false) => {
      if (findMatches.length === 0 || !findQuery) return;
      const wrapped = ((index % findMatches.length) + findMatches.length) % findMatches.length;
      setActiveMatchIdx(wrapped);

      const start = findMatches[wrapped];
      const end = start + findQuery.length;
      const el = textareaRef.current;
      if (!el) return;

      // Temporarily focus textarea to force Chromium to scroll the selected match into view
      const previousFocus = document.activeElement as HTMLElement | null;
      el.focus();
      el.setSelectionRange(start, end);
      if (!refocusEditor && previousFocus && previousFocus !== el) {
        previousFocus.focus();
      }
    };

    const wrapSelection = (prefix: string, suffix = prefix, fallbackText = 'text') => {
      const el = textareaRef.current;
      if (!el) return;

      const start = el.selectionStart;
      const end = el.selectionEnd;
      const selected = el.value.slice(start, end) || fallbackText;
      const replacement = `${prefix}${selected}${suffix}`;

      replaceTextareaRangeWithUndo(el, start, end, replacement, onChange);

      requestAnimationFrame(() => {
        el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
      });
    };

    const insertLinePrefix = (prefix: string) => {
      const el = textareaRef.current;
      if (!el) return;

      const start = el.selectionStart;
      const lineStart = el.value.lastIndexOf('\n', start - 1) + 1;

      replaceTextareaRangeWithUndo(el, lineStart, lineStart, prefix, onChange);

      requestAnimationFrame(() => {
        const nextCursor = start + prefix.length;
        el.setSelectionRange(nextCursor, nextCursor);
      });
    };

    const handleNativeUndo = () => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      if (typeof document.execCommand === 'function') {
        document.execCommand('undo');
      }
    };

    const handleNativeRedo = () => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      if (typeof document.execCommand === 'function') {
        document.execCommand('redo');
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (wikilinkTrigger && wikilinkSuggestions.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSelectedSuggestionIdx((prev) => (prev + 1) % wikilinkSuggestions.length);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSelectedSuggestionIdx(
            (prev) => (prev - 1 + wikilinkSuggestions.length) % wikilinkSuggestions.length,
          );
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          const chosen = wikilinkSuggestions[selectedSuggestionIdx];
          if (chosen) insertWikilinkSuggestion(chosen.title.trim());
          return;
        }
      }

      if (e.key === 'Escape') {
        if (wikilinkTrigger) {
          e.preventDefault();
          setWikilinkTrigger(null);
          return;
        }
        if (findOpen) {
          e.preventDefault();
          setFindOpen(false);
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
        requestAnimationFrame(() => {
          findInputRef.current?.focus();
          findInputRef.current?.select();
        });
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        wrapSelection('**', '**', 'bold');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        wrapSelection('*', '*', 'italic');
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        const el = e.currentTarget;
        const start = el.selectionStart;
        const end = el.selectionEnd;
        replaceTextareaRangeWithUndo(el, start, end, '  ', onChange);
        requestAnimationFrame(() => {
          el.setSelectionRange(start + 2, start + 2);
        });
      }
    };

    const toolbarButtons: ToolbarAction[] = [
      {
        id: 'undo',
        label: 'Undo (Ctrl+Z)',
        shortName: 'Undo',
        shortcut: 'Ctrl+Z',
        icon: Undo2,
        action: handleNativeUndo,
      },
      {
        id: 'redo',
        label: 'Redo (Ctrl+Y)',
        shortName: 'Redo',
        shortcut: 'Ctrl+Y',
        icon: Redo2,
        action: handleNativeRedo,
      },
      {
        id: 'heading',
        label: 'Heading (##)',
        shortName: 'Heading',
        icon: Heading2,
        action: () => insertLinePrefix('## '),
      },
      {
        id: 'bold',
        label: 'Bold (Ctrl+B)',
        shortName: 'Bold',
        shortcut: 'Ctrl+B',
        icon: Bold,
        action: () => wrapSelection('**', '**', 'bold'),
      },
      {
        id: 'italic',
        label: 'Italic (Ctrl+I)',
        shortName: 'Italic',
        shortcut: 'Ctrl+I',
        icon: Italic,
        action: () => wrapSelection('*', '*', 'italic'),
      },
      {
        id: 'code',
        label: 'Inline Code (`)',
        shortName: 'Inline Code',
        icon: Code,
        action: () => wrapSelection('`', '`', 'code'),
      },
      {
        id: 'list',
        label: 'Bullet List',
        shortName: 'Bullet List',
        icon: List,
        action: () => insertLinePrefix('- '),
      },
      {
        id: 'checklist',
        label: 'Checklist',
        shortName: 'Checklist',
        icon: CheckSquare,
        action: () => insertLinePrefix('- [ ] '),
      },
      {
        id: 'quote',
        label: 'Blockquote',
        shortName: 'Blockquote',
        icon: Quote,
        action: () => insertLinePrefix('> '),
      },
      {
        id: 'wikilink',
        label: 'Wikilink ([[Note]])',
        shortName: 'Wikilink',
        shortcut: '[[',
        icon: Link2,
        action: () => wrapSelection('[[', ']]', 'Note Title'),
      },
    ];

    useEffect(() => {
      const container = toolbarRowRef.current;
      if (!container) return;

      const updateFit = () => {
        const totalWidth = container.clientWidth;
        const availableForButtons = Math.max(0, totalWidth - 116);
        const maxFitting = Math.max(2, Math.floor(availableForButtons / 32));
        if (maxFitting >= toolbarButtons.length) {
          setVisibleCount(toolbarButtons.length);
          setOverflowOpen(false);
        } else {
          setVisibleCount(maxFitting);
        }
      };

      updateFit();
      const observer = new ResizeObserver(updateFit);
      observer.observe(container);
      return () => observer.disconnect();
    }, [toolbarButtons.length]);

    useEffect(() => {
      if (!overflowOpen) return;
      const handleClose = () => setOverflowOpen(false);
      const handleKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setOverflowOpen(false);
      };
      window.addEventListener('mousedown', handleClose);
      window.addEventListener('keydown', handleKey);
      return () => {
        window.removeEventListener('mousedown', handleClose);
        window.removeEventListener('keydown', handleKey);
      };
    }, [overflowOpen]);

    const visibleButtons = toolbarButtons.slice(0, visibleCount);
    const overflowButtons = toolbarButtons.slice(visibleCount);

    return (
      <div className="relative flex h-full min-h-0 flex-col bg-surface">
        {/* Single-Row Markdown Formatting Toolbar + Overflow Dropdown + Find Button */}
        <div
          ref={toolbarRowRef}
          className="relative flex h-10 shrink-0 items-center justify-between gap-2 border-b border-outline-variant/30 bg-surface-container-low/50 px-4"
        >
          <div className="flex min-w-0 items-center gap-1">
            {visibleButtons.map((btn, idx) => {
              const Icon = btn.icon;
              return (
                <React.Fragment key={btn.id}>
                  <button
                    type="button"
                    onClick={btn.action}
                    title={btn.label}
                    aria-label={btn.label}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                  {idx === 1 && <span className="mx-0.5 h-4 w-px shrink-0 bg-outline-variant/40" />}
                </React.Fragment>
              );
            })}

            {overflowButtons.length > 0 && (
              <div
                className="relative"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setOverflowOpen((prev) => !prev)}
                  title="More formatting options"
                  aria-label="More formatting options"
                  aria-expanded={overflowOpen}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    overflowOpen
                      ? 'bg-secondary-container text-on-secondary-container'
                      : 'text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface'
                  }`}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>

                {overflowOpen && (
                  <div
                    role="menu"
                    aria-label="Overflow formatting actions"
                    className="absolute top-9 left-0 z-40 w-48 rounded-2xl border border-outline-variant/60 bg-surface-container-highest p-1.5 text-sm shadow-xl"
                  >
                    {overflowButtons.map((btn) => {
                      const Icon = btn.icon;
                      return (
                        <button
                          key={btn.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOverflowOpen(false);
                            btn.action();
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-on-surface transition-colors hover:bg-surface-container"
                        >
                          <span className="flex items-center gap-2">
                            <Icon className="h-3.5 w-3.5 text-primary" />
                            <span>{btn.shortName}</span>
                          </span>
                          {btn.shortcut && (
                            <kbd className="rounded bg-surface-container px-1.5 py-0.5 font-mono text-[10px] text-on-surface-variant">
                              {btn.shortcut}
                            </kbd>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setFindOpen((prev) => !prev);
              if (!findOpen) {
                requestAnimationFrame(() => {
                  findInputRef.current?.focus();
                  findInputRef.current?.select();
                });
              }
            }}
            title="Find in Note (Ctrl+F)"
            aria-label="Find in Note"
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
              findOpen
                ? 'bg-secondary-container text-on-secondary-container'
                : 'text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            <span>Find</span>
          </button>
        </div>

        {/* Floating In-Note Find Bar (Ctrl+F / Cmd+F) */}
        {findOpen && (
          <div
            role="search"
            aria-label="Find in active note"
            className="absolute top-11 right-5 z-30 flex items-center gap-1.5 rounded-2xl border border-outline-variant/70 bg-surface-container-high px-3 py-1.5 shadow-lg"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-primary" />
            <input
              ref={findInputRef}
              type="text"
              value={findQuery}
              onChange={(e) => {
                setFindQuery(e.target.value);
                setActiveMatchIdx(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setFindOpen(false);
                  textareaRef.current?.focus();
                } else if (e.key === 'Enter' || e.key === 'F3') {
                  e.preventDefault();
                  jumpToFindMatch(e.shiftKey ? activeMatchIdx - 1 : activeMatchIdx + 1, false);
                }
              }}
              placeholder="Find in note..."
              className="w-40 bg-transparent text-xs text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none"
            />
            <span className="min-w-[44px] text-center font-mono text-[10px] text-on-surface-variant">
              {findQuery
                ? findMatches.length > 0
                  ? `${activeMatchIdx + 1}/${findMatches.length}`
                  : '0/0'
                : ''}
            </span>
            <button
              type="button"
              onClick={() => jumpToFindMatch(activeMatchIdx - 1, true)}
              disabled={findMatches.length === 0}
              title="Previous match (Shift+Enter)"
              aria-label="Previous match"
              className="flex h-6 w-6 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-highest disabled:opacity-40"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => jumpToFindMatch(activeMatchIdx + 1, true)}
              disabled={findMatches.length === 0}
              title="Next match (Enter)"
              aria-label="Next match"
              className="flex h-6 w-6 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-highest disabled:opacity-40"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setFindOpen(false);
                textareaRef.current?.focus();
              }}
              title="Close Find (Esc)"
              aria-label="Close Find"
              className="flex h-6 w-6 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-highest"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* [[Wikilink]] Autocomplete Popover */}
        {wikilinkTrigger && wikilinkSuggestions.length > 0 && (
          <div
            role="listbox"
            aria-label="Wikilink note suggestions"
            className="absolute top-12 left-6 z-30 w-72 overflow-hidden rounded-2xl border border-primary/40 bg-surface-container-highest p-1.5 shadow-xl"
          >
            <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-on-surface-variant uppercase">
              Link to Note
            </div>
            {wikilinkSuggestions.map((note, idx) => {
              const selected = idx === selectedSuggestionIdx;
              return (
                <button
                  key={note.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertWikilinkSuggestion(note.title.trim());
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors ${
                    selected
                      ? 'bg-primary font-semibold text-on-primary'
                      : 'text-on-surface hover:bg-surface-container'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 shrink-0 opacity-80" />
                    <span className="truncate">{note.title}</span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] ${
                      selected
                        ? 'bg-on-primary/20 text-on-primary'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {(note.notebook || 'Inbox').split('/').pop()}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Sans-Serif Markdown Textarea */}
        <textarea
          ref={textareaRef}
          key={currentNoteId}
          value={value}
          onChange={(e) => {
            const nextVal = e.target.value;
            onChange(nextVal);
            updateWikilinkTrigger(nextVal, e.target.selectionStart);
          }}
          onClick={(e) => updateWikilinkTrigger(value, e.currentTarget.selectionStart)}
          onKeyUp={(e) => {
            if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
              updateWikilinkTrigger(value, e.currentTarget.selectionStart);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          spellCheck
          className="min-h-0 flex-1 resize-none bg-transparent px-6 py-5 font-sans text-sm leading-relaxed text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none"
        />
      </div>
    );
  },
);

export default MarkdownEditor;
