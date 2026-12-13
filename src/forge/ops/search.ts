/**
 * Act II, the Grep Eel: one small fault deep in a long file, far from the cursor, so /pattern<CR> (or ?pattern
 * when the fault is above) is the natural way there. The faults are the Act I operators' own; this module
 * only picks a far start and the shortest pattern that lands where the fix can begin.
 */
import { parseKeys, Vim, type Pos } from '../../vim';
import { motionSkills, Navigator, repairKeys, VOCAB } from '../nav';
import { choose, type Rand } from '../rand';
import { keyLen, offsetOf, typed } from '../text';
import { dupLetter, flipCase, missingLetter, strayChar, transpose, wrongLetter } from './chars';
import { extraLine, missingEnd, missingLine, splitLine, trailingJunk } from './lines';
import { emptyArgs, wrongArgs, wrongNumber, wrongString } from './objects';
import type { Fault, FaultOp, Repair } from './types';
import { extraWord, flipWord, lowerWord, missingWord, strayWord, upperWord, wrongWord } from './words';

/** Rows between the start and the fault: far enough that walking there is the slow way. */
export const FAR = 12;
/** Longest pattern worth typing. */
const MAX_PATTERN = 12;
/** Characters that mean themselves in a Vim pattern (magic mode) and on the command line. */
const PLAIN = /^[A-Za-z0-9_ ,:;=()"'#@!%&+<>{}-]+$/;

export const searchKeys = (dir: '/' | '?', pattern: string): string => `${dir}${typed(pattern)}<CR>`;

/** Where /pattern<CR> (or ?pattern<CR>) lands from the cursor, without wrapping around the file; -1 if nowhere. */
export function landing(text: string, from: number, dir: '/' | '?', pattern: string): number {
  return dir === '/' ? text.indexOf(pattern, from + 1) : from > 0 ? text.lastIndexOf(pattern, from - 1) : -1;
}

/**
 * The shortest plain pattern that starts at `at` and lands there first from `from`, or null. A lone letter
 * or digit reads like a typo, so letters come at least in pairs; a lone symbol (a stray %) is fine.
 */
export function patternTo(text: string, lines: readonly string[], from: number, dir: '/' | '?', at: Pos): string | null {
  const line = lines[at.row];
  const offset = offsetOf(lines, at);
  for (let n = 1; n <= MAX_PATTERN && at.col + n <= line.length; n++) {
    const p = line.slice(at.col, at.col + n);
    if (!PLAIN.test(p)) return null;
    if (p.startsWith(' ') || p.endsWith(' ') || /^\w$/.test(p)) continue;
    if (landing(text, from, dir, p) === offset) return p;
  }
  return null;
}

interface Route {
  keys: string;
  length: number;
  skills: string[];
}

/** Every cell of `lines` where one of `repairs` may start. */
const sites = (lines: readonly string[], repairs: readonly Repair[]): Pos[] =>
  lines.flatMap((l, row) => Array.from({ length: Math.max(1, l.length) }, (_, col) => ({ row, col })).filter((p) => repairs.some((rp) => rp.at(p))));

const isWord = (c: string | undefined) => !!c && /\w/.test(c);

/**
 * The teaching route: a search that lands right where a repair starts, or (failing that) on a word start of
 * the fault's row, followed by the few keys the navigator adds on that row.
 */
function searchRoute(fault: Fault, nav: Navigator, cursor: Pos, dir: '/' | '?'): Route | null {
  const lines = fault.text.split('\n');
  const from = offsetOf(lines, cursor);
  const route = (keys: string, skills: string[]): Route => ({ keys, length: keyLen(keys), skills });
  // A repair's cheap `at` filter can be too generous (Ctrl-A or di( from before the right spot): replay to be sure.
  const direct = fault.repairs
    .flatMap((rp) =>
      sites(lines, [rp]).flatMap((at) => {
        const p = patternTo(fault.text, lines, from, dir, at);
        return p ? [route(searchKeys(dir, p) + repairKeys(rp), [dir, ...rp.skills])] : [];
      }),
    )
    .sort((a, b) => a.length - b.length)
    .find((rt) => reaches(fault, cursor, rt.keys));
  if (direct) return direct;
  const rows = new Set(sites(lines, fault.repairs).map((p) => p.row));
  const landings = [...rows]
    .flatMap((row) => [...lines[row]].flatMap((c, col) => (isWord(c) && !isWord(lines[row][col - 1]) ? [{ row, col }] : [])))
    .flatMap((at) => {
      const p = patternTo(fault.text, lines, from, dir, at);
      return p ? [p] : [];
    })
    .sort((a, b) => a.length - b.length)
    .slice(0, 3);
  const legged = landings.flatMap((p) => {
    const prefix = searchKeys(dir, p);
    const leg = nav.solveAfter(prefix, fault.repairs, [], { vocab: VOCAB.row })[0];
    return leg ? [route(prefix + leg.keys, [dir, ...leg.steps.flatMap((st) => [...st.repair.skills, ...motionSkills(st.route)])])] : [];
  });
  return legged.length ? shortest(legged) : null;
}

/** The first of the shortest routes (candidates come in a deterministic order). */
const shortest = (rs: readonly Route[]): Route => rs.reduce((a, b) => (b.length < a.length ? b : a));

/** Do these keys, typed from `cursor`, repair the fault without a bell? */
function reaches(fault: Fault, cursor: Pos, keys: string): boolean {
  const v = new Vim({ text: fault.text, cursor });
  for (const k of parseKeys(keys)) if (v.feed(k).bell) return false;
  return v.mode === 'normal' && v.getText() === fault.target;
}

/** Jumps an expert might use instead: {N}G or a counted j/k to the row, then the cheapest fix on it. */
function jumps(fault: Fault, nav: Navigator, cursor: Pos): string[] {
  const lines = fault.text.split('\n');
  const rows = [...new Set(sites(lines, fault.repairs).map((p) => p.row))];
  const all = [...fault.repairs, ...(fault.shortcuts ?? [])];
  const out: string[] = [];
  for (const row of rows.slice(0, 2)) {
    const d = row - cursor.row;
    for (const jump of [`${row + 1}G`, d > 0 ? `${d}j` : `${-d}k`]) {
      const leg = nav.solveAfter(jump, [], all, { vocab: VOCAB.row })[1];
      if (leg) out.push(jump + leg.keys);
    }
  }
  return out;
}

/** A start at least FAR rows from every fault site, above it (searched with /) or below it (with ?). */
function farStart(r: Rand, lines: readonly string[], rows: readonly number[]): { cursor: Pos; dir: '/' | '?' } | null {
  const top = Math.min(...rows);
  const bottom = Math.max(...rows);
  const down = top >= FAR;
  const up = lines.length - 1 - bottom >= FAR;
  if (!down && !up) return null;
  const dir = down && (!up || r() < 0.75) ? '/' : '?';
  const span = dir === '/' ? [0, top - FAR] : [bottom + FAR, lines.length - 1];
  const candidates = lines.flatMap((l, row) => (row >= span[0] && row <= span[1] && l.trim() ? [row] : []));
  if (!candidates.length) return null;
  if (dir === '/' && r() < 0.4) return { cursor: { row: 0, col: 0 }, dir };
  const row = choose(r, candidates);
  const cols = [...lines[row]].flatMap((c, i) => (c !== ' ' ? [i] : []));
  return { cursor: { row, col: choose(r, cols) }, dir };
}

/** A search operator wrapping a group of Act I operators: the inner fault, placed far from the start. */
function seek(id: string, inner: readonly FaultOp[]): FaultOp {
  return {
    id,
    level: 8,
    family: 'search',
    source: 'files',
    skills: ['/', '?'],
    apply(lines, r) {
      const fault = choose(r, inner).apply(lines, r);
      if (!fault || fault.repairs.some((rp) => rp.then)) return null;
      const bad = fault.text.split('\n');
      const rows = [...new Set(sites(bad, fault.repairs).map((p) => p.row))];
      const start = rows.length ? farStart(r, bad, rows) : null;
      if (!start) return null;
      const nav = new Navigator(fault.text, start.cursor, fault.target);
      const route = searchRoute(fault, nav, start.cursor, start.dir);
      if (!route) return null;
      const where = start.dir === '/' ? 'below' : 'above';
      return {
        ...fault,
        prompt: `Far ${where}: ${fault.prompt} Search for it with ${start.dir}.`,
        plan: { cursor: start.cursor, keys: route.keys, skills: route.skills, alts: jumps(fault, nav, start.cursor) },
      };
    },
  };
}

export const seekTypo = seek('seek-typo', [dupLetter, strayChar, wrongLetter, flipCase, missingLetter, transpose]);
export const seekWord = seek('seek-word', [extraWord, strayWord, wrongWord, missingWord, flipWord, upperWord, lowerWord]);
export const seekLine = seek('seek-line', [trailingJunk, extraLine, missingEnd, missingLine, splitLine, wrongString, wrongArgs, emptyArgs, wrongNumber]);

export const SEARCH_OPS: readonly FaultOp[] = [seekTypo, seekWord, seekLine];
