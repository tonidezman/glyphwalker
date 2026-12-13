/** Faults in the shape of lines: lost endings, missing, extra, split, swapped or glued lines, trailing junk. */
import { JUNK_LINES, JUNK_TAILS } from '../corpus';
import { below, choose, type Rand } from '../rand';
import { indentOf, nth } from '../text';
import { fault } from './chars';
import { atCell, onRow, type Fault, type FaultOp, type Repair } from './types';

const rows = (lines: readonly string[], ok: (line: string, row: number) => boolean): number[] =>
  lines.map((_, i) => i).filter((i) => ok(lines[i], i));

const pickRow = (r: Rand, xs: number[]): number | null => (xs.length ? choose(r, xs) : null);

function linesFault(lines: readonly string[], bad: readonly string[], prompt: string, repairs: Repair[], shortcuts: Repair[] = []): Fault {
  return { text: bad.join('\n'), target: lines.join('\n'), prompt, repairs, shortcuts };
}

const ENDINGS = ';,:{.)';

export const missingEnd: FaultOp = {
  id: 'missing-end',
  level: 1,
  skills: ['A'],
  apply(lines, r) {
    const row = pickRow(r, rows(lines, (l) => l.trim().length >= 4 && ENDINGS.includes(l[l.length - 1]) && l[l.length - 2] !== ' '));
    if (row === null) return null;
    const line = lines[row];
    const ch = line[line.length - 1];
    return fault(lines, row, line.slice(0, -1), `Line ${nth(row)} lost its final "${ch}". Append it.`,
      [{ at: onRow(row), pre: 'A', text: ch, post: '<Esc>', skills: ['A'] }]);
  },
};

export const missingLine: FaultOp = {
  id: 'missing-line',
  level: 1,
  skills: ['o', 'O'],
  apply(lines, r) {
    // Unindented lines only, next to unindented neighbours, so autoindent dialects agree.
    const flat = (i: number) => i >= 0 && i < lines.length && indentOf(lines[i]) === 0;
    const row = pickRow(r, rows(lines, (l, i) => lines.length > 1 && l.length > 0 && l.length <= 16 && flat(i) && (flat(i - 1) || flat(i + 1))));
    if (row === null) return null;
    const line = lines[row];
    const repairs: Repair[] = [];
    if (flat(row - 1)) repairs.push({ at: onRow(row - 1), pre: 'o', text: line, post: '<Esc>', skills: ['o'] });
    if (flat(row + 1)) repairs.push({ at: onRow(row), pre: 'O', text: line, post: '<Esc>', skills: ['O'] });
    const prompt = row ? `A line went missing after line ${row}. Put it back.` : 'The first line went missing. Put it back.';
    return linesFault(lines, lines.filter((_, i) => i !== row), prompt, repairs);
  },
};

export const extraLine: FaultOp = {
  id: 'extra-line',
  level: 2,
  skills: ['dd'],
  apply(lines, r) {
    const row = below(r, lines.length + 1);
    const copy = row > 0 && lines[row - 1].trim().length > 0 && r() < 0.4;
    const junk = copy ? lines[row - 1] : choose(r, JUNK_LINES.filter((j) => !lines.includes(j)));
    const bad = [...lines.slice(0, row), junk, ...lines.slice(row)];
    const repairs: Repair[] = [{ at: onRow(row), pre: 'dd', skills: ['dd'] }];
    if (copy) repairs.push({ at: onRow(row - 1), pre: 'dd', skills: ['dd'] });
    const prompt = copy ? `Line ${row} appears twice. Delete one copy.` : `Line ${nth(row)} does not belong. Delete it.`;
    return linesFault(lines, bad, prompt, repairs, row > 0 ? [{ at: onRow(row - 1), pre: 'JD', skills: ['J', 'D'] }] : []);
  },
};

export const splitLine: FaultOp = {
  id: 'split-line',
  level: 2,
  skills: ['J'],
  apply(lines, r) {
    // A single space that J will put back exactly: no sentence end before it ('joinspaces'), no ')' after it.
    const cuts: [number, number][] = [];
    lines.forEach((l, row) => {
      for (let k = indentOf(l) + 1; k < l.length - 1; k++)
        if (l[k] === ' ' && !' .!?'.includes(l[k - 1]) && l[k + 1] !== ' ' && l[k + 1] !== ')') cuts.push([row, k]);
    });
    if (!cuts.length) return null;
    const [row, k] = choose(r, cuts);
    const line = lines[row];
    const bad = [...lines.slice(0, row), line.slice(0, k), line.slice(k + 1), ...lines.slice(row + 1)];
    return linesFault(lines, bad, `Line ${nth(row)} broke in two. Join it back.`, [{ at: onRow(row), pre: 'J', skills: ['J'] }]);
  },
};

export const swapLines: FaultOp = {
  id: 'swap-lines',
  level: 3,
  skills: ['ddp'],
  apply(lines, r) {
    const row = pickRow(r, rows(lines, (l, i) => i + 1 < lines.length && l !== lines[i + 1] && l.trim() !== '' && lines[i + 1].trim() !== ''));
    if (row === null) return null;
    const bad = lines.slice();
    [bad[row], bad[row + 1]] = [bad[row + 1], bad[row]];
    return linesFault(lines, bad, `Lines ${nth(row)} and ${nth(row + 1)} are in the wrong order. Swap them.`,
      [{ at: onRow(row), pre: 'ddp', skills: ['ddp'] }]);
  },
};

export const joinedLines: FaultOp = {
  id: 'joined-lines',
  aims: true,
  level: 4,
  skills: ['r'],
  apply(lines, r) {
    const flat = (l: string) => l.length > 0 && indentOf(l) === 0 && !l.endsWith(' ');
    const row = pickRow(r, rows(lines, (l, i) => i + 1 < lines.length && flat(l) && flat(lines[i + 1]) && l.length + lines[i + 1].length < 40));
    if (row === null) return null;
    const col = lines[row].length;
    const bad = [...lines.slice(0, row), `${lines[row]} ${lines[row + 1]}`, ...lines.slice(row + 2)];
    return linesFault(lines, bad, `Lines ${nth(row)} and ${nth(row + 1)} got glued together. Split them apart.`,
      [{ at: atCell(row, col), pre: 'r<CR>', skills: ['r<CR>'] }]);
  },
};

export const trailingJunk: FaultOp = {
  id: 'trailing-junk',
  aims: true,
  level: 2,
  skills: ['D'],
  apply(lines, r) {
    const row = pickRow(r, rows(lines, (l) => l.trim().length > 0 && l.length <= 34));
    if (row === null) return null;
    const line = lines[row];
    const tails = JUNK_TAILS.filter((t) => !line.includes(t[1]));
    if (!tails.length) return null;
    return fault(lines, row, line + choose(r, tails), `Junk got stuck to the end of line ${nth(row)}. Cut it off.`,
      [{ at: atCell(row, line.length), pre: 'D', skills: ['D'] }]);
  },
};
