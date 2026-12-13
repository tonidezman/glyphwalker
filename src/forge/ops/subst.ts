/**
 * Act III, the Glyph Shifter: :s with patterns. Rename a name across the file (\< \> keep it out of longer
 * words), swap two fields back with groups (\( \) and \2 \1), rewrite a format with back-references, wrap the
 * first word of each line again with & (the whole match), and repeat one :s on chosen lines with :&&.
 */
import { below, choose, type Rand } from '../rand';
import { nth, typed } from '../text';
import { editRows, exRange, planned, runs, Span, span, windows, wholeWords } from './bulk';
import type { FaultOp } from './types';

/** Words a rename leaves alone: the languages' own keywords, and plain English in comments and strings. */
const KEEP = new Set(
  (
    'and as break by case char class const def do echo elif else end enum export false fn for from func function if import in int ' +
    'let local map max min len new nil not null of or package print pub range return self set string then this true var while ' +
    'none select where insert into values order desc u8 the a an to is it at on with every when what one all are be was we us ' +
    'can each off our out up go so no yes'
  ).split(' '),
);

/** New names for a rename. */
const NAMES = [
  'count', 'total', 'index', 'step', 'amount', 'level', 'width', 'depth', 'slot', 'mark', 'glyph', 'tally', 'limit', 'span', 'tick',
  'node', 'entry', 'rune', 'cargo', 'spark', 'quill', 'charm', 'stack', 'pace', 'reach', 'scale', 'trail', 'vault', 'wick', 'ember',
];

/** `name` in the style of `like`: CAPS, Capitalised or lower. */
function styled(name: string, like: string): string {
  if (like.length > 1 && like === like.toUpperCase() && /[A-Z]/.test(like)) return name.toUpperCase();
  return /^[A-Z]/.test(like) ? name[0].toUpperCase() + name.slice(1) : name;
}

/** Every whole-word `w` in `line` replaced by `nu`. */
function replaceWhole(line: string, w: string, nu: string): string {
  let out = '';
  let last = 0;
  for (const i of wholeWords(line, w)) {
    out += line.slice(last, i) + nu;
    last = i + w.length;
  }
  return out + line.slice(last);
}

export const subRename: FaultOp = {
  id: 'sub-rename',
  level: 13,
  family: 'substitution',
  source: 'sheets',
  skills: [':%s'],
  apply(lines, r, from) {
    // Names live in code and config; a table's values are sub-again's business.
    if (!from || !['code', 'config', 'sql', 'markup'].includes(from.kind)) return null;
    const lead = from.lead;
    const code = (l: string) => !lead || !l.trimStart().startsWith(lead);
    const words = lines.map((l) => [...l.matchAll(/\w+/g)].map((m) => ({ col: m.index ?? 0, w: m[0] })));
    const all = words.flat().map((x) => x.w);
    const pool = [...new Set(all)].flatMap((w) => {
      if (!/^[A-Za-z]/.test(w) || KEEP.has(w.toLowerCase())) return [];
      const rows = words.flatMap((ws, row) => (code(lines[row]) && ws.some((x) => x.w === w) ? [row] : []));
      if (rows.length < 2 || all.filter((x) => x === w).length < 2) return [];
      return [{ w, inside: all.filter((x) => x !== w && x.includes(w)) }];
    });
    if (!pool.length) return null;
    // Names that also hide inside longer words teach \< \>: they come first when there are some.
    const hiding = pool.filter((p) => p.inside.length);
    const { w, inside } = hiding.length && r() < 0.6 ? choose(r, hiding) : choose(r, pool);
    const text = lines.join('\n').toLowerCase();
    const fresh = NAMES.filter((x) => !text.includes(x));
    if (!fresh.length) return null;
    const nu = styled(choose(r, fresh), w);
    const g = lines.some((l) => wholeWords(l, w).length > 1) ? 'g' : '';
    const spots = words.flatMap((ws, row) => ws.filter((x) => x.w === w).map((x) => ({ row, col: x.col })));
    const cursor = r() < 0.4 ? choose(r, spots) : { row: 0, col: 0 };
    const onName = spots.some((p) => p.row === cursor.row && p.col === cursor.col);
    const word = inside.length > 0;
    const prompt = word
      ? `Rename "${w}" to "${nu}" everywhere with one :%s, whole words only: \\< and \\> keep "${inside[0]}" safe.`
      : `Rename "${w}" to "${nu}" everywhere with one :%s.`;
    return planned(lines, lines.map((l) => replaceWhole(l, w, nu)), prompt, {
      cursor,
      keys: `:%s/${word ? `\\<${w}\\>` : w}/${nu}/${g}<CR>`,
      skills: [':%s', ...(word ? ['se.regex-word'] : [])],
      alts: [
        ...(word ? [`:%s/\\<${w}/${nu}/${g}<CR>`, `:%s/${w}\\>/${nu}/${g}<CR>`] : []),
        ...(onName ? [`*:%s//${nu}/${g}<CR>`, `:%s/<C-r><C-w>/${nu}/${g}<CR>`] : []),
      ],
    });
  },
};

interface Swap {
  re: RegExp;
  swap(x: string, y: string): string;
  /** The Vim pattern and replacement that swap the two fields, and the same pattern in very magic \v. */
  pat: string;
  rep: string;
  vpat: string;
  what: string;
}

/** Two fields that trade places; swapping twice puts them back, so the repair is the same :s. */
const SWAPS: readonly Swap[] = [
  { re: /^([^,\s]+),([^,\s]+)(?=,|$)/, swap: (x, y) => `${y},${x}`, pat: '^\\([^,]*\\),\\([^,]*\\)', rep: '\\2,\\1', vpat: '\\v^([^,]*),([^,]*)', what: 'first two columns' },
  { re: /\(([^,()\s]+), ([^,()\s]+)\)/, swap: (x, y) => `(${y}, ${x})`, pat: '(\\([^,]*\\), \\([^)]*\\))', rep: '(\\2, \\1)', vpat: '\\v\\(([^,]*), ([^)]*)\\)', what: 'two arguments' },
  { re: /(\w+) -> (\w+)/, swap: (x, y) => `${y} -> ${x}`, pat: '\\(\\w\\+\\) -> \\(\\w\\+\\)', rep: '\\2 -> \\1', vpat: '\\v(\\w+) -\\> (\\w+)', what: 'two ends of each route' },
];

export const subSwap: FaultOp = {
  id: 'sub-swap',
  level: 13,
  family: 'substitution',
  source: 'sheets',
  skills: [':s', 'se.regex-group'],
  apply(lines, r) {
    const fits = (t: Swap) => (l: string) => {
      const m = l.match(t.re);
      return !!m && m[1] !== m[2];
    };
    const pool = SWAPS.flatMap((t) => windows(runs(lines, fits(t), 2), 2, 6).map((rows) => ({ t, rows })));
    if (!pool.length) return null;
    const { t, rows } = choose(r, pool);
    const [a, b] = [rows[0], rows[rows.length - 1]];
    const shown = editRows(lines, rows, (l) => l.replace(t.re, (_, x: string, y: string) => t.swap(x, y)));
    const range = exRange(a, b, lines.length);
    return planned(shown, lines, `On ${span(a, b)} the ${t.what} got swapped. Swap them back with one :s: \\( \\) captures each, and \\2 \\1 puts them back.`, {
      cursor: r() < 0.5 ? { row: 0, col: 0 } : { row: a, col: 0 },
      keys: `:${range}s/${t.pat}/${t.rep}/<CR>`,
      skills: [':s', 'se.regex-group', 'ex.sub-special'],
      alts: [`:${range}s/${t.vpat}/${t.rep}/<CR>`],
    });
  },
};

interface Reformat {
  /** The sheet as a whole suits the template (no stray quotes or underscores the pattern could catch). */
  fits(lines: readonly string[]): boolean;
  /** A row the template rewrites. */
  row(line: string): boolean;
  /** That row in the old format. */
  spoil(line: string): string;
  /** Matches in one spoiled row (two or more need the g flag). */
  count(line: string): number;
  pat: string;
  rep: string;
  vpat?: string;
  say(a: number, b: number): string;
}

const NAME = /^([A-Z][a-z]+) ([A-Z][a-z]+)$/;
const ISO = /\b(\d{4})-(\d\d)-(\d\d)\b/g;
const CALL = /^(\s*)(\w+)\.(\w+)\(\);$/;
/** A camelCase name: lower first, then humps of one capital each. */
const CAMEL = /\b[a-z][a-z0-9]*(?:[A-Z][a-z0-9]+)+\b/g;
const tally = (re: RegExp) => (l: string) => (l.match(re) ?? []).length;

const REFORMATS: readonly Reformat[] = [
  {
    fits: () => true,
    row: (l) => NAME.test(l),
    spoil: (l) => l.replace(NAME, '$2, $1'),
    count: () => 1,
    pat: '\\(\\w\\+\\), \\(\\w\\+\\)',
    rep: '\\2 \\1',
    vpat: '\\v(\\w+), (\\w+)',
    say: (a, b) => `The names on ${span(a, b)} were written "Last, First". Turn them around with one :s, two groups and \\2 \\1.`,
  },
  {
    fits: () => true,
    row: (l) => tally(ISO)(l) > 0,
    spoil: (l) => l.replace(ISO, '$3.$2.$1'),
    count: tally(/\d\d\.\d\d\.\d{4}/g),
    pat: '\\(\\d\\d\\)\\.\\(\\d\\d\\)\\.\\(\\d\\{4}\\)',
    rep: '\\3-\\2-\\1',
    vpat: '\\v(\\d\\d)\\.(\\d\\d)\\.(\\d{4})',
    say: (a, b) => `The dates on ${span(a, b)} were written day first (31.12.2026). Turn them back into 2026-12-31 with one :s and three groups.`,
  },
  {
    fits: (lines) => !lines.some((l) => l.includes("'")),
    row: (l) => /"[^"]*"/.test(l),
    spoil: (l) => l.replace(/"([^"]*)"/g, "'$1'"),
    count: tally(/'[^']*'/g),
    pat: "'\\([^']*\\)'",
    rep: '"\\1"',
    say: (a, b) => `The strings on ${span(a, b)} lost their double quotes for single ones. Put the double quotes back with one :s, keeping what is inside with a group.`,
  },
  {
    fits: (lines) => !lines.some((l) => l.includes('"')),
    row: (l) => /'[^']*'/.test(l),
    spoil: (l) => l.replace(/'([^']*)'/g, '"$1"'),
    count: tally(/"[^"]*"/g),
    pat: '"\\([^"]*\\)"',
    rep: "'\\1'",
    say: (a, b) => `SQL wants single quotes, but the strings on ${span(a, b)} got double ones. Swap them back with one :s, keeping what is inside with a group.`,
  },
  {
    fits: () => true,
    row: (l) => CALL.test(l),
    spoil: (l) => l.replace(CALL, '$1$3($2);'),
    count: () => 1,
    pat: '\\(\\w\\+\\)(\\(\\w\\+\\))',
    rep: '\\2.\\1()',
    vpat: '\\v(\\w+)\\((\\w+)\\)',
    say: (a, b) => `The calls on ${span(a, b)} were turned inside out: open(door) should read door.open(). Rewrite them with one :s, two groups and \\2.\\1().`,
  },
  {
    fits: (lines) => !lines.some((l) => /_[a-z]/.test(l)),
    row: (l) => tally(CAMEL)(l) > 0,
    spoil: (l) => l.replace(CAMEL, (w) => w.replace(/([a-z0-9])([A-Z])/g, (_, x: string, y: string) => `${x}_${y.toLowerCase()}`)),
    count: tally(/_[a-z]/g),
    pat: '_\\(\\l\\)',
    rep: '\\u\\1',
    vpat: '\\v_(\\l)',
    say: (a, b) => `snake_case crept into ${span(a, b)}. Make it camelCase again with one :s: capture the letter after each _ and \\u turns it into a capital.`,
  },
];

export const subReformat: FaultOp = {
  id: 'sub-reformat',
  level: 13,
  family: 'substitution',
  source: 'sheets',
  skills: [':s', 'se.regex-group'],
  apply(lines, r) {
    const pool = REFORMATS.filter((t) => t.fits(lines)).flatMap((t) => windows(runs(lines, t.row, 2), 2, 6).map((rows) => ({ t, rows })));
    if (!pool.length) return null;
    const { t, rows } = choose(r, pool);
    const [a, b] = [rows[0], rows[rows.length - 1]];
    const shown = editRows(lines, rows, t.spoil);
    const g = rows.some((row) => t.count(shown[row]) > 1) ? 'g' : '';
    const range = exRange(a, b, lines.length);
    return planned(shown, lines, t.say(a, b), {
      cursor: r() < 0.5 ? { row: 0, col: 0 } : { row: a, col: 0 },
      keys: `:${range}s/${typed(t.pat)}/${typed(t.rep)}/${g}<CR>`,
      skills: [':s', 'se.regex-group', 'ex.sub-special'],
      alts: t.vpat ? [`:${range}s/${typed(t.vpat)}/${typed(t.rep)}/${g}<CR>`] : [],
    });
  },
};

/** Wrappers a first word can lose: [left, right, name]. */
const WRAPS: readonly (readonly [string, string, string])[] = [
  ['"', '"', 'double quotes'],
  ["'", "'", 'single quotes'],
  ['`', '`', 'backticks'],
];

/** Which wrapper hugs the line's first word (-1 for none). */
function wrapOf(line: string): number {
  const m = /\w+/.exec(line);
  if (!m) return -1;
  const [i, j] = [m.index, m.index + m[0].length];
  return WRAPS.findIndex(([left, right]) => line[i - 1] === left && line[j] === right);
}

export const subWrap: FaultOp = {
  id: 'sub-wrap',
  level: 13,
  family: 'substitution',
  source: 'sheets',
  skills: [':s', 'ex.sub-special'],
  apply(lines, r) {
    const pool = windows(runs(lines, (l) => wrapOf(l) >= 0, 3, (l) => String(wrapOf(l))), 3, 6);
    if (!pool.length) return null;
    const rows = choose(r, pool);
    const [a, b] = [rows[0], rows[rows.length - 1]];
    const [left, right, name] = WRAPS[wrapOf(lines[a])];
    const shown = editRows(lines, rows, (l) => {
      const m = /\w+/.exec(l)!;
      return l.slice(0, m.index - 1) + m[0] + l.slice(m.index + m[0].length + 1);
    });
    const range = exRange(a, b, lines.length);
    return planned(shown, lines, `${Span(a, b)} lost the ${name} around their first word. Put them back with one :s: in the replacement, & stands for the whole match.`, {
      cursor: r() < 0.5 ? { row: 0, col: 0 } : { row: a, col: 0 },
      keys: `:${range}s/\\w\\+/${left}&${right}/<CR>`,
      skills: [':s', 'ex.sub-special'],
      alts: [],
    });
  },
};

/** "lines 3 and 7" or "lines 3, 7 and 11". */
const listed = (rows: readonly number[]): string =>
  `lines ${rows.slice(0, -1).map(nth).join(', ')} and ${nth(rows[rows.length - 1])}`;

/** A word's shape (letters, capitals, digits), so a value only turns into another of its kind. */
const shape = (w: string): string => w.replace(/[a-z]+/g, 'a').replace(/[A-Z]+/g, 'A').replace(/\d+/g, '9');

/** Up to n rows, none next to another, in order. */
function apart(r: Rand, rows: readonly number[], n: number): number[] {
  const left = [...rows];
  const out: number[] = [];
  while (out.length < n && left.length) {
    const row = left.splice(below(r, left.length), 1)[0];
    if (out.every((x) => Math.abs(x - row) >= 2)) out.push(row);
  }
  return out.sort((x, y) => x - y);
}

export const subAgain: FaultOp = {
  id: 'sub-again',
  level: 13,
  family: 'substitution',
  source: 'sheets',
  skills: [':s', ':&&'],
  apply(lines, r, from) {
    // Values that trade places live in the columns of tables and logs.
    if (!from || (from.kind !== 'data' && from.kind !== 'log')) return null;
    const tokens = lines.map((l) => l.match(/\w+/g) ?? []);
    const words = [...new Set(tokens.flat())].filter((w) => w.length >= 2 && /[A-Za-z]/.test(w));
    const rowsOf = (keep: (l: string, w: string) => boolean) => new Map(words.map((w) => [w, lines.flatMap((l, row) => (keep(l, w) ? [row] : []))]));
    const once = rowsOf((l, w) => wholeWords(l, w).length === 1);
    const whole = rowsOf((l, w) => wholeWords(l, w).length > 0);
    const inside = new Map([...rowsOf((l, w) => l.includes(w))].map(([w, rows]) => [w, new Set(rows)]));
    // Where a word sits: its place among a row's words, and how many words the row has. Two values of one column
    // (a shelf, a state, a weekday) share a slot somewhere.
    const slots = new Map(words.map((w) => [w, new Set(tokens.flatMap((ts) => ts.flatMap((t, i) => (t === w ? [`${ts.length}:${i}`] : []))))]));
    const sameColumn = (x: string, y: string) => [...slots.get(x)!].some((s) => slots.get(y)!.has(s));
    const pairs: { good: string; bad: string; rows: number[]; keep: number[] }[] = [];
    for (const good of words) {
      if (once.get(good)!.length < 3) continue;
      for (const bad of words) {
        if (good === bad || shape(good) !== shape(bad) || !sameColumn(good, bad)) continue;
        // Rows that hold the good word once and the bad one not at all; the bad word is right somewhere else.
        const rows = once.get(good)!.filter((row) => !inside.get(bad)!.has(row));
        const keep = whole.get(bad)!;
        if (rows.length >= 3 && keep.length) pairs.push({ good, bad, rows, keep });
      }
    }
    if (!pairs.length) return null;
    const { good, bad, rows, keep } = choose(r, pairs);
    const hit = apart(r, rows, 2 + below(r, 2));
    if (hit.length < 2) return null;
    const shown = editRows(lines, hit, (l) => replaceWhole(l, good, bad));
    const [first, ...rest] = hit;
    return planned(
      shown,
      lines,
      `"${good}" turned into "${bad}" on ${listed(hit)}, but the "${bad}" on line ${nth(keep[0])} is right. Fix line ${nth(first)} with :s, then repeat it on the other${rest.length > 1 ? 's' : ''} with :&& after a line number.`,
      {
        cursor: { row: first, col: 0 },
        keys: `:s/${bad}/${good}/<CR>${rest.map((row) => `:${nth(row)}&&<CR>`).join('')}`,
        skills: [':s', ':&&'],
        alts: [`:s/${bad}/${good}/<CR>${rest.map((row) => `${nth(row)}G&`).join('')}`],
      },
    );
  },
};

export const SUBST_OPS: readonly FaultOp[] = [subRename, subSwap, subReformat, subWrap, subAgain];
