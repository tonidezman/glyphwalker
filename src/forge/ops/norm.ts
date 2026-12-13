/**
 * Act III, the Norm Automaton: :normal. One edit, typed as Normal-mode keys, run on every line of a range
 * (:5,12norm dw); or made once by hand and repeated on the rest with :norm . ; or recorded as a macro on the
 * first line and run on the others with :norm @a.
 */
import { JUNK_WORDS } from '../corpus';
import { choose, type Rand } from '../rand';
import { indentOf, typed } from '../text';
import { editRows, exRange, planned, runs, Span, windows } from './bulk';
import { TEMPLATES } from './macros';
import type { FaultOp } from './types';

interface Edit {
  id: string;
  /** A row this edit can be about. */
  ok(line: string): boolean;
  /** One row: what the player sees, and what it must become. */
  pair(line: string, row: number, r: Rand): readonly [string, string];
  /** The keys :norm types on each row, from its first column. */
  keys: string;
  /** The same change typed by hand, when the dot can repeat it from a row's first column. */
  typed?: string;
  /** What happened to the rows, for the prompt. */
  say: string;
  /** An :s that does the same over a range. */
  sub?(range: string): string;
  skills: readonly string[];
}

const plain = (l: string) => /^[^\s\d]/.test(l);

/** The edits :norm fixes, some with the sheet's comment leader. */
function edits(lead?: string): Edit[] {
  const out: Edit[] = [
    {
      id: 'numbers',
      ok: plain,
      pair: (l, row) => [`${row + 1} ${l}`, l],
      keys: 'dw',
      typed: 'dw',
      say: 'were pasted with their line numbers in front',
      sub: (rg) => `:${rg}s/^\\d\\+ //<CR>`,
      skills: ['dw'],
    },
    {
      id: 'junk-words',
      ok: plain,
      pair: (l, _, r) => [`${choose(r, JUNK_WORDS)} ${choose(r, JUNK_WORDS)} ${l}`, l],
      keys: '2dw',
      typed: '2dw',
      say: 'each got two junk words stuck in front',
      sub: (rg) => `:${rg}s/^\\w\\+ \\w\\+ //<CR>`,
      skills: ['count', 'dw'],
    },
    {
      id: 'stray',
      ok: (l) => /[^\s;,.:]$/.test(l),
      pair: (l) => [`${l};`, l],
      keys: '$x',
      say: 'each got a stray ";" at the end',
      sub: (rg) => `:${rg}s/;$//<CR>`,
      skills: ['$', 'x'],
    },
    {
      id: 'capital',
      ok: (l) => /^[A-Z][a-z]/.test(l),
      pair: (l) => [l[0].toLowerCase() + l.slice(1), l],
      keys: '~',
      typed: '~',
      say: 'lost the capital letter they start with',
      sub: (rg) => `:${rg}s/^./\\u&/<CR>`,
      skills: ['~'],
    },
    {
      id: 'first-field',
      ok: (l) => /^[^,\s]+,/.test(l),
      pair: (l) => [l, l.slice(0, l.indexOf(','))],
      keys: 'f,D',
      say: 'should keep only their first column',
      sub: (rg) => `:${rg}s/,.*//<CR>`,
      skills: ['f', 'D'],
    },
  ];
  if (lead)
    out.push({
      id: 'comment',
      ok: (l) => l.trim() !== '' && !l.trimStart().startsWith(lead),
      pair: (l) => [l, `${l.slice(0, indentOf(l))}${lead} ${l.trimStart()}`],
      keys: `I${lead} `,
      typed: `I${lead} <Esc>`,
      say: 'should be commented out',
      skills: ['I'],
    });
  return out;
}

interface Job {
  e: Edit;
  rows: number[];
}

/**
 * One edit, then the rows it runs on: a window of 3-10 rows that the edit fits, or (often, when the edit fits
 * every row of the sheet) the whole sheet, which :%norm covers.
 */
function job(lines: readonly string[], r: Rand, lead: string | undefined, dot: boolean): Job | null {
  const pool = edits(lead)
    .filter((e) => !dot || e.typed)
    .flatMap((e) => {
      const ok = (l: string) => l.trim() !== '' && e.ok(l);
      const all = windows(runs(lines, ok, 3), 3, dot ? 8 : 10);
      return all.length ? [{ e, all, whole: !dot && lines.every(ok) }] : [];
    });
  if (!pool.length) return null;
  const { e, all, whole } = choose(r, pool);
  return { e, rows: whole && r() < 0.4 ? lines.map((_, row) => row) : choose(r, all) };
}

/** The job's rows as the player sees them, and as they must end. */
function play(lines: readonly string[], { e, rows }: Job, r: Rand): [string[], string[]] {
  const pairs = new Map(rows.map((row) => [row, e.pair(lines[row], row, r)] as const));
  return [editRows(lines, rows, (_, row) => pairs.get(row)![0]), editRows(lines, rows, (_, row) => pairs.get(row)![1])];
}

export const normRange: FaultOp = {
  id: 'norm-range',
  level: 15,
  family: 'normal',
  source: 'sheets',
  skills: [':norm'],
  apply(lines, r, from) {
    const got = job(lines, r, from?.lead, false);
    if (!got) return null;
    const { e, rows } = got;
    const [a, b, k] = [rows[0], rows[rows.length - 1], rows.length];
    const [shown, target] = play(lines, got, r);
    const range = exRange(a, b, lines.length);
    const atStart = r() < 0.5;
    const cursor = atStart ? { row: a, col: 0 } : { row: 0, col: 0 };
    return planned(shown, target, `${Span(a, b)} ${e.say}. Fix them all with one :norm over the range.`, {
      cursor,
      keys: `:${range}norm ${typed(e.keys)}<CR>`,
      skills: [':norm', ...e.skills],
      alts: [...(e.sub ? [e.sub(range)] : []), ...(e.typed && (atStart || a === 0) ? [`${e.typed}${'j.'.repeat(k - 1)}`] : [])],
    });
  },
};

export const normDot: FaultOp = {
  id: 'norm-dot',
  level: 15,
  family: 'normal',
  source: 'sheets',
  skills: [':norm', '.'],
  apply(lines, r, from) {
    const got = job(lines, r, from?.lead, true);
    if (!got?.e.typed) return null;
    const { e, rows } = got;
    const [a, b, k] = [rows[0], rows[rows.length - 1], rows.length];
    const [shown, target] = play(lines, got, r);
    const n = lines.length;
    return planned(shown, target, `${Span(a, b)} ${e.say}. Fix line ${a + 1} by hand, then repeat that change on the rest with :norm . over their range.`, {
      cursor: { row: a, col: 0 },
      keys: `${e.typed}:${exRange(a + 1, b, n)}norm .<CR>`,
      skills: [':norm', '.', ...e.skills],
      alts: [`:${exRange(a, b, n)}norm ${typed(e.keys)}<CR>`, `${e.typed}${'j.'.repeat(k - 1)}`, ...(e.sub ? [e.sub(exRange(a, b, n))] : [])],
    });
  },
};

export const normMacro: FaultOp = {
  id: 'norm-macro',
  level: 15,
  family: 'normal',
  source: 'sheets',
  skills: [':norm', 'q', '@'],
  apply(lines, r) {
    const pool = TEMPLATES.flatMap((t) =>
      windows(runs(lines, (l) => t.shape.test(l), 3, (l) => t.key(l.match(t.shape)!)), 3, 8).map((rows) => ({ t, rows })),
    );
    if (!pool.length) return null;
    const { t, rows } = choose(r, pool);
    const [a, b, k] = [rows[0], rows[rows.length - 1], rows.length];
    const m = lines[a].match(t.shape)!;
    const shown = editRows(lines, rows, (l) => t.strip(l.match(t.shape)!));
    const wrap = t.wrap?.(m);
    const block = wrap ? [`<C-v>${k - 1}jI${typed(wrap[0])}<Esc>gv$A${typed(wrap[1])}<Esc>`] : [];
    return planned(shown, lines, `${Span(a, b)} lost ${t.lost(m)}. Fix line ${a + 1} while recording a macro in a, then run it on the others with :norm @a.`, {
      cursor: { row: a, col: indentOf(shown[a]) },
      keys: `qa${t.body(m)}q:${exRange(a + 1, b, lines.length)}norm @a<CR>`,
      skills: ['q', '@', ':norm', ...t.skills],
      alts: [...t.subs(a + 1, b + 1, m), `qa${t.body(m)}jq${k - 1}@a`, ...block],
    });
  },
};

export const NORM_OPS: readonly FaultOp[] = [normRange, normDot, normMacro];
