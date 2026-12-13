/**
 * Act II, the Loop Wasp: 6-12 similar lines that each need the same multi-step edit, so recording it once
 * (qa ... j q) and replaying it with a count (7@a) beats fixing every line by hand. Each template knows how its
 * clean lines lose their decoration (the fault) and the keys that put it back (the macro body).
 */
import { below, choose, type Rand } from '../rand';
import { indentOf, nth, typed } from '../text';
import type { Fault, FaultOp } from './types';

export interface MacroTemplate {
  id: string;
  /** A clean line of the block. */
  shape: RegExp;
  /** Lines of one block agree on this (indent, keyword, function name). */
  key(m: RegExpMatchArray): string;
  strip(m: RegExpMatchArray): string;
  /** Keys (Vim notation; the typed text never reads as a key name) that restore one stripped line, from anywhere on it. */
  body(m: RegExpMatchArray): string;
  skills: readonly string[];
  /** What the lines lost, for the prompt. */
  lost(m: RegExpMatchArray): string;
  /** Text that `I` and `A` add, when the template is just that (a Visual block can do it too). */
  wrap?(m: RegExpMatchArray): [string, string];
  /** :s commands that fix rows a..b (1-based) in one go. */
  subs(a: number, b: number, m: RegExpMatchArray): string[];
}

/** One shape of line per template; Act III's :norm @a faults replay the same bodies over a range. */
export const TEMPLATES: readonly MacroTemplate[] = [
  {
    id: 'quote',
    shape: /^(\s*)(["'])([^"'\s][^"']*)\2,$/,
    key: (m) => m[1] + m[2],
    strip: (m) => m[1] + m[3],
    body: (m) => `I${m[2]}<Esc>A${m[2]},<Esc>`,
    skills: ['I', 'A'],
    lost: () => 'their quotes and commas',
    wrap: (m) => [m[2], `${m[2]},`],
    subs: (a, b, m) => [`:${a},${b}s/\\S.*/${m[2]}&${m[2]},/<CR>`],
  },
  {
    id: 'decl',
    shape: /^(\s*)(let|const|var) (\w+ = .+);$/,
    key: (m) => m[1] + m[2],
    strip: (m) => m[1] + m[3],
    body: (m) => `I${m[2]} <Esc>A;<Esc>`,
    skills: ['I', 'A'],
    lost: (m) => `their "${m[2]}" and semicolons`,
    wrap: (m) => [`${m[2]} `, ';'],
    subs: (a, b, m) => [`:${a},${b}s/\\S.*/${m[2]} &;/<CR>`],
  },
  {
    id: 'json',
    shape: /^(\s*)"(\w+)": (.+),$/,
    key: (m) => m[1],
    strip: (m) => `${m[1]}${m[2]}: ${m[3]}`,
    body: () => 'I"<Esc>f:i"<Esc>A,<Esc>',
    skills: ['I', 'f', 'i', 'A'],
    lost: () => 'the quotes around their keys and their commas',
    subs: (a, b) => [`:${a},${b}s/\\(\\w\\+\\): \\(.*\\)/"\\1": \\2,/<CR>`],
  },
  {
    id: 'li',
    shape: /^(\s*)<li>([^<>]+)<\/li>$/,
    key: (m) => m[1],
    strip: (m) => m[1] + m[2],
    body: () => 'I<li><Esc>A</li><Esc>',
    skills: ['I', 'A'],
    lost: () => 'their <li> tags',
    wrap: () => ['<li>', '</li>'],
    subs: (a, b) => [`:${a},${b}s/\\S.*/<li>&<\\/li>/<CR>`],
  },
  {
    id: 'css',
    shape: /^(\s*)([a-z][a-z-]+): ([^;]+);$/,
    key: (m) => m[1],
    strip: (m) => `${m[1]}${m[2]} ${m[3]}`,
    body: () => '^Ea:<Esc>A;<Esc>',
    skills: ['^', 'E', 'a', 'A'],
    lost: () => 'their colons and semicolons',
    subs: (a, b) => [`:${a},${b}s/\\(\\S\\+\\) \\(.*\\)/\\1: \\2;/<CR>`],
  },
  {
    id: 'row',
    shape: /^(\s*)\('([^',\s]+)', (\d+)\),$/,
    key: (m) => m[1],
    strip: (m) => `${m[1]}${m[2]} ${m[3]}`,
    body: () => "I('<Esc>Ea',<Esc>A),<Esc>",
    skills: ['I', 'E', 'a', 'A'],
    lost: () => 'their quotes, commas and brackets',
    subs: (a, b) => [`:${a},${b}s/\\(\\S\\+\\) \\(\\d\\+\\)/('\\1', \\2),/<CR>`],
  },
  {
    id: 'call',
    shape: /^(\s*)(\w+)\(([^()]+)\);$/,
    key: (m) => m[1] + m[2],
    strip: (m) => m[1] + m[3],
    body: (m) => `I${m[2]}(<Esc>A);<Esc>`,
    skills: ['I', 'A'],
    lost: (m) => `their "${m[2]}(...)" calls`,
    wrap: (m) => [`${m[2]}(`, ');'],
    subs: (a, b, m) => [`:${a},${b}s/\\S.*/${m[2]}(&);/<CR>`],
  },
];

const MIN = 6;
const MAX = 12;

interface Block {
  t: MacroTemplate;
  rows: number[];
  m: RegExpMatchArray;
}

/** Every maximal run of MIN+ lines that one template fits with one key, followed by at least one more line. */
function blocks(lines: readonly string[]): Block[] {
  const out: Block[] = [];
  for (const t of TEMPLATES) {
    let rows: number[] = [];
    let key = '';
    const flush = () => {
      // The macro's last j needs a line to land on.
      const usable = rows.filter((row) => row + 1 < lines.length);
      if (usable.length >= MIN) out.push({ t, rows: usable, m: lines[usable[0]].match(t.shape)! });
      rows = [];
    };
    lines.forEach((l, row) => {
      const m = l.match(t.shape);
      if (m && rows.length && t.key(m) === key) rows.push(row);
      else {
        flush();
        if (m) [rows, key] = [[row], t.key(m)];
      }
    });
    flush();
  }
  return out;
}

const macro = (body: string, k: number) => `qa${body}jq${k - 1}@a`;

export const macroWrap: FaultOp = {
  id: 'macro-wrap',
  level: 9,
  family: 'macro',
  source: 'files',
  skills: ['q', '@'],
  apply(lines, r) {
    const all = blocks(lines);
    if (!all.length) return null;
    const { t, rows: run } = choose(r, all);
    const k = MIN + below(r, Math.min(MAX, run.length) - MIN + 1);
    const from = below(r, run.length - k + 1);
    const rows = run.slice(from, from + k);
    const [a, b] = [rows[0], rows[rows.length - 1]];
    const m = lines[a].match(t.shape)!;
    const bad = lines.map((l, row) => (rows.includes(row) ? t.strip(l.match(t.shape)!) : l));
    const cursor = { row: a, col: indentOf(bad[a]) };
    const wrap = t.wrap?.(m);
    const block = wrap ? [`<C-v>${k - 1}jI${typed(wrap[0])}<Esc>gv$A${typed(wrap[1])}<Esc>`] : [];
    return {
      text: bad.join('\n'),
      target: lines.join('\n'),
      prompt: `Lines ${nth(a)} to ${nth(b)} lost ${t.lost(m)}. Fix one while recording a macro, then replay it on the rest.`,
      repairs: [],
      plan: { cursor, keys: macro(t.body(m), k), skills: ['q', '@', ...t.skills], alts: [...t.subs(a + 1, b + 1, m), ...block] },
    };
  },
};

/** Lines that differ only in one number counting up by one (slots[1] = nil, slots[2] = nil, ...). */
function counted(lines: readonly string[]): number[][] {
  const parts = lines.map((l) => {
    const m = /^(\D*?)(\d+)(.*)$/.exec(l);
    return m && !m[1].endsWith('-') && (m[2] === '0' || !m[2].startsWith('0')) ? { head: m[1], n: Number(m[2]), tail: m[3] } : null;
  });
  const out: number[][] = [];
  let run: number[] = [];
  parts.forEach((p, row) => {
    const q = run.length ? parts[run[run.length - 1]] : null;
    if (p && q && p.head === q.head && p.tail === q.tail && p.n === q.n + 1) run.push(row);
    else {
      if (run.length >= MIN) out.push(run);
      run = p ? [row] : [];
    }
  });
  if (run.length >= MIN) out.push(run);
  return out;
}

export const macroCount: FaultOp = {
  id: 'macro-count',
  level: 9,
  family: 'macro',
  source: 'files',
  skills: ['q', '@'],
  apply(lines, r) {
    const runs = counted(lines);
    if (!runs.length) return null;
    const run = choose(r, runs);
    const k = MIN + below(r, Math.min(MAX, run.length) - MIN + 1);
    const from = below(r, run.length - k + 1);
    const rows = run.slice(from, from + k);
    const a = rows[0];
    const bad = lines.filter((_, row) => !rows.includes(row) || row === a);
    const cursor = { row: a, col: indentOf(lines[a]) };
    const fault: Fault = {
      text: bad.join('\n'),
      target: lines.join('\n'),
      prompt: `The ${k - 1} numbered lines after line ${nth(a)} are gone. Duplicate and count up once while recording, then replay it.`,
      repairs: [],
      plan: {
        cursor,
        keys: `qayyp<C-a>q${k - 2}@a`,
        skills: ['q', '@', 'yyp', '<C-a>'],
        alts: [`yy${k - 1}pV${k - 2}jg<C-a>`],
      },
    };
    return fault;
  },
};

export const MACRO_OPS: readonly FaultOp[] = [macroWrap, macroCount];
