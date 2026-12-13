/**
 * Act II, the Cipher Owl: text that must be carried somewhere else, where the unnamed register alone is not
 * enough. A yanked word or line put over two places (the second put comes from "0, since the first one
 * swapped the unnamed register), and scattered lines collected into one named register ("a, then "A).
 */
import { JUNK_LINES, JUNK_WORDS } from '../corpus';
import { below, choose, type Rand } from '../rand';
import { nth, spans, splice, type Span } from '../text';
import { inCols, onRow, type Fault, type FaultOp, type Repair } from './types';

/** n distinct items, in document order. */
function some<T extends { row: number; col?: number }>(r: Rand, xs: readonly T[], n: number): T[] {
  const left = xs.slice();
  const out: T[] = [];
  while (out.length < n && left.length) out.push(left.splice(below(r, left.length), 1)[0]);
  return out.sort((a, b) => a.row - b.row || (a.col ?? 0) - (b.col ?? 0));
}

/** Yank at the source, put over one target, put over the other from "0; in either order. */
function carry(yank: Repair, first: (rp: Repair) => Repair, second: (rp: Repair) => Repair, a: Repair, b: Repair): Repair[] {
  const chain = (x: Repair, y: Repair): Repair => ({ ...yank, then: { ...first(x), then: second(y) } });
  return [chain(a, b), chain(b, a)];
}

export const regPasteWord: FaultOp = {
  id: 'reg-paste-word',
  aims: true,
  level: 10,
  family: 'register',
  skills: ['"0', 'viwp'],
  apply(lines, r) {
    const text = lines.join('\n');
    const byWord = new Map<string, Span[]>();
    for (const w of spans(lines, /\b[A-Za-z_]\w{4,}\b/g)) byWord.set(w.text, [...(byWord.get(w.text) ?? []), w]);
    // Two targets on different rows, so fixing one never shifts the other.
    const fits = [...byWord].filter(([, ws]) => ws.length >= 3 && new Set(ws.map((w) => w.row)).size >= 2);
    if (!fits.length) return null;
    const [word, all] = choose(r, fits);
    const src = choose(r, all);
    const rest = all.filter((w) => w !== src);
    const rows = [...new Set(rest.map((w) => w.row))];
    if (rows.length < 2) return null;
    const [ra, rb] = some(r, rows.map((row) => ({ row })), 2).map((x) => x.row);
    const [ta, tb] = [choose(r, rest.filter((w) => w.row === ra)), choose(r, rest.filter((w) => w.row === rb))];
    const junks = JUNK_WORDS.filter((j) => !text.includes(j) && j.length !== word.length);
    if (junks.length < 2) return null;
    const ja = choose(r, junks);
    const jb = choose(r, junks.filter((j) => j !== ja));
    const bad = lines.map((l, row) => (row === ta.row ? splice(l, ta.col, word.length, ja) : row === tb.row ? splice(l, tb.col, word.length, jb) : l));
    const A = inCols(ta.row, ta.col, ta.col + ja.length - 1);
    const B = inCols(tb.row, tb.col, tb.col + jb.length - 1);
    // The source moves when a junk word of another length sits before it on its row.
    const col = src.col + ([[ta, ja], [tb, jb]] as const).reduce((d, [t, j]) => d + (t.row === src.row && t.col < src.col ? j.length - word.length : 0), 0);
    const yank: Repair = { at: inCols(src.row, col, col + word.length - 1), pre: 'yiw', skills: ['yiw'] };
    const put = (rp: Repair): Repair => ({ ...rp, pre: 'viwp', skills: ['viwp'] });
    const again = (rp: Repair): Repair => ({ ...rp, pre: 'viw"0p', skills: ['viwp', '"0'] });
    const site = (at: Repair['at']): Repair => ({ at, pre: '', skills: [] });
    const retype = (x: Repair['at'], y: Repair['at']): Repair => ({
      at: x, pre: 'ciw', text: word, post: '<Esc>', skills: ['ciw'], then: { at: y, pre: 'ciw', text: word, post: '<Esc>', skills: ['ciw'] },
    });
    return {
      text: bad.join('\n'),
      target: text,
      prompt: `"${word}" got garbled on lines ${nth(ta.row)} and ${nth(tb.row)}. Yank it once and put it over both: the second put comes from "0.`,
      repairs: carry(yank, put, again, site(A), site(B)),
      shortcuts: [retype(A, B), retype(B, A)],
    };
  },
};

export const regPasteLine: FaultOp = {
  id: 'reg-paste-line',
  level: 10,
  family: 'register',
  skills: ['"0', 'Vp'],
  apply(lines, r) {
    const byLine = new Map<string, number[]>();
    lines.forEach((l, row) => l.trim().length >= 6 && byLine.set(l, [...(byLine.get(l) ?? []), row]));
    const fits = [...byLine].filter(([, rows]) => rows.length >= 3);
    if (!fits.length) return null;
    const [line, all] = choose(r, fits);
    const src = choose(r, all);
    const [ra, rb] = some(r, all.filter((row) => row !== src).map((row) => ({ row })), 2).map((x) => x.row);
    const pool = JUNK_LINES.filter((j) => !lines.includes(j));
    if (pool.length < 2) return null;
    const ja = choose(r, pool);
    const jb = choose(r, pool.filter((j) => j !== ja));
    const bad = lines.map((l, row) => (row === ra ? ja : row === rb ? jb : l));
    const put = (rp: Repair): Repair => ({ ...rp, pre: 'Vp', skills: ['Vp'] });
    const again = (rp: Repair): Repair => ({ ...rp, pre: 'V"0p', skills: ['Vp', '"0'] });
    const site = (row: number): Repair => ({ at: onRow(row), pre: '', skills: [] });
    const retype = (x: number, y: number): Repair => ({
      at: onRow(x), pre: 'S', text: line, post: '<Esc>', skills: ['S'], then: { at: onRow(y), pre: 'S', text: line, post: '<Esc>', skills: ['S'] },
    });
    const fault: Fault = {
      text: bad.join('\n'),
      target: lines.join('\n'),
      prompt: `Lines ${nth(ra)} and ${nth(rb)} should both be copies of line ${nth(src)}. Yank it once and put it over both: the second put comes from "0.`,
      repairs: carry({ at: onRow(src), pre: 'yy', skills: ['yy'] }, put, again, site(ra), site(rb)),
      shortcuts: [retype(ra, rb), retype(rb, ra)],
    };
    return fault;
  },
};

/** The first word of a line, when it can follow ^ in a search pattern unchanged. */
const lead = (l: string): string | null => {
  const w = /^([A-Za-z#][\w#]*)\s/.exec(l);
  return w ? w[1] : null;
};

export const regGather: FaultOp = {
  id: 'reg-gather',
  level: 10,
  family: 'register',
  source: 'files',
  skills: ['"a', '"A'],
  apply(lines, r) {
    // A block of 2-4 lines sharing their first word, at the top of the file or ending it.
    const found: { from: number; k: number; kw: string }[] = [];
    for (let i = 0; i < lines.length; ) {
      const kw = lead(lines[i]);
      let j = i + 1;
      while (kw && j < lines.length && lead(lines[j]) === kw) j++;
      const k = j - i;
      const owned = kw && lines.filter((l) => l.startsWith(kw)).length === k;
      // (A gathered tail must follow a non-blank line: a buffer cannot end in an empty line.)
      const tail = j === lines.length && i > 0 && lines[i - 1].trim() !== '';
      if (kw && owned && k >= 2 && k <= 4 && (i <= 3 || tail)) found.push({ from: i, k, kw });
      i = j;
    }
    if (!found.length) return null;
    const { from, k, kw } = choose(r, found);
    const top = from <= 3 && from + k < lines.length;
    const block = lines.slice(from, from + k);
    const before = lines.slice(0, from);
    const after = lines.slice(from + k);
    // Scatter into the rest of the file, never next to each other, never onto the first line.
    const body = top ? after : before;
    const slots = Array.from({ length: body.length }, (_, i) => i + 1).filter((s) => s < body.length || top);
    const picked: number[] = [];
    for (const s of some(r, slots.map((row) => ({ row })), slots.length).map((x) => x.row)) {
      if (picked.length < k && picked.every((p) => Math.abs(p - s) >= 2)) picked.push(s);
    }
    if (picked.length < k) return null;
    picked.sort((a, b) => a - b);
    const scattered: string[] = [];
    body.forEach((l, i) => {
      scattered.push(l);
      const at = picked.indexOf(i + 1);
      if (at >= 0) scattered.push(block[at]);
    });
    const bad = top ? [...before, ...scattered] : scattered;
    if (bad[0]?.startsWith(kw)) return null;
    const put = top ? (from === 0 ? 'gg"aP' : `${from}G"ap`) : 'G"ap';
    const keys = `/^${kw}<CR>"add${'n"Add'.repeat(k - 1)}${put}`;
    const where = top ? (from === 0 ? 'at the top' : `after line ${from}`) : 'at the end';
    return {
      text: bad.join('\n'),
      target: lines.join('\n'),
      prompt: `The ${k} "${kw}" lines got scattered. Collect them in register a ("a for the first, "A to append the rest), then put them back ${where}.`,
      repairs: [],
      plan: {
        cursor: { row: 0, col: 0 },
        keys,
        skills: ['/', 'n', '"a', '"A', 'dd', put.endsWith('P') ? 'P' : 'p'],
        alts: [`:g/^${kw}/d A<CR>${put}`, ...(top ? [] : [`:g/^${kw}/m$<CR>`])],
      },
    };
  },
};

export const REGISTER_OPS: readonly FaultOp[] = [regPasteWord, regPasteLine, regGather];
