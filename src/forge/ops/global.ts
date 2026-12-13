/**
 * Act III, the Glob Toad: :global. Every line that matches a pattern, wherever it sits: delete them
 * (:g/pat/d), keep only them (:v/pat/d), give each the same edit (:g/pat/norm A;), gather them at one end
 * (:g/pat/m$ or :g/pat/m0) or copy them below everything else (:g/pat/t$).
 */
import { choose, type Rand } from '../rand';
import { editRows, lit, planned, wholeWords } from './bulk';
import type { FaultOp } from './types';

interface Mark {
  /** The pattern, as typed between the slashes. */
  pat: string;
  test(line: string): boolean;
  /** "comment line", "line with "DEBUG"". */
  say: string;
  /** Set for a plain word: patterns that are only letters can be shortened. */
  word?: string;
  weight: number;
}

/** Words that mark a kind of line (a log level, a call, a keyword): the natural things to :g for. */
const MARKERS = new Set(['DEBUG', 'TODO', 'WARN', 'ERROR', 'INFO', 'debug', 'echo', 'alias', 'export', 'cache', 'let', 'link', 'giver', 'reward', 'sacks', 'wheel', 'drones', 'cost', 'name', 'index', 'gate', 'hinge']);

/** Little words that say nothing about a line. */
const BLAND = new Set(
  (
    'the and for with but not you all any can her his one our two its has had him how now see way who did get she use ' +
    'from that this have they what when your into then than them each every before after over under more most some'
  ).split(' '),
);

/**
 * What lines can be told apart by: comment lines, blank lines, and words of three letters or more. A word only
 * counts where it stands alone in every line it matches, so "low" never catches "yellow" by surprise.
 */
function marks(lines: readonly string[], lead?: string): Mark[] {
  const out: Mark[] = [];
  if (lead) {
    const top = lines.every((l) => !l.trimStart().startsWith(lead) || l.startsWith(lead));
    out.push({
      pat: top ? `^${lit(lead)}` : `^\\s*${lit(lead)}`,
      test: (l) => (top ? l.startsWith(lead) : l.trimStart().startsWith(lead)),
      say: 'comment line',
      weight: 4,
    });
  }
  out.push({ pat: '^$', test: (l) => l === '', say: 'blank line', weight: 2 });
  for (const w of new Set(lines.flatMap((l) => l.match(/\b[A-Za-z]{3,}\b/g) ?? []))) {
    if (BLAND.has(w.toLowerCase()) || !lines.every((l) => !l.includes(w) || wholeWords(l, w).length > 0)) continue;
    out.push({ pat: w, test: (l) => l.includes(w), say: `line with "${w}"`, word: w, weight: MARKERS.has(w) ? 4 : 1 });
  }
  return out;
}

/** Rows a mark matches. */
const hits = (lines: readonly string[], m: Mark): number[] => lines.flatMap((l, row) => (m.test(l) ? [row] : []));

/** How many separate stretches the rows make (one stretch is a range's job, not :g's). */
const stretches = (rows: readonly number[]): number => rows.filter((row, i) => i === 0 || rows[i - 1] !== row - 1).length;

/** A weighted pick. */
function pick<T>(r: Rand, xs: readonly T[], weight: (x: T) => number): T {
  let roll = r() * xs.reduce((s, x) => s + weight(x), 0);
  for (const x of xs) if ((roll -= weight(x)) < 0) return x;
  return xs[xs.length - 1];
}

/** The shortest piece of a word that still matches exactly the same rows (a golfer's pattern), or null. */
function shortest(lines: readonly string[], m: Mark): string | null {
  if (!m.word) return null;
  const want = hits(lines, m).join();
  for (let n = 1; n < m.word.length; n++)
    for (let i = 0; i + n <= m.word.length; i++) {
      const p = m.word.slice(i, i + n);
      if (lines.flatMap((l, row) => (l.includes(p) ? [row] : [])).join() === want) return p;
    }
  return null;
}

/** Choose a mark whose rows pass `ok`, weighted toward the natural ones. */
function choosing(lines: readonly string[], r: Rand, lead: string | undefined, ok: (m: Mark, rows: number[]) => boolean) {
  const fit = marks(lines, lead).flatMap((m) => {
    const rows = hits(lines, m);
    return ok(m, rows) ? [{ m, rows }] : [];
  });
  return fit.length ? pick(r, fit, (x) => x.m.weight) : null;
}

/** A start for a :g route: the top, or a random non-blank row. */
function start(r: Rand, lines: readonly string[]) {
  const rows = lines.flatMap((l, row) => (l.trim() ? [row] : []));
  return { row: r() < 0.5 ? 0 : choose(r, rows), col: 0 };
}

export const globalDelete: FaultOp = {
  id: 'global-delete',
  level: 14,
  family: 'global',
  source: 'sheets',
  skills: [':g', ':d'],
  apply(lines, r, from) {
    const n = lines.length;
    const got = choosing(lines, r, from?.lead, (_, rows) => rows.length >= 2 && rows.length <= n - 3 && stretches(rows) >= 2);
    if (!got) return null;
    const { m, rows } = got;
    const short = shortest(lines, m);
    return planned(lines, lines.filter((_, row) => !rows.includes(row)), `Delete every ${m.say} with one :g.`, {
      cursor: start(r, lines),
      keys: `:g/${m.pat}/d<CR>`,
      skills: [':g', ':d'],
      alts: short ? [`:g/${short}/d<CR>`] : [],
    });
  },
};

export const globalKeep: FaultOp = {
  id: 'global-keep',
  level: 14,
  family: 'global',
  source: 'sheets',
  skills: [':v', ':d'],
  apply(lines, r) {
    const n = lines.length;
    const got = choosing(lines, r, undefined, (m, rows) => !!m.word && rows.length >= 2 && rows.length * 2 <= n && n - rows.length >= 3);
    if (!got) return null;
    const { m, rows } = got;
    const short = shortest(lines, m);
    return planned(lines, lines.filter((_, row) => rows.includes(row)), `Keep only the lines with "${m.word}": delete all the others with one :v.`, {
      cursor: start(r, lines),
      keys: `:v/${m.pat}/d<CR>`,
      skills: [':v', ':d'],
      alts: [`:g!/${m.pat}/d<CR>`, ...(short ? [`:v/${short}/d<CR>`] : [])],
    });
  },
};

/** Line endings the matching lines can lose. */
const ENDS = [';', ',', '.'];

export const globalNorm: FaultOp = {
  id: 'global-norm',
  level: 14,
  family: 'global',
  source: 'sheets',
  skills: [':g', ':norm'],
  apply(lines, r) {
    const n = lines.length;
    // Every matching line ends the same way, still matches without its ending, and the matches are scattered.
    const endOf = (rows: number[]) => ENDS.find((s) => rows.every((row) => lines[row].endsWith(s) && !lines[row].slice(0, -1).endsWith(s)));
    const got = choosing(lines, r, undefined, (m, rows) => {
      const s = endOf(rows);
      return !!m.word && !!s && rows.length >= 2 && rows.length <= n - 2 && stretches(rows) >= 2 && rows.every((row) => m.test(lines[row].slice(0, -1)));
    });
    if (!got) return null;
    const { m, rows } = got;
    const s = endOf(rows)!;
    return planned(editRows(lines, rows, (l) => l.slice(0, -1)), lines, `Every line with "${m.word}" lost its final "${s}". Put them all back at once: :g runs :norm A${s} on every match.`, {
      cursor: start(r, lines),
      keys: `:g/${m.pat}/norm A${s}<CR>`,
      skills: [':g', ':norm', 'A'],
      alts: [`:g/${m.pat}/s/$/${s}/<CR>`],
    });
  },
};

export const globalMove: FaultOp = {
  id: 'global-move',
  level: 14,
  family: 'global',
  source: 'sheets',
  skills: [':g', ':m'],
  apply(lines, r) {
    const n = lines.length;
    const top = r() < 0.4;
    const gather = (rows: number[]) => {
      const rest = lines.filter((_, row) => !rows.includes(row));
      const moved = rows.map((row) => lines[row]);
      return top ? [...moved.reverse(), ...rest] : [...rest, ...moved];
    };
    const got = choosing(lines, r, undefined, (m, rows) => !!m.word && rows.length >= 2 && rows.length <= 5 && n - rows.length >= 3 && gather(rows).join('\n') !== lines.join('\n'));
    if (!got) return null;
    const { m, rows } = got;
    const prompt = top
      ? `Gather every line with "${m.word}" at the top with one :g and :m0 (each one lands above the last, so their order flips).`
      : `Gather every line with "${m.word}" at the end of the file, in order, with one :g and :m$.`;
    return planned(lines, gather(rows), prompt, {
      cursor: start(r, lines),
      keys: `:g/${m.pat}/m${top ? '0' : '$'}<CR>`,
      skills: [':g', ':m'],
      alts: [],
    });
  },
};

export const globalCopy: FaultOp = {
  id: 'global-copy',
  level: 14,
  family: 'global',
  source: 'sheets',
  skills: [':g', ':t'],
  apply(lines, r) {
    const got = choosing(lines, r, undefined, (m, rows) => !!m.word && rows.length >= 2 && rows.length <= 4);
    if (!got) return null;
    const { m, rows } = got;
    return planned(lines, [...lines, ...rows.map((row) => lines[row])], `Copy every line with "${m.word}" to the end of the file, as a summary, with one :g and :t$.`, {
      cursor: start(r, lines),
      keys: `:g/${m.pat}/t$<CR>`,
      skills: [':g', ':t'],
      alts: [`:g/${m.pat}/co$<CR>`],
    });
  },
};

export const GLOBAL_OPS: readonly FaultOp[] = [globalDelete, globalKeep, globalNorm, globalMove, globalCopy];
