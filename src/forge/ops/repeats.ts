/** The same fault on several lines: fix it once, then repeat with `j.`, or substitute everything at once. */
import { JUNK_PREFIXES, JUNK_WORDS } from '../corpus';
import { below, choose, type Rand } from '../rand';
import { indentOf, nth, spans, WORD } from '../text';
import { anywhere, atCell, onRow, type Fault, type FaultOp } from './types';

/** Maximal runs of consecutive rows that satisfy `ok` (and agree on `key`), at least two long. */
function runs(lines: readonly string[], ok: (line: string) => boolean, key: (line: string) => string = () => ''): number[][] {
  const out: number[][] = [];
  let cur: number[] = [];
  lines.forEach((line, i) => {
    const prev = cur.length ? lines[cur[cur.length - 1]] : null;
    if (ok(line) && prev !== null && key(prev) === key(line)) cur.push(i);
    else {
      if (cur.length >= 2) out.push(cur);
      cur = ok(line) ? [i] : [];
    }
  });
  if (cur.length >= 2) out.push(cur);
  return out;
}

/** k consecutive rows (2..4) somewhere inside one of the runs. */
function stretch(r: Rand, rs: number[][]): number[] | null {
  if (!rs.length) return null;
  const run = choose(r, rs);
  const k = 2 + below(r, Math.min(4, run.length) - 1);
  const from = below(r, run.length - k + 1);
  return run.slice(from, from + k);
}

const span = (rows: number[]) => (rows.length === 2 ? `Lines ${nth(rows[0])} and ${nth(rows[1])}` : `Lines ${nth(rows[0])} to ${nth(rows[rows.length - 1])}`);
const again = (rows: number[]) => 'j.'.repeat(rows.length - 1);

function rowsFault(lines: readonly string[], rows: number[], edit: (line: string) => string, f: Omit<Fault, 'text' | 'target'>): Fault {
  return { ...f, text: lines.map((l, i) => (rows.includes(i) ? edit(l) : l)).join('\n'), target: lines.join('\n') };
}

/** A Visual block down the rows, the expert's answer to a short j. chain (only ever a shortcut for `best`). */
const block = (rows: number[]) => `<C-v>${rows.length - 1}j`;

export const repeatEnd: FaultOp = {
  id: 'repeat-end',
  level: 2,
  family: 'dot',
  skills: ['A', '.'],
  apply(lines, r) {
    const ends = (l: string) => l.trim().length >= 3 && ';,:'.includes(l[l.length - 1]) && l[l.length - 2] !== ' ';
    const rows = stretch(r, runs(lines, ends, (l) => l[l.length - 1]));
    if (!rows) return null;
    const ch = lines[rows[0]].slice(-1);
    return rowsFault(lines, rows, (l) => l.slice(0, -1), {
      prompt: `${span(rows)} each lost their final "${ch}". Fix one, then repeat it with the dot.`,
      repairs: [{ at: onRow(rows[0]), pre: 'A', text: ch, post: '<Esc>' + again(rows), skills: ['A', '.'] }],
      shortcuts: [{ at: onRow(rows[0]), pre: `${block(rows)}$A`, text: ch, post: '<Esc>', skills: ['<C-v>', 'A'] }],
    });
  },
};

export const repeatPrefix: FaultOp = {
  id: 'repeat-prefix',
  level: 2,
  family: 'dot',
  skills: ['dw', '.'],
  apply(lines, r) {
    const rows = stretch(r, runs(lines, (l) => l.length > 0 && indentOf(l) === 0));
    if (!rows) return null;
    const free = JUNK_PREFIXES.filter((p) => rows.every((i) => !lines[i].startsWith(p.trim())));
    if (!free.length) return null;
    const junk = choose(r, free);
    const wide = junk.length - 1;
    return rowsFault(lines, rows, (l) => junk + l, {
      prompt: `"${junk.trim()}" got stuck to the start of ${rows.length} lines. Delete it once, then repeat.`,
      repairs: [{ at: atCell(rows[0], 0), pre: 'dw', post: again(rows), skills: ['dw', '.'] }],
      shortcuts: [{ at: atCell(rows[0], 0), pre: `${block(rows)}${wide > 1 ? wide : ''}ld`, skills: ['<C-v>', 'd'] }],
    });
  },
};

/** The common start of two lines after their indentation, cut back to a word boundary ("const ", "- "). */
function sharedPrefix(a: string, b: string): string {
  const x = a.trimStart();
  const y = b.trimStart();
  let n = 0;
  while (n < x.length && n < y.length && x[n] === y[n]) n++;
  const cut = x.slice(0, n).lastIndexOf(' ') + 1;
  return x.slice(0, cut);
}

export const repeatAddPrefix: FaultOp = {
  id: 'repeat-add-prefix',
  level: 5,
  family: 'dot',
  skills: ['I', '.'],
  apply(lines, r) {
    const prefixOf = (i: number) => (i + 1 < lines.length && indentOf(lines[i]) === indentOf(lines[i + 1]) ? sharedPrefix(lines[i], lines[i + 1]) : '');
    const found: number[][] = [];
    for (let i = 0; i + 1 < lines.length; i++) {
      const p = prefixOf(i);
      if (p.length < 2 || p.length > 8 || p.trim() === '') continue;
      let j = i + 1;
      while (j + 1 < lines.length && indentOf(lines[j + 1]) === indentOf(lines[i]) && lines[j + 1].trimStart().startsWith(p)) j++;
      found.push(Array.from({ length: j - i + 1 }, (_, k) => i + k));
    }
    const rows = stretch(r, found);
    if (!rows) return null;
    const p = sharedPrefix(lines[rows[0]], lines[rows[1]]);
    if (!rows.every((i) => lines[i].trimStart().startsWith(p) && lines[i].trimStart().length > p.length)) return null;
    const indent = indentOf(lines[rows[0]]);
    return rowsFault(lines, rows, (l) => l.slice(0, indentOf(l)) + l.trimStart().slice(p.length), {
      prompt: `${span(rows)} lost their "${p.trim()}" prefix. Add it once, then repeat.`,
      repairs: [{ at: onRow(rows[0]), pre: 'I', text: p, post: '<Esc>' + again(rows), skills: ['I', '.'] }],
      shortcuts: [{ at: atCell(rows[0], indent), pre: `${block(rows)}I`, text: p, post: '<Esc>', skills: ['<C-v>', 'I'] }],
    });
  },
};

export const repeatWord: FaultOp = {
  id: 'repeat-word',
  level: 5,
  skills: [':s'],
  apply(lines, r) {
    const text = lines.join('\n');
    const counts = new Map<string, number>();
    for (const w of spans(lines, WORD)) if (w.text.length >= 3) counts.set(w.text, (counts.get(w.text) ?? 0) + 1);
    const words = [...counts].filter(([, n]) => n >= 2).map(([w]) => w);
    if (!words.length) return null;
    const word = choose(r, words);
    const junks = JUNK_WORDS.filter((j) => !text.includes(j) && !j.includes(word) && j[0] !== word[0].toLowerCase());
    if (!junks.length) return null;
    const junk = choose(r, junks);
    const whole = new RegExp(`\\b${word}\\b`, 'g');
    const bad = lines.map((l) => l.replace(whole, junk));
    const hits = bad.map((l) => l.split(junk).length - 1);
    // The junk must appear exactly where it replaced the word, or :s would hit something else.
    if (hits.reduce((a, b) => a + b, 0) !== counts.get(word)) return null;
    const hitRows = hits.flatMap((n, i) => (n ? [i] : []));
    const g = hits.some((n) => n > 1) ? 'g' : '';
    const one = hitRows.length === 1;
    return {
      text: bad.join('\n'),
      target: text,
      prompt: `Every "${word}" turned into "${junk}". Substitute them all back.`,
      repairs: [{ at: one ? onRow(hitRows[0]) : anywhere, pre: ':', text: `${one ? '' : '%'}s/${junk}/${word}/${g}`, post: '<CR>', skills: [':s'] }],
    };
  },
};
