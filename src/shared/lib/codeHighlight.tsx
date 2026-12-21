import React from 'react';

export interface HighlightToken {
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

export function normalizeCodeLanguage(lang?: string): string {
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

export function tokenizeCodeLine(line: string, rawLang?: string): HighlightToken[] {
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

export function renderHighlightedCode(code: string, lang?: string): React.ReactNode {
  const lines = code.split('\n');
  return lines.map((line, lineIdx) => {
    const tokens = tokenizeCodeLine(line, lang);
    return (
      <React.Fragment key={lineIdx}>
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
