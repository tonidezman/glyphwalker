/**
 * Act III, the Range Mole: lines by address. A block of junk or a stray copy to delete with :d, lines out of
 * order or a section out of place to move with :m, and a line or block that should appear again to copy with :t.
 * The teaching route names the range by line numbers, by the cursor (. and +), or by a V selection ('<,'>).
 */
import { JUNK_LINES } from '../corpus';
import { below, choose, type Rand } from '../rand';
import { nth } from '../text';
import { destOf, down, exRange, placeOf, planned, runs, Span, span, windows } from './bulk';
import type { FaultOp } from './types';

const filled = (l: string) => l.trim() !== '';

/** A start for an Ex route: the top, or some non-blank row away from rows a..b. */
function elsewhere(r: Rand, lines: readonly string[], a: number, b: number): { row: number; col: number } {
  const rows = lines.flatMap((l, row) => (filled(l) && (row < a || row > b) ? [row] : []));
  return { row: rows.length && r() < 0.5 ? choose(r, rows) : 0, col: 0 };
}

/** The keys that select rows from the cursor's line down k lines and open the command line on them. */
const selected = (k: number) => (k > 1 ? `V${down(k - 1)}:` : ':');

export const rangeDelete: FaultOp = {
  id: 'range-delete',
  level: 12,
  family: 'ranges',
  source: 'sheets',
  skills: [':d'],
  apply(lines, r) {
    if (lines.length < 8) return null;
    let shown: string[];
    let p: number;
    let k: number;
    let copy = false;
    if (r() < 0.5) {
      // A block of junk dug into the sheet, never above its first line.
      k = 2 + below(r, 4);
      p = 1 + below(r, lines.length);
      shown = [...lines.slice(0, p), ...Array.from({ length: k }, () => choose(r, JUNK_LINES)), ...lines.slice(p)];
    } else {
      // Some lines copied right below themselves.
      const blocks = windows(runs(lines, filled, 2), 2, 4);
      if (!blocks.length) return null;
      const rows = choose(r, blocks);
      k = rows.length;
      p = rows[0] + k;
      copy = true;
      shown = [...lines.slice(0, p), ...lines.slice(rows[0], p), ...lines.slice(p)];
    }
    const b = p + k - 1;
    const onIt = r() < 0.3;
    const cursor = onIt ? { row: p, col: 0 } : elsewhere(r, shown, p, b);
    const range = onIt ? `.,+${k - 1}` : exRange(p, b, shown.length);
    const what = copy ? `repeat the ${k} lines above them` : 'are junk';
    const how = onIt ? 'a range that starts at the cursor (. and +)' : 'one :d over their range';
    return planned(shown, lines, `${Span(p, b)} ${what}. Delete them with ${how}.`, {
      cursor,
      keys: `:${range}d<CR>`,
      skills: [':d'],
      alts: [
        `${nth(p)}G${k}dd`,
        `${nth(p)}Gd${down(k - 1)}`,
        ...(onIt ? [`${k}dd`, `d${down(k - 1)}`] : []),
        ...(b === shown.length - 1 ? [`${nth(p)}GdG`] : []),
        `:${nth(p)}d ${k}<CR>`,
      ],
    });
  },
};

/** `lines` with rows a..a+k-1 taken out and put back so that they start at index p of what is left. */
function moved(lines: readonly string[], a: number, k: number, p: number): string[] {
  const rest = [...lines];
  const block = rest.splice(a, k);
  rest.splice(p, 0, ...block);
  return rest;
}

interface Move {
  a: number;
  k: number;
  p: number;
  section: boolean;
}

/** Lines out of order inside a paragraph, and whole paragraphs (with the blank line before) out of place. */
function moves(lines: readonly string[]): Move[] {
  const out: Move[] = [];
  const paras = runs(lines, filled, 1);
  for (const para of paras) {
    if (para.length < 4) continue;
    const [s, e] = [para[0], para[para.length - 1]];
    for (let k = 1; k <= 3 && k <= para.length - 2; k++)
      for (let a = s; a + k - 1 <= e; a++)
        for (let p = s; p <= e - k + 1; p++) if (p !== a) out.push({ a, k, p, section: false });
  }
  for (const para of paras.slice(1)) {
    const a = para[0] - 1;
    const k = para.length + 1;
    if (lines[a] !== '' || k > 6) continue;
    const rest = lines.filter((_, row) => row < a || row >= a + k);
    for (let q = 1; q <= rest.length; q++)
      if (q !== a && filled(rest[q - 1]) && (q === rest.length || rest[q] === '')) out.push({ a, k, p: q, section: true });
  }
  return out;
}

export const rangeMove: FaultOp = {
  id: 'range-move',
  level: 12,
  family: 'ranges',
  source: 'sheets',
  skills: [':m'],
  apply(lines, r) {
    if (lines.length < 8) return null;
    const all = moves(lines);
    const sections = all.filter((m) => m.section);
    if (!all.length) return null;
    const { a, k, p, section } = sections.length && r() < 0.3 ? choose(r, sections) : choose(r, all);
    const shown = moved(lines, a, k, p);
    const n = shown.length;
    // The line the block must follow, as the shown text numbers it (0: the very top).
    const dest = a === 0 ? '0' : destOf(a - 1 < p ? a - 1 : a - 1 + k, n);
    const onIt = r() < 0.35;
    const cursor = onIt ? { row: p, col: 0 } : elsewhere(r, shown, p, p + k - 1);
    const keys = onIt ? `${selected(k)}m${dest}<CR>` : `:${exRange(p, p + k - 1, n)}m${dest}<CR>`;
    const where = placeOf(dest);
    const prompt = section
      ? `The section on ${span(p, p + k - 1)} is out of place: it belongs ${where}. Move it with one :m.`
      : `${Span(p, p + k - 1)} ${k > 1 ? 'are' : 'is'} out of order: ${k > 1 ? 'they belong' : 'it belongs'} ${where}. Move ${k > 1 ? 'them' : 'it'} with :m.`;
    const put = a === 0 ? 'ggP' : `${nth(a - 1)}Gp`;
    return planned(shown, lines, prompt, {
      cursor,
      keys,
      skills: [':m', ...(onIt && k > 1 ? ['vis.ex'] : [])],
      alts: [`${onIt ? '' : `${nth(p)}G`}${k}dd${put}`, `:${exRange(p, p + k - 1, n)}m${dest}<CR>`],
    });
  },
};

/** Pairs of identical blocks (1-4 non-blank lines, at least 6 characters in all): i < j, not overlapping. */
function twins(lines: readonly string[]): { i: number; j: number; k: number }[] {
  const out: { i: number; j: number; k: number }[] = [];
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      let k = 0;
      while (k < 4 && i + k < j && j + k < lines.length && filled(lines[i + k]) && lines[i + k] === lines[j + k]) k++;
      if (k && lines.slice(i, i + k).join('').length >= 6) out.push({ i, j, k });
    }
  return out;
}

export const rangeCopy: FaultOp = {
  id: 'range-copy',
  level: 12,
  family: 'ranges',
  source: 'sheets',
  skills: [':t'],
  apply(lines, r) {
    const all = twins(lines);
    if (!all.length) return null;
    const { i, j, k } = choose(r, all);
    // One copy goes missing; the other one is the source.
    const [gone, src] = r() < 0.7 ? [j, i] : [i, j];
    const shown = lines.filter((_, row) => row < gone || row >= gone + k);
    const n = shown.length;
    const s = src < gone ? src : src - k;
    const dest = destOf(gone - 1, n);
    const onIt = r() < 0.3;
    const cursor = onIt ? { row: s, col: 0 } : elsewhere(r, shown, s, s + k - 1);
    const keys = onIt ? `${selected(k)}t${dest}<CR>` : `:${exRange(s, s + k - 1, n)}t${dest}<CR>`;
    const which = k > 1 ? `The ${k} lines at ${span(s, s + k - 1)}` : `${Span(s, s)}`;
    const put = dest === '0' ? 'ggP' : dest === '$' ? 'Gp' : `${dest}Gp`;
    return planned(shown, lines, `${which} should appear again ${placeOf(dest)}. Copy ${k > 1 ? 'them' : 'it'} there with :t.`, {
      cursor,
      keys,
      skills: [':t', ...(onIt && k > 1 ? ['vis.ex'] : [])],
      alts: [`:${exRange(s, s + k - 1, n)}co${dest}<CR>`, `${onIt ? '' : `${nth(s)}G`}${k > 1 ? `${k}yy` : 'yy'}${put}`],
    });
  },
};

export const RANGE_OPS: readonly FaultOp[] = [rangeDelete, rangeMove, rangeCopy];
