/** Small text helpers shared by the fault operators, the navigator and the prover. */
import { parseKeys, type Pos } from '../vim';

/** Vim notation that types `s` literally (Insert mode or the command line). */
export function typed(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\n') out += '<CR>';
    else if (ch === '<' && readsAsKey(s, i)) out += '<lt>';
    else out += ch;
  }
  return out;
}

/** Would parseKeys read the `<` at s[i] as the start of a special key such as <CR>? */
function readsAsKey(s: string, i: number): boolean {
  const close = s.indexOf('>', i + 1);
  return close > i + 1 && parseKeys(s.slice(i, close + 1)).length === 1;
}

export const keyLen = (keys: string): number => parseKeys(keys).length;

export interface Span {
  row: number;
  col: number;
  text: string;
}

/** Every match of a global regex, line by line. */
export function spans(lines: readonly string[], re: RegExp): Span[] {
  const out: Span[] = [];
  lines.forEach((line, row) => {
    for (const m of line.matchAll(re)) out.push({ row, col: m.index ?? 0, text: m[0] });
  });
  return out;
}

/** Keyword runs, as Vim's `iw` sees them (letters, digits, underscore). */
export const KEYWORD = /[A-Za-z0-9_]+/g;
/** Plain words: keyword runs that start with a letter and hold no digits or underscores. */
export const WORD = /\b[A-Za-z]+\b/g;

export const splice = (s: string, at: number, del: number, ins = ''): string => s.slice(0, at) + ins + s.slice(at + del);

export const withLine = (lines: readonly string[], row: number, line: string): string[] =>
  lines.map((l, i) => (i === row ? line : l));

export const indentOf = (line: string): number => line.length - line.trimStart().length;

/** The keyword run that contains column `col`, for prompts ("brrown", "resdy"). */
export function wordAt(line: string, col: number): string {
  let a = col;
  let b = col;
  while (a > 0 && /\w/.test(line[a - 1])) a--;
  while (b < line.length && /\w/.test(line[b])) b++;
  return line.slice(a, b) || line[col];
}

export const same = (p: Pos, row: number, col: number): boolean => p.row === row && p.col === col;

/** Character offset of a position in the joined text. */
export function offsetOf(lines: readonly string[], p: Pos): number {
  let o = 0;
  for (let r = 0; r < p.row; r++) o += lines[r].length + 1;
  return o + p.col;
}

/** The span where two texts differ: [start, endA) in a and [start, endB) in b. */
export function diffSpan(a: string, b: string): { start: number; endA: number; endB: number } {
  let start = 0;
  const max = Math.min(a.length, b.length);
  while (start < max && a[start] === b[start]) start++;
  let end = 0;
  while (end < max - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return { start, endA: a.length - end, endB: b.length - end };
}

export const nth = (n: number): string => String(n + 1);
