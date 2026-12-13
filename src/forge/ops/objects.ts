/** Faults inside delimiters and numbers: corrupted strings, argument lists, miscounted values. */
import { JUNK_ARGS, JUNK_STRINGS } from '../corpus';
import { choose, type Rand } from '../rand';
import { nth, spans, splice } from '../text';
import { fault } from './chars';
import type { FaultOp } from './types';

const pickFrom = <T>(r: Rand, xs: readonly T[]): T | null => (xs.length ? choose(r, xs) : null);

/** Junk that shares neither end nor length with `s`, so patching never beats retyping. */
const unlike = (r: Rand, pool: readonly string[], s: string, banned = ''): string | null =>
  pickFrom(r, pool.filter((j) => j[0] !== s[0] && j[j.length - 1] !== s[s.length - 1] && j.length !== s.length && ![...banned].some((c) => j.includes(c))));

export const wrongString: FaultOp = {
  id: 'wrong-string',
  level: 3,
  skills: ['ci"', "ci'"],
  apply(lines, r) {
    const str = pickFrom(r, spans(lines, /"[^"\\]{2,}"|'[^'\\]{2,}'/g));
    if (!str) return null;
    const q = str.text[0];
    const content = str.text.slice(1, -1);
    const junk = unlike(r, JUNK_STRINGS, content, q);
    if (!junk) return null;
    const close = str.col + 1 + junk.length;
    return fault(lines, str.row, splice(lines[str.row], str.col + 1, content.length, junk), `The string should say ${q}${content}${q}. Rewrite it.`,
      [{ at: (p) => p.row === str.row && p.col <= close, pre: `ci${q}`, text: content, post: '<Esc>', skills: [`ci${q}`] }]);
  },
};

export const emptyArgs: FaultOp = {
  id: 'empty-args',
  level: 3,
  skills: ['di('],
  apply(lines, r) {
    const call = pickFrom(r, spans(lines, /\w+\(\)/g));
    if (!call) return null;
    const name = call.text.slice(0, -2);
    const open = call.col + name.length;
    const junk = choose(r, JUNK_ARGS);
    return fault(lines, call.row, splice(lines[call.row], open + 1, 0, junk), `${name}() takes no arguments. Empty the parentheses.`,
      [{ at: (p) => p.row === call.row && p.col <= open + 1 + junk.length, pre: 'di(', skills: ['di('] }]);
  },
};

export const wrongArgs: FaultOp = {
  id: 'wrong-args',
  level: 3,
  skills: ['ci('],
  apply(lines, r) {
    const call = pickFrom(r, spans(lines, /\w+\([^()]{3,16}\)/g));
    if (!call) return null;
    const open = call.col + call.text.indexOf('(');
    const name = call.text.slice(0, open - call.col);
    const args = call.text.slice(open - call.col + 1, -1);
    const junk = unlike(r, JUNK_ARGS, args);
    if (!junk) return null;
    return fault(lines, call.row, splice(lines[call.row], open + 1, args.length, junk), `The arguments to ${name} should be "${args}".`,
      [{ at: (p) => p.row === call.row && p.col <= open + 1 + junk.length, pre: 'ci(', text: args, post: '<Esc>', skills: ['ci('] }]);
  },
};

const DELTAS = [-9, -8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export const wrongNumber: FaultOp = {
  id: 'wrong-number',
  level: 4,
  skills: ['<C-a>', '<C-x>'],
  apply(lines, r) {
    // Plain decimals only: no sign, no leading zero, not glued to letters, dots or minus signs.
    const num = pickFrom(r, spans(lines, /(?<![\w.-])(?:0|[1-9]\d{0,3})(?![\w.])/g));
    if (!num) return null;
    const good = Number(num.text);
    const d = choose(r, DELTAS.filter((d) => good + d >= 0));
    const bad = String(good + d);
    const key = d > 0 ? '<C-x>' : '<C-a>';
    const n = Math.abs(d);
    const end = num.col + bad.length - 1;
    return fault(lines, num.row, splice(lines[num.row], num.col, num.text.length, bad), `The ${bad} on line ${nth(num.row)} should be ${good}.`,
      [{ at: (p) => p.row === num.row && p.col <= end, pre: (n > 1 ? String(n) : '') + key, skills: [key] }]);
  },
};
