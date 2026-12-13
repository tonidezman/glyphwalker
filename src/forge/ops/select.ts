/**
 * Act III, the Lattice Spider: selections. A column or a run of lines that one Visual selection fixes at once:
 * a Ctrl-V block that inserts, appends, deletes, replaces or changes the same thing on every row of it, and V
 * selections that flip the case or shift the indent of whole lines.
 */
import { JUNK_PREFIXES } from '../corpus';
import { below, choose, type Rand } from '../rand';
import { indentOf, typed } from '../text';
import { down, editRows, exRange, lit, litRep, planned, runs, Span, span, swapCase, times, windows } from './bulk';
import type { FaultOp } from './types';

const alike = (l: string) => l.trim() !== '';
const sameIndent = (l: string) => String(indentOf(l));

/** The start the rows share after their indent, cut back to a space ("- [x] ", "export "), or ''. */
function sharedLead(rows: readonly string[]): string {
  const xs = rows.map((l) => l.trimStart());
  let n = 0;
  while (xs.every((x) => n < x.length && x[n] === xs[0][n])) n++;
  return xs[0].slice(0, xs[0].slice(0, n).lastIndexOf(' ') + 1);
}

export const blockInsert: FaultOp = {
  id: 'block-insert',
  level: 11,
  family: 'selection',
  source: 'sheets',
  skills: ['<C-v>', 'I'],
  apply(lines, r, from) {
    const aligned = windows(runs(lines, alike, 3, sameIndent), 3, 8);
    // Lost: rows that shared a prefix lost it. Commented out: the sheet's comment leader goes in front.
    const lost = aligned.flatMap((rows) => {
      const p = sharedLead(rows.map((row) => lines[row]));
      const fits = p.trim() !== '' && p.length <= 10 && rows.every((row) => /^\S/.test(lines[row].trimStart().slice(p.length)));
      return fits ? [{ rows, p, restore: true }] : [];
    });
    const lead = from?.lead;
    const off = lead
      ? aligned.filter((rows) => rows.length <= 6 && rows.every((row) => !lines[row].trimStart().startsWith(lead))).map((rows) => ({ rows, p: `${lead} `, restore: false }))
      : [];
    const pool = lost.length && (!off.length || r() < 0.6) ? lost : off;
    if (!pool.length) return null;
    const { rows, p, restore } = choose(r, pool);
    const [a, b, k] = [rows[0], rows[rows.length - 1], rows.length];
    const c = indentOf(lines[a]);
    const shown = restore ? editRows(lines, rows, (l) => l.slice(0, c) + l.slice(c + p.length)) : lines;
    const target = restore ? lines : editRows(lines, rows, (l) => l.slice(0, c) + p + l.slice(c));
    const prompt = restore
      ? `${Span(a, b)} lost the "${p.trim()}" in front. Put it back on every row at once: Ctrl-V down the column, then I.`
      : `Comment out ${span(a, b)}: select the column with Ctrl-V, then I types "${p}" on every row.`;
    const range = exRange(a, b, lines.length);
    return planned(shown, target, prompt, {
      cursor: { row: a, col: c },
      keys: `<C-v>${down(k - 1)}I${typed(p)}<Esc>`,
      skills: ['<C-v>', 'I'],
      alts: [`:${range}norm I${typed(p)}<CR>`, `I${typed(p)}<Esc>${'j.'.repeat(k - 1)}`, ...(c === 0 ? [`:${range}s/^/${typed(litRep(p))}/<CR>`] : [])],
    });
  },
};

export const blockDelete: FaultOp = {
  id: 'block-delete',
  level: 11,
  family: 'selection',
  source: 'sheets',
  skills: ['<C-v>', 'd'],
  apply(lines, r, from) {
    const lead = from?.lead;
    // Uncomment: rows that start with the leader and a space. Junk: a prefix got stuck in front of plain rows.
    const commented = lead
      ? windows(runs(lines, (l) => l.trimStart().startsWith(`${lead} `) && /^\S/.test(l.trimStart().slice(lead.length + 1)), 3, sameIndent), 3, 6)
      : [];
    const plain = windows(runs(lines, alike, 3, sameIndent), 3, 6).filter((rows) =>
      rows.every((row) => !JUNK_PREFIXES.some((j) => lines[row].trimStart().startsWith(j.trim()))),
    );
    const uncomment = lead !== undefined && commented.length > 0 && (!plain.length || r() < 0.4);
    const pool = uncomment ? commented : plain;
    if (!pool.length) return null;
    const rows = choose(r, pool);
    const [a, b, k] = [rows[0], rows[rows.length - 1], rows.length];
    const c = indentOf(lines[a]);
    const junk = uncomment ? `${lead} ` : choose(r, JUNK_PREFIXES);
    const w = junk.length;
    const shown = uncomment ? lines : editRows(lines, rows, (l) => l.slice(0, c) + junk + l.slice(c));
    const target = uncomment ? editRows(lines, rows, (l) => l.slice(0, c) + l.slice(c + w)) : lines;
    const prompt = uncomment
      ? `Uncomment ${span(a, b)}: select the "${junk}" column with Ctrl-V and delete it with d.`
      : lead && junk.trim() === lead
        ? `${Span(a, b)} were commented out by mistake. Select the "${junk}" column with Ctrl-V and delete it with d.`
        : `"${junk.trim()}" got stuck in front of ${span(a, b)}. Select that column with Ctrl-V and delete it with d.`;
    const range = exRange(a, b, lines.length);
    return planned(shown, target, prompt, {
      cursor: { row: a, col: c },
      keys: `<C-v>${down(k - 1)}${w > 1 ? `${times(w - 1)}l` : ''}d`,
      skills: ['<C-v>', 'd'],
      alts: [`${w}x${'j.'.repeat(k - 1)}`, `dw${'j.'.repeat(k - 1)}`, `:${range}norm ${c ? '^' : ''}${w}x<CR>`],
    });
  },
};

/** Line endings a run of rows may share, and lose. */
const SUFFIXES = [' \\', ';', ',', '.', ':'];

export const blockAppend: FaultOp = {
  id: 'block-append',
  level: 11,
  family: 'selection',
  source: 'sheets',
  skills: ['<C-v>', '$', 'A'],
  apply(lines, r) {
    const ends = (s: string) => (l: string) => {
      const rest = l.slice(0, -s.length);
      return l.endsWith(s) && rest.trim() !== '' && !rest.endsWith(' ') && !rest.endsWith(s.trim());
    };
    const pool = SUFFIXES.flatMap((s) => windows(runs(lines, ends(s), 3), 3, 8).map((rows) => ({ rows, s })));
    if (!pool.length) return null;
    const { rows, s } = choose(r, pool);
    const [a, b, k] = [rows[0], rows[rows.length - 1], rows.length];
    const shown = editRows(lines, rows, (l) => l.slice(0, -s.length));
    const range = exRange(a, b, lines.length);
    return planned(shown, lines, `${Span(a, b)} each lost their final "${s.trim()}". Select them with Ctrl-V, stretch the block to every line end with $, and add it with A.`, {
      cursor: { row: a, col: indentOf(shown[a]) },
      keys: `<C-v>${down(k - 1)}$A${typed(s)}<Esc>`,
      skills: ['<C-v>', '$', 'A'],
      alts: [`:${range}norm A${typed(s)}<CR>`, `A${typed(s)}<Esc>${'j.'.repeat(k - 1)}`, `:${range}s/$/${typed(litRep(s))}/<CR>`],
    });
  },
};

/** Characters that line up in columns, and what a spoiled one turns into (an x in a [x] box: a blank). */
const SPOIL: Readonly<Record<string, string>> = { '|': '!', '=': ':', ':': ';', ',': '.', ';': ',', '+': '#', '-': '*', '*': '-', '#': '+', x: ' ' };

export const blockReplace: FaultOp = {
  id: 'block-replace',
  level: 11,
  family: 'selection',
  source: 'sheets',
  skills: ['<C-v>', 'r'],
  apply(lines, r) {
    const width = Math.max(...lines.map((l) => l.length));
    const pool: { rows: number[]; c: number }[] = [];
    for (let c = 0; c < width; c++) {
      const ok = (l: string) => l.length > c && l[c] in SPOIL && (l[c] !== 'x' || (l[c - 1] === '[' && l[c + 1] === ']'));
      for (const rows of windows(runs(lines, ok, 3, (l) => l[c]), 3, 8)) pool.push({ rows, c });
    }
    if (!pool.length) return null;
    const { rows, c } = choose(r, pool);
    const [a, b, k] = [rows[0], rows[rows.length - 1], rows.length];
    const ch = lines[a][c];
    const bad = SPOIL[ch];
    const shown = editRows(lines, rows, (l) => l.slice(0, c) + bad + l.slice(c + 1));
    const prompt =
      ch === 'x'
        ? `The ticks on ${span(a, b)} were rubbed out. Put them all back with one block: Ctrl-V down the column, then rx.`
        : `The "${ch}" column on ${span(a, b)} turned into "${bad}". Fix the whole column at once: Ctrl-V down it, then r${ch}.`;
    return planned(shown, lines, prompt, {
      cursor: { row: a, col: c },
      keys: `<C-v>${down(k - 1)}r${ch}`,
      skills: ['<C-v>', 'r'],
      alts: [`r${ch}${'j.'.repeat(k - 1)}`, `:${exRange(a, b, lines.length)}s/${lit(bad)}/${litRep(ch)}/<CR>`],
    });
  },
};

/** Junk that scribbles over a cell: one character repeated, so e still finds the cell's end. */
const SCRIBBLE = ['?', '#', '%', '~'];

export const blockChange: FaultOp = {
  id: 'block-change',
  level: 11,
  family: 'selection',
  source: 'sheets',
  skills: ['<C-v>', 'c'],
  apply(lines, r) {
    // Whole cells (runs of non-blanks between spaces) by starting column, row by row.
    const cells = lines.map((l) => new Map([...l.matchAll(/\S+/g)].map((m) => [m.index ?? 0, m[0]] as const)));
    const width = Math.max(...lines.map((l) => l.length));
    const pool: { rows: number[]; c: number; v: string }[] = [];
    for (let c = 0; c < width; c++) {
      const at = (row: number) => cells[row].get(c);
      const ok = (_: string, row: number) => {
        const v = at(row);
        return v !== undefined && v.length >= 2 && /\w/.test(v) && !/[[\](){}]/.test(v);
      };
      for (const rows of windows(runs(lines, ok, 3, (_, row) => at(row) ?? ''), 3, 6)) pool.push({ rows, c, v: at(rows[0])! });
    }
    // A value in every row is part of the layout, not a column worth changing.
    const fits = pool.filter(({ c, v }) => !lines.every((_, row) => cells[row].get(c) === v));
    if (!fits.length) return null;
    const { rows, c, v } = choose(r, fits);
    const [a, b, k] = [rows[0], rows[rows.length - 1], rows.length];
    const junk = choose(r, SCRIBBLE).repeat(v.length);
    const shown = editRows(lines, rows, (l) => l.slice(0, c) + junk + l.slice(c + v.length));
    const eol = rows.every((row) => lines[row].length === c + v.length);
    const stretch = eol ? '$' : 'e';
    return planned(shown, lines, `The "${v}" cells on ${span(a, b)} were scribbled over. Select the column as a block (Ctrl-V, then ${stretch}) and change it back with c.`, {
      cursor: { row: a, col: c },
      keys: `<C-v>${down(k - 1)}${stretch}c${typed(v)}<Esc>`,
      skills: ['<C-v>', 'c'],
      alts: [`:${exRange(a, b, lines.length)}s/${lit(junk)}/${typed(litRep(v))}/<CR>`],
    });
  },
};

interface CaseMode {
  key: '~' | 'U' | 'u';
  ok(line: string): boolean;
  spoil(line: string): string;
  say(a: number, b: number): string;
}

const them = (a: number, b: number) => (a === b ? 'it' : 'them');
const CASES: readonly CaseMode[] = [
  {
    key: '~',
    ok: (l) => (l.match(/[A-Za-z]/g) ?? []).length >= 3,
    spoil: swapCase,
    say: (a, b) => `Caps Lock was stuck on ${span(a, b)}. Select ${them(a, b)} with V and flip the case with ~.`,
  },
  {
    key: 'U',
    ok: (l) => /[A-Z].*[A-Z]/.test(l) && !/[a-z]/.test(l),
    spoil: (l) => l.toLowerCase(),
    say: (a, b) => `${Span(a, b)} should be in capitals. Select ${them(a, b)} with V and press U.`,
  },
  {
    key: 'u',
    ok: (l) => /[a-z].*[a-z]/.test(l) && !/[A-Z]/.test(l),
    spoil: (l) => l.toUpperCase(),
    say: (a, b) => `${Span(a, b)} should be lowercase. Select ${them(a, b)} with V and press u.`,
  },
];

/** Caps Lock came on in the middle of a line: from a word start to the end. */
function halfway(lines: readonly string[], r: Rand) {
  const starts = lines.flatMap((l, row) =>
    [...l.matchAll(/\b[A-Za-z]/g)].flatMap((m) => {
      const col = m.index ?? 0;
      return col > indentOf(l) && (l.slice(col).match(/[A-Za-z]/g) ?? []).length >= 4 ? [{ row, col }] : [];
    }),
  );
  if (!starts.length) return null;
  const { row, col } = choose(r, starts);
  const shown = editRows(lines, [row], (l) => l.slice(0, col) + swapCase(l.slice(col)));
  return planned(shown, lines, `Caps Lock came on halfway through ${span(row, row)}. Select from the cursor to the end with v$ and flip the case with ~.`, {
    cursor: { row, col },
    keys: 'v$~',
    skills: ['v', 'vis.ops'],
    alts: ['g~$'],
  });
}

export const visualCase: FaultOp = {
  id: 'visual-case',
  level: 11,
  family: 'selection',
  source: 'sheets',
  // (u and U mean undo in Normal mode: the taxonomy's vis.ops names them as selection edits)
  skills: ['V', 'vis.ops'],
  apply(lines, r) {
    if (r() < 0.2) return halfway(lines, r);
    const options = CASES.map((m) => ({ m, all: windows(runs(lines, m.ok, 1), 1, 4) })).filter((o) => o.all.length);
    if (!options.length) return null;
    // U and u fit fewer lines than ~, so they come first when they fit.
    const rare = options.filter((o) => o.m.key !== '~');
    const { m, all } = rare.length && r() < 0.6 ? choose(r, rare) : choose(r, options);
    // Two to four lines most of the time; a single line now and then.
    const k = Math.min(Math.max(...all.map((w) => w.length)), r() < 0.15 ? 1 : 2 + below(r, 3));
    const rows = choose(r, all.filter((w) => w.length === k));
    const [a, b] = [rows[0], rows[rows.length - 1]];
    const shown = editRows(lines, rows, m.spoil);
    return planned(shown, lines, m.say(a, b), {
      cursor: { row: a, col: indentOf(shown[a]) },
      keys: `V${down(k - 1)}${m.key}`,
      skills: ['V', 'vis.ops'],
      alts: [k > 1 ? `g${m.key}${down(k - 1)}` : `g${m.key}${m.key}`],
    });
  },
};

export const visualIndent: FaultOp = {
  id: 'visual-indent',
  level: 11,
  family: 'selection',
  source: 'sheets',
  skills: ['V', '>', '<'],
  apply(lines, r) {
    const two = r() < 0.35;
    const amt = two ? 4 : 2;
    // Lost indent (shift right to fix) needs rows indented by at least that much; drifted rows only need room.
    const lost = windows(runs(lines, (l) => alike(l) && indentOf(l) >= amt, 2), 2, 8);
    const drift = windows(runs(lines, (l) => alike(l) && l.length + amt <= 40, 2), 2, 8);
    const right = lost.length > 0 && (r() < 0.6 || !drift.length);
    const pool = right ? lost : drift;
    if (!pool.length) return null;
    const rows = choose(r, pool);
    const [a, b, k] = [rows[0], rows[rows.length - 1], rows.length];
    const op = right ? '>' : '<';
    const shown = editRows(lines, rows, (l) => (right ? l.slice(amt) : ' '.repeat(amt) + l));
    const levels = two ? 'two levels' : 'a level';
    const again = two ? `; gv selects them again for the second ${op}` : '';
    const prompt = right
      ? `${Span(a, b)} lost ${levels} of indent. Select them with V and shift them right with >${again}.`
      : `${Span(a, b)} drifted ${levels} too far right. Select them with V and shift them back with <${again}.`;
    const range = exRange(a, b, lines.length);
    return planned(shown, lines, prompt, {
      cursor: { row: a, col: indentOf(shown[a]) },
      keys: `V${down(k - 1)}${op}${two ? `gv${op}` : ''}`,
      skills: ['V', op, ...(two ? ['vis.reselect'] : [])],
      alts: [
        `${k}${op}${op}${two ? '.' : ''}`,
        `${op}${down(k - 1)}${two ? '.' : ''}`,
        ...(two ? [`V${down(k - 1)}2${op}`, `V${down(k - 1)}${op}.`] : []),
        `:${range}${op}${two ? op : ''}<CR>`,
      ],
    });
  },
};

export const SELECT_OPS: readonly FaultOp[] = [blockInsert, blockDelete, blockAppend, blockReplace, blockChange, visualCase, visualIndent];
