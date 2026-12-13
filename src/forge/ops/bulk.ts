/**
 * Shared by the Act III operators, which fix many lines at once: runs of alike lines, the Ex ranges a user
 * types, literal patterns, and a replay check. Every Act III fault routes itself (a Plan), and is replayed
 * here before it is offered, so a sheet that does not quite fit is skipped instead of failing later.
 */
import { parseKeys, Vim, type Pos } from '../../vim';
import { nth } from '../text';
import type { Fault, Plan } from './types';

/** Maximal runs of consecutive rows that satisfy `ok` and agree on `key`, at least `min` long. */
export function runs(lines: readonly string[], ok: (line: string, row: number) => boolean, min: number, key: (line: string, row: number) => string = () => ''): number[][] {
  const out: number[][] = [];
  let cur: number[] = [];
  let at = '';
  const flush = () => {
    if (cur.length >= min) out.push(cur);
    cur = [];
  };
  lines.forEach((line, row) => {
    if (!ok(line, row)) return flush();
    const k = key(line, row);
    if (cur.length && k !== at) flush();
    cur.push(row);
    at = k;
  });
  flush();
  return out;
}

/** Every window of min..max consecutive rows inside the runs (a narrow run gives few, a long one many). */
export function windows(all: readonly number[][], min: number, max: number): number[][] {
  const out: number[][] = [];
  for (const run of all)
    for (let k = min; k <= Math.min(max, run.length); k++)
      for (let from = 0; from + k <= run.length; from++) out.push(run.slice(from, from + k));
  return out;
}

/** "line 4" or "lines 4 to 7", 1-based. */
export const span = (a: number, b: number): string => (a === b ? `line ${nth(a)}` : `lines ${nth(a)} to ${nth(b)}`);
/** span() at the start of a sentence. */
export const Span = (a: number, b: number): string => (a === b ? `Line ${nth(a)}` : `Lines ${nth(a)} to ${nth(b)}`);

/** The Ex range a user types for rows a..b of an n-line buffer: % for all of it, $ for the last line. */
export function exRange(a: number, b: number, n: number): string {
  if (a === 0 && b === n - 1 && n > 1) return '%';
  const end = b === n - 1 && b > 0 ? '$' : nth(b);
  return a === b ? end : `${nth(a)},${end}`;
}

/** The Ex address that puts lines below row `row` of an n-line buffer: 0 for the very top (-1), $ for the end. */
export const destOf = (row: number, n: number): string => (row < 0 ? '0' : row === n - 1 ? '$' : nth(row));

/** Where lines put below `dest` (an Ex address) end up, in words. */
export const placeOf = (dest: string): string => (dest === '0' ? 'at the very top' : dest === '$' ? 'at the end' : `below line ${dest}`);

/** A count before a motion: nothing for one (j, not 1j). */
export const times = (n: number): string => (n > 1 ? String(n) : '');

/** `j` n times as one counted motion ('' for none). */
export const down = (n: number): string => (n > 0 ? `${times(n)}j` : '');

/**
 * A literal string as a Vim pattern (magic): backslash \ / . * ~ [ and a ^ or $ at the edges.
 * (In a pattern ] alone, and ^ or $ in the middle, mean themselves.)
 */
export function lit(s: string): string {
  return s
    .replace(/[\\/.*~[]/g, (c) => `\\${c}`)
    .replace(/^\^/, '\\^')
    .replace(/\$$/, '\\$');
}

/** A literal :s replacement: \ & ~ and the delimiter / backslashed. */
export const litRep = (s: string): string => s.replace(/[\\/&~]/g, (c) => `\\${c}`);

/** Keyword characters, as Vim's \< \> and \w see them. */
const isKeyword = (c: string | undefined): boolean => c !== undefined && /\w/.test(c);

/** The whole-word occurrences of `word` in `line`, as \<word\> finds them. */
export function wholeWords(line: string, word: string): number[] {
  const out: number[] = [];
  for (let i = line.indexOf(word); i >= 0; i = line.indexOf(word, i + 1))
    if (!isKeyword(line[i - 1]) && !isKeyword(line[i + word.length])) out.push(i);
  return out;
}

/** Each letter's case flipped, as ~ does it. */
export const swapCase = (s: string): string => s.replace(/[A-Za-z]/g, (c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()));

/** Rows of `lines` with `edit` applied to the ones in `rows`. */
export const editRows = (lines: readonly string[], rows: readonly number[], edit: (line: string, row: number) => string): string[] =>
  lines.map((l, row) => (rows.includes(row) ? edit(l, row) : l));

/**
 * A self-routed fault, kept only when its teaching keys really turn the text into the target (in Normal mode,
 * without a bell). Alternatives are not checked here: the forge replays each one before it may become `best`.
 */
export function planned(text: readonly string[] | string, target: readonly string[] | string, prompt: string, plan: Plan): Fault | null {
  const t = typeof text === 'string' ? text : text.join('\n');
  const g = typeof target === 'string' ? target : target.join('\n');
  // The engine reads a final newline as the end of the last line, so neither text may end on a blank line.
  if (t === g || t.endsWith('\n') || g.endsWith('\n') || !replays(t, plan.cursor, plan.keys, g)) return null;
  return { text: t, target: g, prompt, repairs: [], plan };
}

/** Do these keys, typed from `cursor`, turn `text` into `target` and end in Normal mode without a bell? */
function replays(text: string, cursor: Pos, keys: string, target: string): boolean {
  const v = new Vim({ text, cursor });
  for (const k of parseKeys(keys)) if (v.feed(k).bell) return false;
  return v.mode === 'normal' && v.getText() === target;
}
