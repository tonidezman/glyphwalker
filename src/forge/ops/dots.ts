/**
 * Act II, the Echo Cricket: one fault in several places, fixed once and then repeated with the dot after a
 * search (n.) or a find (;.). The Act I j. repeats (repeats.ts) belong to the same family.
 */
import type { Pos } from '../../vim';
import { JUNK_WORDS } from '../corpus';
import { below, choose, type Rand } from '../rand';
import { nth, offsetOf, spans, WORD, type Span } from '../text';
import { fault } from './chars';
import type { FaultOp, Plan } from './types';

/** A start before `offset` (the first fault): the top of the buffer, or some other cell ahead of it. */
function startBefore(r: Rand, lines: readonly string[], offset: number): Pos {
  const cells: Pos[] = [];
  lines.forEach((l, row) => [...l].forEach((c, col) => c !== ' ' && offsetOf(lines, { row, col }) < offset && cells.push({ row, col })));
  return cells.length && r() < 0.5 ? choose(r, cells) : { row: 0, col: 0 };
}

/** k distinct items, in document order. */
function pickSorted(r: Rand, xs: readonly Span[], k: number): Span[] {
  const left = xs.slice();
  const out: Span[] = [];
  while (out.length < k && left.length) out.push(left.splice(below(r, left.length), 1)[0]);
  return out.sort((a, b) => a.row - b.row || a.col - b.col);
}

const count = (text: string, s: string) => text.split(s).length - 1;

export const dotSearchDelete: FaultOp = {
  id: 'dot-n-delete',
  level: 7,
  family: 'dot',
  skills: ['.', 'n'],
  apply(lines, r) {
    const text = lines.join('\n');
    const words = spans(lines, WORD).filter((w) => (w.col === 0 || lines[w.row][w.col - 1] === ' ') && (w.row > 0 || w.col > 0));
    if (words.length < 3) return null;
    const junks = JUNK_WORDS.filter((j) => !text.includes(j));
    if (!junks.length) return null;
    const junk = choose(r, junks);
    const sites = pickSorted(r, words, Math.min(words.length, 3 + below(r, 2)));
    const bad = lines.map((l, row) => {
      let out = l;
      for (const s of sites.filter((s) => s.row === row).reverse()) out = out.slice(0, s.col) + `${junk} ` + out.slice(s.col);
      return out;
    });
    const k = sites.length;
    const badText = bad.join('\n');
    if (count(badText, junk) !== k) return null;
    const first = badText.indexOf(junk);
    const plan: Plan = {
      cursor: startBefore(r, bad, first),
      keys: `/${junk}<CR>dw${'n.'.repeat(k - 1)}`,
      skills: ['/', 'dw', 'n', '.'],
      alts: [`:%s/${junk} //g<CR>`, `/${junk} <CR>dgn${'.'.repeat(k - 1)}`],
    };
    return {
      text: badText,
      target: text,
      prompt: `"${junk}" crept in ${k} times. Search for it, delete one, then repeat with n and the dot.`,
      repairs: [],
      plan,
    };
  },
};

export const dotSearchChange: FaultOp = {
  id: 'dot-n-change',
  level: 7,
  family: 'dot',
  skills: ['.', 'n'],
  apply(lines, r) {
    const text = lines.join('\n');
    const byWord = new Map<string, Span[]>();
    for (const w of spans(lines, WORD)) if (w.text.length >= 4) byWord.set(w.text, [...(byWord.get(w.text) ?? []), w]);
    const many = [...byWord].filter(([, ws]) => ws.length >= 3);
    if (!many.length) return null;
    const [word, all] = choose(r, many);
    const junks = JUNK_WORDS.filter((j) => !text.includes(j) && !j.includes(word.toLowerCase()) && j[0] !== word[0].toLowerCase());
    if (!junks.length) return null;
    const junk = choose(r, junks);
    const sites = pickSorted(r, all, Math.min(all.length, 3 + below(r, 2)));
    const bad = lines.map((l, row) => {
      let out = l;
      for (const s of sites.filter((s) => s.row === row).reverse()) out = out.slice(0, s.col) + junk + out.slice(s.col + word.length);
      return out;
    });
    const k = sites.length;
    const badText = bad.join('\n');
    const first = badText.indexOf(junk);
    if (count(badText, junk) !== k || first === 0) return null;
    const plan: Plan = {
      cursor: startBefore(r, bad, first),
      keys: `/${junk}<CR>cw${word}<Esc>${'n.'.repeat(k - 1)}`,
      skills: ['/', 'cw', 'n', '.'],
      alts: [`:%s/${junk}/${word}/g<CR>`, `/${junk}<CR>cgn${word}<Esc>${'.'.repeat(k - 1)}`],
    };
    const how = all.length === k ? `Every "${word}" turned into "${junk}"` : `"${word}" turned into "${junk}" in ${k} places`;
    return {
      text: badText,
      target: text,
      prompt: `${how}. Search, change one, then n. the rest.`,
      repairs: [],
      plan,
    };
  },
};

/** Every comma of a line lost the space after it: f,a<Space><Esc> then ;. for the rest. */
export const dotFindSpace: FaultOp = {
  id: 'dot-f-space',
  level: 7,
  family: 'dot',
  skills: ['.', ';'],
  apply(lines, r) {
    const rows = lines.flatMap((l, row) => {
      const commas = count(l, ',');
      return commas >= 2 && commas <= 5 && commas === count(l, ', ') ? [row] : [];
    });
    if (!rows.length) return null;
    const row = choose(r, rows);
    const line = lines[row];
    const k = count(line, ',');
    const first = line.indexOf(',');
    const again = ';.'.repeat(k - 1);
    return fault(lines, row, line.replaceAll(', ', ','), `The ${k} commas on line ${nth(row)} lost their spaces. Fix one, then repeat with ; and the dot.`,
      [{ at: (p) => p.row === row && p.col < first, pre: 'f,a', text: ' ', post: `<Esc>${again}`, skills: ['f', 'a', ';', '.'], commands: ['f', 'a', '<Esc>', ...[...again]] }],
      [{ at: (p) => p.row === row, pre: ':', text: 's/,/, /g', post: '<CR>', skills: [':s'] }]);
  },
};

const SEPARATORS = [',', ':', '-', '_', '.'];
/** Stand-ins that are plain characters both for f and in a :s pattern. */
const STAND_INS = ['+', '#', '%', '@', '!'];

/** Every separator on a line became the wrong character: f{bad}r{good} then ;. for the rest. */
export const dotFindSwap: FaultOp = {
  id: 'dot-f-swap',
  aims: true,
  level: 7,
  family: 'dot',
  skills: ['.', ';'],
  apply(lines, r) {
    const options = lines.flatMap((l, row) => SEPARATORS.filter((s) => count(l, s) >= 3 && count(l, s) <= 5).map((s) => ({ row, s })));
    if (!options.length) return null;
    const { row, s } = choose(r, options);
    const line = lines[row];
    const stand = STAND_INS.filter((c) => !line.includes(c));
    if (!stand.length) return null;
    const b = choose(r, stand);
    const k = count(line, s);
    const first = line.indexOf(s);
    const again = ';.'.repeat(k - 1);
    const name = (c: string) => (c === '.' ? 'dot' : `"${c}"`);
    return fault(lines, row, line.replaceAll(s, b), `Every ${name(s)} on line ${nth(row)} became "${b}". Fix one, then repeat with ; and the dot.`,
      [{ at: (p) => p.row === row && p.col < first, pre: `f${b}r${s}`, post: again, skills: ['f', 'r', ';', '.'], commands: ['f', 'r', ...[...again]] }],
      [{ at: (p) => p.row === row, pre: ':', text: `s/${b}/${s}/g`, post: '<CR>', skills: [':s'] }]);
  },
};

export const DOT_OPS: readonly FaultOp[] = [dotSearchDelete, dotSearchChange, dotFindSpace, dotFindSwap];
