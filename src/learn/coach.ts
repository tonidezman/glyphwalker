/**
 * The habit coach: at most one short tip after a round, and only for a way to type the same thing
 * in fewer keys ("jjjj: try 4j", "viwd: try diw", ":s… on 3 lines: try :.,+2s…", "9 keys, par 4: try ciw").
 *
 * Pure. It reads the player's keys and the item's solution; given the starting buffer it also replays
 * every suggestion through the engine and drops the ones that would not end in the same text.
 */
import { parseKeys, Vim, type Pos } from '../vim';
import { head, parseCommands, type Command } from './parse';

export interface CoachStart {
  text: string;
  cursor: Pos;
  /** A rule the round was played under (a Club Rules card): a suggestion whose keys break it is dropped. */
  obeys?: (keys: readonly string[]) => boolean;
}

export interface Tip {
  text: string;
  /** Keys the suggestion saves. */
  saves: number;
}

/** One short habit tip, or null when the keys were already tidy. */
export function coachTip(keys: string | readonly string[], solution: string, start?: CoachStart): string | null {
  return coach(keys, solution, start)?.text ?? null;
}

/** A suggestion: replace keys [from, to) of the log with `with`. */
interface Rewrite extends Tip {
  from: number;
  to: number;
  with: string[];
}

/** The best tip and how many keys it saves (callers may stay quiet below some saving). */
export function coach(keys: string | readonly string[], solution: string, start?: CoachStart): Tip | null {
  const toks = typeof keys === 'string' ? parseKeys(keys) : [...keys];
  if (!toks.length) return null;
  const cmds = parseCommands(toks);
  const at: number[] = [];
  let n = 0;
  for (const c of cmds) {
    at.push(n);
    n += c.keys.length;
  }
  const found = [...runs(cmds, at, solution), ...crutches(cmds, at), ...detours(cmds, at), ...missedDots(cmds, at), ...lineByLine(cmds, at)];
  const sound = start ? found.filter((t) => sameResult(start, toks, t) && (!start.obeys || start.obeys(rewritten(toks, t)))) : found;
  // the biggest saving wins; detection order breaks ties (sort is stable)
  sound.sort((a, b) => b.saves - a.saves);
  if (sound.length) return { text: sound[0].text, saves: sound[0].saves };
  return overPar(toks, cmds, solution);
}

const ARROWS: Record<string, string> = { '<Left>': 'h', '<Down>': 'j', '<Up>': 'k', '<Right>': 'l' };
const LABEL: Record<string, string> = { '<Left>': '←', '<Down>': '↓', '<Up>': '↑', '<Right>': '→' };
const show = (keys: readonly string[]) => keys.map((k) => LABEL[k] ?? k).join('');
const digits = (n: number) => String(n).length;

/** Commands worth a count when typed three or more times running. */
const COUNTABLE = new Set(['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E', 'x', 'X', '~', 'J', 'p', 'P', 'u', 'dd', '>>', '<<', ...Object.keys(ARROWS)]);
/** Word deletes a run of x might have been. */
const WORD_DELETES = /^(d[weWE]|da[wW]|di[wW])$/;

/** jjjj: try 4j. xxx: try 3x (or the solution's dw). JJJ: try 4J. */
function runs(cmds: readonly Command[], at: readonly number[], solution: string): Rewrite[] {
  const out: Rewrite[] = [];
  for (let i = 0; i < cmds.length; ) {
    const key = cmds[i].keys.join('');
    let j = i + 1;
    while (j < cmds.length && cmds[j].keys.join('') === key) j++;
    const r = j - i;
    if (r >= 3 && COUNTABLE.has(key)) {
      const base = ARROWS[key] ?? key;
      // J joins two lines, so three J join four
      const count = key === 'J' ? r + 1 : r;
      const typedKeys = cmds.slice(i, j).flatMap((c) => c.keys);
      const typed = typedKeys.length;
      const label = r > 6 ? show(typedKeys.slice(0, 6 * cmds[i].keys.length)) + '…' : show(typedKeys);
      const span = { from: at[i], to: at[j - 1] + cmds[j - 1].keys.length };
      const word = key === 'x' ? parseCommands(solution).find((c) => WORD_DELETES.test(c.keys.join(''))) : undefined;
      if (word && typed > word.keys.length) out.push({ text: `${label}: try ${word.keys.join('')}`, saves: typed - word.keys.length, ...span, with: [...word.keys] });
      const counted = [...String(count), ...parseKeys(base)];
      if (counted.length < typed) out.push({ text: `${label}: try ${counted.join('')}`, saves: typed - counted.length, ...span, with: counted });
    }
    i = j;
  }
  return out;
}

/** Charwise selections that one operator and an inclusive motion or object do the same as. */
const CHAR_CRUTCH = /^v(\d*)(i[wWp"'`()b[\]{}B<>t]|a[wWp"'`()b[\]{}B<>t]|[eE%]|[ft].)([dcy<>])$/;
const LINE_CRUTCH = /^V(\d*)([jkG]|gg|[ia]p)([dcy<>])$/;

/** viwd: try diw. Vjd: try dj. One key shorter, and the dot can repeat it. */
function crutches(cmds: readonly Command[], at: readonly number[]): Rewrite[] {
  const out: Rewrite[] = [];
  cmds.forEach((c, i) => {
    if (c.kind !== 'visual') return;
    const stem = c.keys.slice(0, c.stem);
    const m = CHAR_CRUTCH.exec(stem.join('')) ?? LINE_CRUTCH.exec(stem.join(''));
    if (!m) return;
    const [, count, motion, op] = m;
    const better = [...parseKeys(op), ...parseKeys(count), ...parseKeys(motion)];
    out.push({ text: `${show(stem)}: try ${better.join('')}`, saves: stem.length - better.length, from: at[i], to: at[i] + c.stem, with: better });
  });
  return out.filter((t) => t.saves > 0);
}

/** Two commands one command does: $a is A, ^i is I, xi is s, de then i is ce, Da is C, ddO is cc, bcw is ciw. */
const DETOURS: { first: RegExp; then: RegExp; use: (a: readonly string[], b: readonly string[]) => string[] }[] = [
  { first: /^\$$/, then: /^a/, use: (_a, b) => ['A', ...b.slice(1)] },
  { first: /^\^$/, then: /^i/, use: (_a, b) => ['I', ...b.slice(1)] },
  { first: /^x$/, then: /^i/, use: (_a, b) => ['s', ...b.slice(1)] },
  { first: /^d[eE]$/, then: /^i/, use: (a, b) => ['c', a[1], ...b.slice(1)] },
  { first: /^(D|d\$)$/, then: /^a/, use: (_a, b) => ['C', ...b.slice(1)] },
  { first: /^dd$/, then: /^O/, use: (_a, b) => ['c', 'c', ...b.slice(1)] },
  { first: /^b$/, then: /^c[we]/, use: (_a, b) => ['c', 'i', 'w', ...b.slice(2)] },
];

function detours(cmds: readonly Command[], at: readonly number[]): Rewrite[] {
  const out: Rewrite[] = [];
  for (let i = 0; i + 1 < cmds.length; i++) {
    const a = cmds[i].keys;
    const b = cmds[i + 1];
    const d = DETOURS.find((x) => x.first.test(a.join('')) && x.then.test(b.keys.join('')));
    if (!d) continue;
    const used = d.use(a, b.keys);
    // bcw to ciw saves nothing, but the dot can repeat ciw anywhere in a word
    const saves = a.length + b.keys.length - used.length;
    if (saves < 0) continue;
    const stem = used.slice(0, used.length - (b.keys.length - b.stem));
    out.push({ text: `${show([...a, ...b.keys.slice(0, b.stem)])}: try ${stem.join('')}`, saves, from: at[i], to: at[i + 1] + b.keys.length, with: used });
  }
  // A<CR> opens a line below: o does it in one key
  cmds.forEach((c, i) => {
    if (c.stem === 1 && c.keys[0] === 'A' && c.keys[1] === '<CR>') out.push({ text: 'A⏎: try o', saves: 1, from: at[i], to: at[i] + 2, with: ['o'] });
  });
  return out;
}

const CHANGES = new Set(['change', 'delete', 'put', 'number']);

/** The same change typed twice with only moves between: the second could have been a dot. */
function missedDots(cmds: readonly Command[], at: readonly number[]): Rewrite[] {
  const out: Rewrite[] = [];
  for (let i = 0; i < cmds.length; i++) {
    const c = cmds[i];
    // the dot repeats no macro and no command line (see lineByLine for those)
    if (!CHANGES.has(c.effect) || c.keys.length < 2 || c.kind === 'macro' || c.kind === 'ex') continue;
    let j = i + 1;
    while (j < cmds.length && (cmds[j].effect === 'move' || cmds[j].effect === 'search')) j++;
    if (j === i + 1 || j >= cmds.length) continue;
    if (cmds[j].keys.join('') !== c.keys.join('')) continue;
    out.push({ text: `${show(c.keys)} twice: try .`, saves: c.keys.length - 1, from: at[j], to: at[j] + c.keys.length, with: ['.'] });
  }
  return out;
}

/** A command line with no range of its own, and its name for a tip (`:s` for `:s/a/b/`). */
const BARE_LINE = /^(:[a-zA-Z&<>]+)/;
/** Command lines that leave every line where it was, so running them over a range is the same as line by line. */
const LINEWISE = /^:(s(u(b(s(t(i(t(u(te?)?)?)?)?)?)?)?)?|norm(al?)?|[<>]+|&&?)$/;
/** The step to the next line between two runs of it. */
const NEXT_LINE = new Set(['j', '+']);

/** :s/a/b/ j :s/a/b/ j :s/a/b/: try :.,+2s/a/b/. A range runs one command line on every line at once. */
function lineByLine(cmds: readonly Command[], at: readonly number[]): Rewrite[] {
  const out: Rewrite[] = [];
  for (let i = 0; i < cmds.length; i++) {
    const c = cmds[i];
    const name = c.kind === 'ex' ? BARE_LINE.exec(c.keys.join(''))?.[1] : undefined;
    if (!name || !LINEWISE.test(name) || c.keys[c.keys.length - 1] !== '<CR>') continue;
    const line = c.keys.join('');
    let n = 1;
    let j = i;
    while (j + 2 < cmds.length && NEXT_LINE.has(cmds[j + 1].keys.join('')) && cmds[j + 2].keys.join('') === line) {
      n++;
      j += 2;
    }
    if (n < 2) continue;
    const range = [':', '.', ',', '+', ...String(n - 1), ...c.keys.slice(1)];
    const from = at[i];
    const to = at[j] + cmds[j].keys.length;
    if (range.length < to - from) out.push({ text: `${name}… on ${n} lines: try :.,+${n - 1}${name.slice(1)}…`, saves: to - from - range.length, from, to, with: range });
    i = j;
  }
  return out;
}

/** Commands that repeat or search: the idea a par line leans on, so worth naming before a plain operator. */
const REPEATS = new Set(['.', '*', '#', 'n', 'N', '@', '&', 'g&', '/', '?']);

/** A command's first key or two after its count and register (`g&`, `@`), to match against REPEATS. */
function lead(c: Command): string {
  const h = head(c);
  return h === 'g' ? `g${c.keys[c.keys.indexOf('g') + 1] ?? ''}` : h;
}

/**
 * Well over par with no particular habit to blame: name the solution's key command the player skipped, a repeat
 * or a search first (they carry the idea: `*` in `*dwn.n.`, not the `dw` it feeds). Normal-mode s is named by what
 * it does, so it never reads as a `:s` the player just typed.
 */
function overPar(toks: readonly string[], cmds: readonly Command[], solution: string): Tip | null {
  const sol = parseKeys(solution);
  const par = sol.length;
  if (!par || toks.length < par + 2) return null;
  // what a command is, without its typed text: ciw for ciwfoo<Esc>, :s for :s/a/b/<CR>
  const stemOf = (c: Command) => (c.kind === 'ex' ? (/^:[%.,$'\d<>+-]*[a-zA-Z&~<>]*/.exec(c.keys.join(''))?.[0] ?? ':') : c.keys.slice(0, c.stem).join(''));
  const mine = new Set(cmds.map(stemOf));
  const theirs = parseCommands(sol).filter((c) => !mine.has(stemOf(c)));
  const missing = theirs.find((c) => c.kind !== 'ex' && REPEATS.has(lead(c))) ?? theirs.find((c) => c.kind !== 'motion') ?? theirs[0];
  if (!missing) return null;
  const more = (c: Command) => (c.kind === 'ex' || c.stem < c.keys.length ? '…' : '');
  const stem = stemOf(missing);
  const what = missing.kind !== 'ex' && head(missing) === 's' ? `${show(parseKeys(stem))} (substitute ${/\d/.test(stem) ? 'characters' : 'a character'})` : show(parseKeys(stem)) + more(missing);
  return { text: `${toks.length} keys, par ${par}: try ${what}`, saves: toks.length - par };
}

/** The log with a suggestion in place. */
const rewritten = (toks: readonly string[], t: Rewrite): string[] => [...toks.slice(0, t.from), ...t.with, ...toks.slice(t.to)];

/** Does the rewritten log end in the same buffer (and, when the text never changed, the same cursor)? */
function sameResult(start: CoachStart, toks: readonly string[], t: Rewrite): boolean {
  const run = (keys: readonly string[]) => {
    const v = new Vim({ text: start.text, cursor: start.cursor });
    for (const k of keys) v.feed(k);
    return { text: v.getText(), row: v.cursor.row, col: v.cursor.col, normal: v.mode === 'normal' };
  };
  const a = run(toks);
  const b = run(rewritten(toks, t));
  if (!a.normal || !b.normal || a.text !== b.text) return false;
  return a.text !== start.text || (a.row === b.row && a.col === b.col);
}
