/** Faults on whole words: missing, doubled, stray, wrong, wrong case, or needing a copy from elsewhere. */
import { JUNK_WORDS } from '../corpus';
import { choose, type Rand } from '../rand';
import { nth, spans, splice, WORD, type Span } from '../text';
import { fault } from './chars';
import { atCell, inCols, type FaultOp, type Repair } from './types';

const pickFrom = <T>(r: Rand, xs: readonly T[]): T | null => (xs.length ? choose(r, xs) : null);

/** Free-standing words (not after a dot or bracket) followed by one space and another word on the same line. */
const followed = (lines: readonly string[], min: number, max: number): Span[] =>
  spans(lines, WORD).filter((w) => {
    const line = lines[w.row];
    const end = w.col + w.text.length;
    return w.text.length >= min && w.text.length <= max && (w.col === 0 || line[w.col - 1] === ' ') && line[end] === ' ' && /\S/.test(line[end + 1] ?? '');
  });

const swapCase = (s: string) => [...s].map((c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase())).join('');

/** A junk word that shares neither end nor length with `word`, so retyping the whole word is the honest fix. */
function unlike(r: Rand, word: string, line: string): string | null {
  const w = word.toLowerCase();
  const ok = JUNK_WORDS.filter((j) => j[0] !== w[0] && j[j.length - 1] !== w[w.length - 1] && j.length !== w.length && !line.includes(j));
  return pickFrom(r, ok);
}

export const missingWord: FaultOp = {
  id: 'missing-word',
  aims: true,
  level: 1,
  skills: ['i', 'a'],
  apply(lines, r) {
    const w = pickFrom(r, followed(lines, 2, 8));
    if (!w) return null;
    const line = lines[w.row];
    const repairs: Repair[] = [{ at: atCell(w.row, w.col), pre: 'i', text: `${w.text} `, post: '<Esc>', skills: ['i'] }];
    if (w.col >= 2 && line[w.col - 1] === ' ' && line[w.col - 2] !== ' ')
      repairs.push({ at: atCell(w.row, w.col - 2), pre: 'a', text: ` ${w.text}`, post: '<Esc>', skills: ['a'] });
    return fault(lines, w.row, splice(line, w.col, w.text.length + 1), `The word "${w.text}" went missing from line ${nth(w.row)}. Put it back.`, repairs);
  },
};

export const extraWord: FaultOp = {
  id: 'extra-word',
  aims: true,
  level: 2,
  skills: ['dw'],
  apply(lines, r) {
    const w = pickFrom(r, followed(lines, 2, 8));
    if (!w) return null;
    const n = w.text.length;
    return fault(lines, w.row, splice(lines[w.row], w.col, 0, `${w.text} `), `"${w.text}" is written twice. Delete one.`,
      [{ at: atCell(w.row, w.col, w.col + n + 1), pre: 'dw', skills: ['dw'] }],
      [
        { at: inCols(w.row, w.col, w.col + 2 * n), pre: 'daw', skills: ['daw'] },
        { at: atCell(w.row, w.col, w.col + n + 1), pre: `${n + 1}x`, skills: ['x', 'count'] },
      ]);
  },
};

export const strayWord: FaultOp = {
  id: 'stray-word',
  aims: true,
  level: 3,
  skills: ['daw'],
  apply(lines, r) {
    const w = pickFrom(r, spans(lines, WORD).filter((w) => w.col === 0 || lines[w.row][w.col - 1] === ' '));
    if (!w) return null;
    const line = lines[w.row];
    const junk = pickFrom(r, JUNK_WORDS.filter((j) => !line.includes(j)));
    if (!junk) return null;
    return fault(lines, w.row, splice(line, w.col, 0, `${junk} `), `A stray word "${junk}" crept into line ${nth(w.row)}. Delete it.`,
      [{ at: inCols(w.row, w.col, w.col + junk.length - 1), pre: 'daw', skills: ['daw'] }],
      [
        { at: atCell(w.row, w.col), pre: 'dw', skills: ['dw'] },
        { at: atCell(w.row, w.col), pre: `${junk.length + 1}x`, skills: ['x', 'count'] },
      ]);
  },
};

export const wrongWord: FaultOp = {
  id: 'wrong-word',
  aims: true,
  level: 3,
  skills: ['ciw'],
  apply(lines, r) {
    const w = pickFrom(r, spans(lines, WORD).filter((w) => w.text.length >= 3));
    if (!w) return null;
    const line = lines[w.row];
    const junk = unlike(r, w.text, line);
    if (!junk) return null;
    const bad = splice(line, w.col, w.text.length, junk);
    const start = atCell(w.row, w.col);
    const shortcuts: Repair[] = [
      { at: start, pre: 'cw', text: w.text, post: '<Esc>', skills: ['cw'] },
      { at: atCell(w.row, w.col + junk.length), pre: 'cb', text: w.text, post: '<Esc>', skills: ['cb'] },
    ];
    if (w.col + junk.length === bad.length) shortcuts.push({ at: start, pre: 'C', text: w.text, post: '<Esc>', skills: ['C'] });
    return fault(lines, w.row, bad, `"${junk}" should be "${w.text}". Change the word.`,
      [{ at: inCols(w.row, w.col, w.col + junk.length - 1), pre: 'ciw', text: w.text, post: '<Esc>', skills: ['ciw'] }], shortcuts);
  },
};

export const flipWord: FaultOp = {
  id: 'flip-word',
  aims: true,
  level: 4,
  skills: ['g~'],
  apply(lines, r) {
    const w = pickFrom(r, spans(lines, WORD).filter((w) => w.text.length >= 3));
    if (!w) return null;
    const bad = swapCase(w.text);
    const n = w.text.length;
    return fault(lines, w.row, splice(lines[w.row], w.col, n, bad), `"${bad}" has its case flipped. Toggle the whole word.`,
      [{ at: inCols(w.row, w.col, w.col + n - 1), pre: 'g~iw', skills: ['g~'] }],
      [{ at: atCell(w.row, w.col), pre: `${n}~`, skills: ['~'] }, { at: atCell(w.row, w.col), pre: 'g~e', skills: ['g~'] }]);
  },
};

/** A word in the wrong case all over: gUiw to shout it back, guiw to hush it. */
function caseWord(id: string, up: boolean): FaultOp {
  const op = up ? 'gU' : 'gu';
  return {
    id,
    aims: true,
    level: 4,
    skills: [op],
    apply(lines, r) {
      const w = pickFrom(r, spans(lines, WORD).filter((w) => w.text.length >= 3 && w.text === (up ? w.text.toUpperCase() : w.text.toLowerCase())));
      if (!w) return null;
      const bad = up ? w.text.toLowerCase() : w.text.toUpperCase();
      const n = w.text.length;
      return fault(lines, w.row, splice(lines[w.row], w.col, n, bad), `"${bad}" should be in ${up ? 'capitals' : 'lowercase'}.`,
        [{ at: inCols(w.row, w.col, w.col + n - 1), pre: `${op}iw`, skills: [op] }],
        [{ at: atCell(w.row, w.col), pre: `${n}~`, skills: ['~'] }, { at: atCell(w.row, w.col), pre: `${op}e`, skills: [op] }]);
    },
  };
}

export const upperWord = caseWord('upper-word', true);
export const lowerWord = caseWord('lower-word', false);

/** A long identifier vanished from one line while another line still has it: yank it there, put it here. */
export const copyWord: FaultOp = {
  id: 'copy-word',
  aims: true,
  level: 5,
  skills: ['yiw', 'p', 'P'],
  apply(lines, r) {
    const ids = spans(lines, /\b[A-Za-z_]\w{5,}\b/g);
    const pairs: [Span, Span][] = [];
    for (const gone of ids) for (const src of ids) if (src.text === gone.text && src.row !== gone.row) pairs.push([gone, src]);
    const pair = pickFrom(r, pairs);
    if (!pair) return null;
    const [gone, src] = pair;
    const w = gone.text;
    const bad = splice(lines[gone.row], gone.col, w.length);
    const k = gone.col;
    const yank = inCols(src.row, src.col, src.col + w.length - 1);
    const repairs: Repair[] = [];
    if (k < bad.length) repairs.push({ at: yank, pre: 'yiw', skills: ['yiw'], then: { at: atCell(gone.row, k), pre: 'P', skills: ['P'] } });
    if (k > 0) repairs.push({ at: yank, pre: 'yiw', skills: ['yiw'], then: { at: atCell(gone.row, k - 1), pre: 'p', skills: ['p'] } });
    const shortcuts: Repair[] = [];
    if (k < bad.length) shortcuts.push({ at: atCell(gone.row, k), pre: 'i', text: w, post: '<Esc>', skills: ['i'] });
    if (k > 0) shortcuts.push({ at: atCell(gone.row, k - 1), pre: 'a', text: w, post: '<Esc>', skills: ['a'] });
    return fault(lines, gone.row, bad, `"${w}" is missing from line ${nth(gone.row)}. Copy it from line ${nth(src.row)}.`, repairs, shortcuts);
  },
};
