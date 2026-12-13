/** Faults inside a word, each undone by a one- or two-key command on the right letter. */
import { STRAY_CHARS } from '../corpus';
import { choose, type Rand } from '../rand';
import { spans, splice, withLine, WORD } from '../text';
import { atCell, type Fault, type FaultOp, type Repair } from './types';

interface Letter {
  row: number;
  col: number;
  ch: string;
  /** The whole word and the letter's index in it. */
  word: string;
  i: number;
}

function letters(lines: readonly string[], minLen: number): Letter[] {
  const out: Letter[] = [];
  for (const w of spans(lines, WORD)) {
    if (w.text.length < minLen) continue;
    for (let i = 0; i < w.text.length; i++) out.push({ row: w.row, col: w.col + i, ch: w.text[i], word: w.text, i });
  }
  return out;
}

export function fault(lines: readonly string[], row: number, line: string, prompt: string, repairs: Repair[], shortcuts: Repair[] = []): Fault {
  return { text: withLine(lines, row, line).join('\n'), target: lines.join('\n'), prompt, repairs, shortcuts };
}

const pickFrom = <T>(r: Rand, xs: readonly T[]): T | null => (xs.length ? choose(r, xs) : null);
const respell = (l: Letter, middle: string, del = 1) => l.word.slice(0, l.i) + middle + l.word.slice(l.i + del);

export const dupLetter: FaultOp = {
  id: 'dup-letter',
  aims: true,
  level: 1,
  skills: ['x'],
  apply(lines, r) {
    const l = pickFrom(r, letters(lines, 3).filter((l) => lines[l.row][l.col - 1] !== l.ch && lines[l.row][l.col + 1] !== l.ch));
    if (!l) return null;
    return fault(lines, l.row, splice(lines[l.row], l.col, 0, l.ch), `A letter is doubled in "${respell(l, l.ch + l.ch)}". Delete one.`,
      [{ at: atCell(l.row, l.col, l.col + 1), pre: 'x', skills: ['x'] }],
      [{ at: atCell(l.row, l.col + 1, l.col + 2), pre: 'X', skills: ['X'] }]);
  },
};

export const strayChar: FaultOp = {
  id: 'stray-char',
  aims: true,
  level: 1,
  skills: ['x'],
  apply(lines, r) {
    const l = pickFrom(r, letters(lines, 3).filter((l) => l.i > 0));
    if (!l) return null;
    const free = [...STRAY_CHARS].filter((c) => !lines[l.row].includes(c));
    if (!free.length) return null;
    const c = choose(r, free);
    return fault(lines, l.row, splice(lines[l.row], l.col, 0, c), `A stray "${c}" crept into "${respell(l, c + l.ch)}". Delete it.`,
      [{ at: atCell(l.row, l.col), pre: 'x', skills: ['x'] }],
      [{ at: atCell(l.row, l.col + 1), pre: 'X', skills: ['X'] }]);
  },
};

export const wrongLetter: FaultOp = {
  id: 'wrong-letter',
  aims: true,
  level: 1,
  skills: ['r'],
  apply(lines, r) {
    const l = pickFrom(r, letters(lines, 3));
    if (!l) return null;
    const line = lines[l.row];
    const near = [line[l.col - 1], l.ch, line[l.col + 1]].map((c) => (c ?? '').toLowerCase());
    let c = choose(r, [...'abcdefghijklmnopqrstuvwxyz'].filter((c) => !near.includes(c)));
    if (l.ch !== l.ch.toLowerCase()) c = c.toUpperCase();
    return fault(lines, l.row, splice(line, l.col, 1, c), `"${respell(l, c)}" should read "${l.word}". Replace the wrong letter.`,
      [{ at: atCell(l.row, l.col), pre: 'r', text: l.ch, skills: ['r'] }]);
  },
};

export const flipCase: FaultOp = {
  id: 'flip-case',
  aims: true,
  level: 1,
  skills: ['~'],
  apply(lines, r) {
    const l = pickFrom(r, letters(lines, 2));
    if (!l) return null;
    const c = l.ch === l.ch.toLowerCase() ? l.ch.toUpperCase() : l.ch.toLowerCase();
    return fault(lines, l.row, splice(lines[l.row], l.col, 1, c), `One letter of "${respell(l, c)}" has the wrong case. Toggle it.`,
      [{ at: atCell(l.row, l.col), pre: '~', skills: ['~'] }]);
  },
};

export const missingLetter: FaultOp = {
  id: 'missing-letter',
  aims: true,
  level: 1,
  skills: ['i', 'a'],
  apply(lines, r) {
    const l = pickFrom(r, letters(lines, 4));
    if (!l) return null;
    const bad = splice(lines[l.row], l.col, 1);
    const repairs: Repair[] = [];
    if (l.col < bad.length) repairs.push({ at: atCell(l.row, l.col), pre: 'i', text: l.ch, post: '<Esc>', skills: ['i'] });
    if (l.col > 0) repairs.push({ at: atCell(l.row, l.col - 1), pre: 'a', text: l.ch, post: '<Esc>', skills: ['a'] });
    return fault(lines, l.row, bad, `"${respell(l, '')}" is missing a letter. It should read "${l.word}".`, repairs);
  },
};

export const transpose: FaultOp = {
  id: 'transpose',
  aims: true,
  level: 3,
  skills: ['xp'],
  apply(lines, r) {
    const l = pickFrom(r, letters(lines, 3).filter((l) => l.i + 1 < l.word.length && l.word[l.i + 1] !== l.ch));
    if (!l) return null;
    const swapped = l.word[l.i + 1] + l.ch;
    return fault(lines, l.row, splice(lines[l.row], l.col, 2, swapped), `Two letters swapped places in "${respell(l, swapped, 2)}".`,
      [{ at: atCell(l.row, l.col), pre: 'xp', skills: ['xp'] }],
      [{ at: atCell(l.row, l.col + 1), pre: 'Xp', skills: ['X', 'p'] }]);
  },
};
