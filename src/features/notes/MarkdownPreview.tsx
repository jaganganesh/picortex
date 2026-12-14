import React from 'react';
import { ExternalLink, FilePlus2, Link2 } from 'lucide-react';
import type { NoteItem } from '../../shared/types/vault';
import { findNoteByWikiTarget } from '../../shared/lib/wikilinks';

interface MarkdownPreviewProps {
  markdown: string;
  allNotes: NoteItem[];
  onOpenWikiTarget: (targetTitle: string) => void;
  onToggleTaskLine?: (lineIndex: number) => void;
}

interface HighlightToken {
  type: 'plain' | 'keyword' | 'string' | 'number' | 'comment' | 'function' | 'property';
  value: string;
}

const JS_TS_KEYWORDS = new Set([
  'async',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'default',
  'delete',
  'do',
  'else',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'from',
  'function',
  'if',
  'import',
  'in',
  'instanceof',
  'let',
  'new',
  'null',
  'of',
  'return',
  'static',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'undefined',
  'var',
  'void',
  'while',
  'yield',
]);

const PY_BASH_KEYWORDS = new Set([
  'and',
  'as',
  'async',
  'await',
  'break',
  'case',
  'class',
  'continue',
  'def',
  'elif',
  'else',
  'esac',
  'except',
  'export',
  'fi',
  'finally',
  'for',
  'from',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'local',
  'not',
  'or',
  'pass',
  'return',
  'then',
  'try',
  'while',
  'with',
  'yield',
]);

function normalizeCodeLanguage(lang?: string): string {
  const normalized = (lang || '').trim().toLowerCase();
  const aliases: Record<string, string> = {
    js: 'javascript',
    jsx: 'javascript',
    mjs: 'javascript',
    cjs: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    py: 'python',
    sh: 'bash',
    shell: 'bash',
    zsh: 'bash',
    yml: 'yaml',
  };
  return aliases[normalized] ?? normalized;
}

function tokenizeCodeLine(line: string, rawLang?: string): HighlightToken[] {
  const lang = normalizeCodeLanguage(rawLang);
  const isPyOrBash = lang === 'python' || lang === 'bash';
  const keywords = isPyOrBash ? PY_BASH_KEYWORDS : JS_TS_KEYWORDS;

  const tokens: HighlightToken[] = [];
  let cursor = 0;

  const pushToken = (type: HighlightToken['type'], value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === type) {
      prev.value += value;
    } else {
      tokens.push({ type, value });
    }
  };

  while (cursor < line.length) {
    // Line comments: // ... or # ...
    if (
      (line[cursor] === '/' && line[cursor + 1] === '/') ||
      ((isPyOrBash || lang === 'yaml' || lang === 'toml') && line[cursor] === '#')
    ) {
      pushToken('comment', line.slice(cursor));
      break;
    }

    // Strings: "...", '...', `...`
    const quote = line[cursor];
    if (quote === '"' || quote === "'" || quote === '`') {
      let end = cursor + 1;
      while (end < line.length) {
        if (line[end] === '\\') {
          end += 2;
          continue;
        }
        if (line[end] === quote) {
          end += 1;
          break;
        }
        end += 1;
      }
      pushToken('string', line.slice(cursor, end));
      cursor = end;
      continue;
    }

    // Numbers
    if (/\d/.test(line[cursor]) && (cursor === 0 || !/[A-Za-z0-9_$]/.test(line[cursor - 1]))) {
      let end = cursor + 1;
      while (end < line.length && /[0-9._xXa-fA-F]/.test(line[end])) {
        end += 1;
      }
      pushToken('number', line.slice(cursor, end));
      cursor = end;
      continue;
    }

    // Identifiers / keywords / function calls / properties
    if (/[A-Za-z_$]/.test(line[cursor])) {
      let end = cursor + 1;
      while (end < line.length && /[A-Za-z0-9_$]/.test(line[end])) {
        end += 1;
      }
      const word = line.slice(cursor, end);

      let lookahead = end;
      while (lookahead < line.length && /\s/.test(line[lookahead])) {
        lookahead += 1;
      }
      const isCall = line[lookahead] === '(';

      if (keywords.has(word)) {
        pushToken('keyword', word);
      } else if (isCall) {
        pushToken('function', word);
      } else if (cursor > 0 && line[cursor - 1] === '.') {
        pushToken('property', word);
      } else {
        pushToken('plain', word);
      }
      cursor = end;
      continue;
    }

    pushToken('plain', line[cursor]);
    cursor += 1;
  }

  return tokens;
}

const TOKEN_CLASSES: Record<HighlightToken['type'], string> = {
  plain: 'text-on-surface',
  keyword: 'font-semibold text-[#7c3aed] dark:text-[#d0bcff]',
  string: 'text-[#059669] dark:text-[#6ee7b7]',
  number: 'text-[#d97706] dark:text-[#fbbf24]',
  comment: 'italic text-on-surface-variant/75',
  function: 'text-[#2563eb] dark:text-[#93c5fd]',
  property: 'text-[#0891b2] dark:text-[#67e8f9]',
};

function renderHighlightedCode(code: string, lang?: string): React.ReactNode {
  const lines = code.split('\n');
  return lines.map((line, lineIdx) => {
    const tokens = tokenizeCodeLine(line, lang);
    return (
      <React.Fragment key="{lineIdx}">
        {tokens.map((tok, tokIdx) => (
          <span key={tokIdx} className={TOKEN_CLASSES[tok.type]}>
            {tok.value}
          </span>
        ))}
        {lineIdx < lines.length - 1 ? '\n' : null}
      </React.Fragment>
    );
  });
}

const INLINE_TOKEN_REGEX =
  /(\[\[[^[\]]+\]\]|`[^`]+`|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;

function renderInlineTokens(
  text: string,
  allNotes: NoteItem[],
  onOpenWikiTarget: (targetTitle: string) => void,
  keyPrefix: string,
): React.ReactNode[] {
  const parts = text.split(INLINE_TOKEN_REGEX);

  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (!part) return null;

    // [[WikiLink]] or [[WikiLink|Alias]]
    if (part.startsWith('[[') && part.endsWith(']]')) {
      const inner = part.slice(2, -2);
      const [rawTarget, rawAlias] = inner.split('|');
      const target = rawTarget.trim();
      const label = (rawAlias ?? rawTarget).trim();
      const existing = findNoteByWikiTarget(allNotes, target);

      return (
        <button
          key={key}
          type="button"
          onClick={() => onOpenWikiTarget(target)}
          title={
            existing ? `Open linked note "${existing.title}"` : `Create linked note "${target}"`
          }
          className={`mx-0.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.9em] font-medium transition ${
            existing
              ? 'bg-primary-container/80 text-on-primary-container hover:bg-primary hover:text-on-primary'
              : 'border border-dashed border-primary/50 bg-surface-container text-primary hover:bg-primary-container/40'
          }`}
        >
          {existing ? (
            <Link2 className="h-3 w-3 shrink-0" />
          ) : (
            <FilePlus2 className="h-3 w-3 shrink-0" />
          )}
          <span>{label}</span>
        </button>
      );
    }

    // `inline code`
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={key}
          className="rounded-md bg-surface-container-highest px-1.5 py-0.5 font-mono text-[0.85em] text-primary"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    // **bold**
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={key} className="font-semibold text-on-surface">
          {part.slice(2, -2)}
        </strong>
      );
    }

    // ~~strikethrough~~
    if (part.startsWith('~~') && part.endsWith('~~') && part.length >= 4) {
      return (
        <del key={key} className="text-on-surface-variant/75">
          {part.slice(2, -2)}
        </del>
      );
    }

    // *italic*
    if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
      return (
        <em key={key} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }

    // [label](https://...)
    const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (linkMatch) {
      const [, label, href] = linkMatch;
      const safeHref = /^https?:\/\//i.test(href) ? href : '#';
      return (
        <a
          key={key}
          href={safeHref}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-0.5 font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
        >
          <span>{label}</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      );
    }

    return <React.Fragment key="{key}">{part}</React.Fragment>;
  });
}

export function MarkdownPreview({
  markdown,
  allNotes,
  onOpenWikiTarget,
  onToggleTaskLine,
}: MarkdownPreviewProps): React.ReactElement {
  const lines = markdown.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block ```
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing ```
      blocks.push(
        <div
          key={`code-${i}`}
          className="my-3 overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface-container-low"
        >
          {lang && (
            <div className="border-b border-outline-variant/40 bg-surface-container px-3 py-1 font-mono text-[10px] font-semibold tracking-wider text-on-surface-variant uppercase">
              {lang}
            </div>
          )}
          <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed">
            <code>{renderHighlightedCode(codeLines.join('\n'), lang)}</code>
          </pre>
        </div>,
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(line.trim())) {
      blocks.push(<hr key={`hr-${i}`} className="my-4 border-outline-variant/40" />);
      i += 1;
      continue;
    }

    // Headings (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.*)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = renderInlineTokens(headingMatch[2], allNotes, onOpenWikiTarget, `h-${i}`);
      const className =
        level === 1
          ? 'mt-2 mb-3 text-xl font-bold tracking-tight text-on-surface'
          : level === 2
            ? 'mt-5 mb-2 text-base font-semibold tracking-tight text-on-surface'
            : level === 3
              ? 'mt-4 mb-1.5 text-sm font-semibold text-on-surface'
              : 'mt-3 mb-1 text-xs font-semibold uppercase tracking-wide text-on-surface-variant';

      blocks.push(
        <div key={`heading-${i}`} className={className}>
          {content}
        </div>,
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`quote-${i}`}
          className="my-3 rounded-r-2xl border-l-3 border-primary bg-primary-container/25 px-3.5 py-2 text-xs leading-relaxed text-on-surface-variant italic"
        >
          {quoteLines.map((qLine, qIdx) => (
            <p key={qIdx}>
              {renderInlineTokens(qLine, allNotes, onOpenWikiTarget, `q-${i}-${qIdx}`)}
            </p>
          ))}
        </blockquote>,
      );
      continue;
    }

    // Checklist items (- [ ] or - [x])
    if (/^\s*[-*]\s+\[[ xX]\]\s+/.test(line)) {
      const checkItems: Array<{ lineIndex: number; checked: boolean; text: string }> = [];
      while (i < lines.length && /^\s*[-*]\s+\[[ xX]\]\s+/.test(lines[i])) {
        const m = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/.exec(lines[i]);
        if (m) {
          checkItems.push({
            lineIndex: i,
            checked: m[1].toLowerCase() === 'x',
            text: m[2],
          });
        }
        i += 1;
      }
      blocks.push(
        <ul key={`chk-${i}`} className="my-2.5 space-y-1.5">
          {checkItems.map((item) => (
            <li key={item.lineIndex} className="flex items-start gap-2 text-xs leading-relaxed">
              <input
                type="checkbox"
                checked={item.checked}
                onChange={() => onToggleTaskLine?.(item.lineIndex)}
                className="mt-0.5 h-3.5 w-3.5 rounded accent-primary"
              />
              <span
                className={
                  item.checked ? 'text-on-surface-variant/70 line-through' : 'text-on-surface'
                }
              >
                {renderInlineTokens(item.text, allNotes, onOpenWikiTarget, `chk-${item.lineIndex}`)}
              </span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Unordered list (- or *)
    if (/^\s*[-*]\s+/.test(line)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        listItems.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          className="my-2.5 list-disc space-y-1 pl-5 text-xs leading-relaxed text-on-surface"
        >
          {listItems.map((itemText, idx) => (
            <li key={idx}>
              {renderInlineTokens(itemText, allNotes, onOpenWikiTarget, `ul-${i}-${idx}`)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\s*\d+\.\s+/.test(line)) {
      const orderedItems: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        orderedItems.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className="my-2.5 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-on-surface"
        >
          {orderedItems.map((itemText, idx) => (
            <li key={idx}>
              {renderInlineTokens(itemText, allNotes, onOpenWikiTarget, `ol-${i}-${idx}`)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Standard paragraph
    blocks.push(
      <p key={`p-${i}`} className="my-2 text-xs leading-relaxed text-on-surface">
        {renderInlineTokens(line, allNotes, onOpenWikiTarget, `p-${i}`)}
      </p>,
    );
    i += 1;
  }

  if (blocks.length === 0) {
    return (
      <p className="text-xs text-on-surface-variant/70 italic">
        Nothing to preview yet. Switch to Edit or Split mode to start writing.
      </p>
    );
  }

  return <div className="max-w-none">{blocks}</div>;
}
