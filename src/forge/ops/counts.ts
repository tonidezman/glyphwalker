/** Act II, the Tally Crab: one fault that a single counted command undoes (4dd, 3J, c3w, 5>>, 4<<, d3w). */
import { JUNK_LINES, JUNK_WORDS } from '../corpus';
import { below, choose, type Rand } from '../rand';
import { indentOf, nth, spans, splice, WORD } from '../text';
import { fault } from './chars';
import { atCell, onRow, type Fault, type FaultOp, type Repair } from './types';

const span = (a: number, b: number) => `${nth(a)} to ${nth(b)}`;

/** Maximal runs of consecutive rows that satisfy `ok`. */
function runs(lines: readonly string[], ok: (line: string) => boolean): number[][] {
  const out: number[][] = [];
  let cur: number[] = [];
  lines.forEach((l, i) => {
    if (ok(l)) cur.push(i);
    else {
      if (cur.length) out.push(cur);
      cur = [];
    }
  });
  if (cur.length) out.push(cur);
  return out;
}

/** k (between min and max) consecutive rows inside one run long enough to hold them. */
function block(r: Rand, rs: number[][], min: number, max: number): number[] | null {
  const fit = rs.filter((run) => run.length >= min);
  if (!fit.length) return null;
  const run = choose(r, fit);
  const k = min + below(r, Math.min(max, run.length) - min + 1);
  const from = below(r, run.length - k + 1);
  return run.slice(from, from + k);
}

const shifted = (lines: readonly string[], rows: readonly number[], edit: (l: string) => string, f: Omit<Fault, 'text' | 'target'>): Fault => ({
  ...f,
  text: lines.map((l, i) => (rows.includes(i) ? edit(l) : l)).join('\n'),
  target: lines.join('\n'),
});

export const countDelete: FaultOp = {
  id: 'count-dd',
  level: 6,
  family: 'counts',
  skills: ['count', 'dd'],
  apply(lines, r) {
    const pool = JUNK_LINES.filter((j) => !lines.includes(j));
    if (!pool.length) return null;
    const k = 3 + below(r, 4);
    const row = below(r, lines.length + 1);
    const bad = [...lines.slice(0, row), ...Array.from({ length: k }, () => choose(r, pool)), ...lines.slice(row)];
    const last = row + k - 1;
    const shortcuts: Repair[] = [
      { at: onRow(row), pre: `d${k - 1}j`, skills: ['count', 'd'] },
      { at: onRow(last), pre: `d${k - 1}k`, skills: ['count', 'd'] },
    ];
    if (last === bad.length - 1) shortcuts.push({ at: onRow(row), pre: 'dG', skills: ['d', 'G'] });
    if (row === 0) shortcuts.push({ at: onRow(last), pre: 'dgg', skills: ['d', 'gg'] });
    return {
      text: bad.join('\n'),
      target: lines.join('\n'),
      prompt: `Lines ${span(row, last)} are junk. Delete all ${k} with one counted command.`,
      repairs: [{ at: onRow(row), pre: `${k}dd`, skills: ['count', 'dd'] }],
      shortcuts,
    };
  },
};

export const countJoin: FaultOp = {
  id: 'count-join',
  level: 6,
  family: 'counts',
  skills: ['count', 'J'],
  apply(lines, r) {
    // Single spaces J puts back exactly: no sentence end before them ('joinspaces'), no ')' after them.
    const cuts = lines.map((l) => {
      const out: number[] = [];
      for (let k = indentOf(l) + 1; k < l.length - 1; k++) if (l[k] === ' ' && !' .!?'.includes(l[k - 1]) && l[k + 1] !== ' ' && l[k + 1] !== ')') out.push(k);
      return out;
    });
    const rows = lines.flatMap((_, i) => (cuts[i].length >= 2 ? [i] : []));
    if (!rows.length) return null;
    const row = choose(r, rows);
    const pieces = Math.min(2 + below(r, 2), cuts[row].length) + 1;
    const at = cuts[row].slice();
    const pick: number[] = [];
    while (pick.length < pieces - 1) pick.push(at.splice(below(r, at.length), 1)[0]);
    pick.sort((a, b) => a - b);
    const line = lines[row];
    const parts = [0, ...pick.map((k) => k + 1)].map((s, i) => line.slice(s, i < pick.length ? pick[i] : line.length));
    return {
      text: [...lines.slice(0, row), ...parts, ...lines.slice(row + 1)].join('\n'),
      target: lines.join('\n'),
      prompt: `Line ${nth(row)} broke into ${pieces} pieces. Join them with one counted command.`,
      repairs: [{ at: onRow(row), pre: `${pieces}J`, skills: ['count', 'J'] }],
    };
  },
};

export const countChange: FaultOp = {
  id: 'count-cw',
  aims: true,
  level: 6,
  family: 'counts',
  skills: ['count', 'cw'],
  apply(lines, r) {
    // Runs of plain words joined by single spaces, each run starting a line or after a space.
    const words = spans(lines, WORD);
    const starts: [number, number][] = [];
    words.forEach((w, i) => {
      const line = lines[w.row];
      if (w.col > 0 && line[w.col - 1] !== ' ') return;
      const end = (j: number) => words[j].col + words[j].text.length;
      let n = 1;
      while (i + n < words.length && words[i + n].row === w.row && words[i + n].col === end(i + n - 1) + 1 && line[end(i + n - 1)] === ' ') n++;
      if (n >= 2) starts.push([i, n]);
    });
    if (!starts.length) return null;
    const [i, n] = choose(r, starts);
    const k = Math.min(n, 2 + below(r, 3));
    const run = words.slice(i, i + k);
    const { row, col } = run[0];
    const line = lines[row];
    const junk: string[] = [];
    for (const w of run) {
      const ok = JUNK_WORDS.filter((j) => !junk.includes(j) && !line.includes(j) && j[0] !== w.text[0].toLowerCase() && j.length !== w.text.length);
      if (!ok.length) return null;
      junk.push(choose(r, ok));
    }
    const was = run.map((w) => w.text).join(' ');
    const end = col + was.length;
    const bad = line.slice(0, col) + junk.join(' ') + line.slice(end);
    const start = atCell(row, col);
    const shortcuts: Repair[] = [{ at: start, pre: `c${k}e`, text: was, post: '<Esc>', skills: ['count', 'ce'] }];
    if (end === line.length) shortcuts.push({ at: start, pre: 'C', text: was, post: '<Esc>', skills: ['C'] });
    return fault(lines, row, bad, `${k} words on line ${nth(row)} turned to junk. Change them back to "${was}" in one go.`,
      [{ at: start, pre: `c${k}w`, text: was, post: '<Esc>', skills: ['count', 'cw'] }], shortcuts);
  },
};

export const countIndent: FaultOp = {
  id: 'count-indent',
  level: 6,
  family: 'counts',
  skills: ['count', '>>'],
  apply(lines, r) {
    const rows = block(r, runs(lines, (l) => l.trim().length > 0 && indentOf(l) >= 2), 3, 6);
    if (!rows) return null;
    const [a, b] = [rows[0], rows[rows.length - 1]];
    const k = rows.length;
    return shifted(lines, rows, (l) => l.slice(2), {
      prompt: `Lines ${span(a, b)} lost one level of indent. Shift all ${k} right with one counted command.`,
      repairs: [{ at: onRow(a), pre: `${k}>>`, skills: ['count', '>>'] }],
      shortcuts: [{ at: onRow(a), pre: `>${k - 1}j`, skills: ['count', '>'] }, { at: onRow(b), pre: `>${k - 1}k`, skills: ['count', '>'] }],
    });
  },
};

export const countOutdent: FaultOp = {
  id: 'count-outdent',
  level: 6,
  family: 'counts',
  skills: ['count', '<<'],
  apply(lines, r) {
    const rows = block(r, runs(lines, (l) => l.trim().length > 0), 3, 6);
    if (!rows) return null;
    const [a, b] = [rows[0], rows[rows.length - 1]];
    const k = rows.length;
    return shifted(lines, rows, (l) => `  ${l}`, {
      prompt: `Lines ${span(a, b)} are indented one level too deep. Shift all ${k} left at once.`,
      repairs: [{ at: onRow(a), pre: `${k}<<`, skills: ['count', '<<'] }],
      shortcuts: [{ at: onRow(a), pre: `<${k - 1}j`, skills: ['count', '<'] }, { at: onRow(b), pre: `<${k - 1}k`, skills: ['count', '<'] }],
    });
  },
};

export const countDeleteWords: FaultOp = {
  id: 'count-dw',
  aims: true,
  level: 6,
  family: 'counts',
  skills: ['count', 'dw'],
  apply(lines, r) {
    // Before a free-standing word, so the counted dw stops right at it.
    const w = spans(lines, WORD).filter((w) => w.col === 0 || lines[w.row][w.col - 1] === ' ');
    if (!w.length) return null;
    const at = choose(r, w);
    const line = lines[at.row];
    const k = 2 + below(r, 3);
    const junk: string[] = [];
    while (junk.length < k) {
      const ok = JUNK_WORDS.filter((j) => !junk.includes(j) && !line.includes(j));
      if (!ok.length) return null;
      junk.push(choose(r, ok));
    }
    const bad = splice(line, at.col, 0, `${junk.join(' ')} `);
    const start = atCell(at.row, at.col);
    return fault(lines, at.row, bad, `${k} junk words crept into line ${nth(at.row)}: "${junk.join(' ')}". Delete them with one counted command.`,
      [{ at: start, pre: `d${k}w`, skills: ['count', 'dw'] }],
      [{ at: start, pre: `${k}dw`, skills: ['count', 'dw'] }, { at: start, pre: `d${k}W`, skills: ['count', 'dW'] }]);
  },
};

export const COUNT_OPS: readonly FaultOp[] = [countDelete, countJoin, countChange, countIndent, countOutdent, countDeleteWords];
