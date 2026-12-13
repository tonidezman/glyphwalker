/**
 * Marks and searches as the world keeps them, riding along in the save: pure helpers, so the rules can be
 * tested without a scene. As in Vim, lowercase marks belong to the land (buffer) they were dropped in,
 * capitals remember the land too, and `'` (or a backtick) is the jump-back mark.
 */
import type { SearchOffset } from './logic';

export interface MarkSpot {
  map: string;
  x: number;
  y: number;
}

export interface MarkBook {
  /** Lowercase marks and the jump-back mark `'`, per land. */
  marks?: Record<string, Record<string, [number, number]>>;
  /** Capital marks: they work from any land. */
  fileMarks?: Record<string, MarkSpot>;
  /** What `n` and `N` repeat. */
  lastSearch?: { pattern: string; back: boolean; offset: SearchOffset };
}

/** A mark a player can drop with `m`. */
export const isMarkName = (ch: string) => /^[a-zA-Z]$/.test(ch);

/** `'` and a backtick both name the jump-back mark. */
const local = (name: string) => (name === '`' ? "'" : name);

export function setMark(book: MarkBook, name: string, at: MarkSpot) {
  if (/^[A-Z]$/.test(name)) {
    (book.fileMarks ??= {})[name] = { ...at };
    return;
  }
  const marks = (book.marks ??= {});
  (marks[at.map] ??= {})[local(name)] = [at.x, at.y];
}

/** Where a mark points, seen from `map`: a lowercase or jump-back mark only exists in its own land. */
export function getMark(book: MarkBook, name: string, map: string): MarkSpot | null {
  if (/^[A-Z]$/.test(name)) return book.fileMarks?.[name] ?? null;
  const at = book.marks?.[map]?.[local(name)];
  return at ? { map, x: at[0], y: at[1] } : null;
}

/**
 * The marks a `:delmarks` argument names, as Vim reads it: letters (spaces between them are ignored) and
 * ranges such as `a-d` or `B-F`, whose ends share a case and come in order. Null for a bad range (E475).
 */
export function markList(args: string): string[] | null {
  const out: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const ch = args[i];
    if (args[i + 1] !== '-' || !/[a-zA-Z]/.test(ch)) {
      if (!/\s/.test(ch)) out.push(ch);
      continue;
    }
    const to = args[i + 2] ?? '';
    const sameCase = /[a-z]/.test(ch) ? /^[a-z]$/.test(to) : /^[A-Z]$/.test(to);
    if (!sameCase || to < ch) return null;
    for (let c = ch.charCodeAt(0); c <= to.charCodeAt(0); c++) out.push(String.fromCharCode(c));
    i += 2;
  }
  return out;
}

/** `:delmarks a b`, `:delmarks a-c` (or `:delm!` for every lowercase mark of this land). Returns how many went. */
export function deleteMarks(book: MarkBook, map: string, args: string): number {
  let n = 0;
  const here = book.marks?.[map] ?? {};
  if (args === '!') {
    for (const k of Object.keys(here)) if (/^[a-z]$/.test(k)) {
      delete here[k];
      n++;
    }
    return n;
  }
  for (const ch of markList(args) ?? []) {
    if (/^[A-Z]$/.test(ch) && book.fileMarks?.[ch]) {
      delete book.fileMarks[ch];
      n++;
    } else if (/^[a-z]$/.test(ch) && here[ch]) {
      delete here[ch];
      n++;
    }
  }
  return n;
}

/** The marks `:marks` shows from this land: its own (with the jump-back mark), then every capital, as `name row:col`. */
export function listMarks(book: MarkBook, map: string, landName: (id: string) => string): string[] {
  const out: string[] = [];
  const here = book.marks?.[map] ?? {};
  for (const k of Object.keys(here).sort(byMark)) out.push(`${k} ${here[k][1] + 1}:${here[k][0] + 1}`);
  for (const [k, m] of Object.entries(book.fileMarks ?? {}).sort(([a], [b]) => byMark(a, b))) {
    out.push(`${k} ${m.y + 1}:${m.x + 1}${m.map === map ? '' : ` ${landName(m.map)}`}`);
  }
  return out;
}

/** Vim lists the jump-back mark first, then letters in order. */
function byMark(a: string, b: string): number {
  if (a === "'") return -1;
  if (b === "'") return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * `/<CR>` (nothing typed at all) searches for the last pattern with the last offset, as Vim's does; `//<CR>`
 * and anything else typed bring their own offset, so this is undefined for them.
 */
export function lastOffset(typed: string, last: MarkBook['lastSearch']): SearchOffset | undefined {
  return typed === '' ? last?.offset : undefined;
}

/** Did a forward (or backward) search come round past the end of the land to find its match? */
export function wrapped(from: { x: number; y: number }, to: { x: number; y: number }, back: boolean): boolean {
  const before = to.y < from.y || (to.y === from.y && to.x < from.x);
  return back ? !before : before;
}
