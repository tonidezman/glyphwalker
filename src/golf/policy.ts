import { parseKeys, Vim, type CommandEvent, type FeedResult, type Pos, type VimMode } from '../vim';
import { decodeKeys } from '../vim/keys';

/** The key rules a Club Rules card can play under. */
export type PolicyId = 'no-hjkl' | 'no-insert' | 'no-counts' | 'one-line' | 'no-x' | 'no-dot' | 'ex-only' | 'no-visual';

/** What one key would do, found by replaying the attempt so far on a scratch Vim and feeding it there. */
export interface Probe {
  tok: string;
  before: { mode: VimMode; pending: string; cmdline: string | null };
  after: { mode: VimMode; pending: string };
  result: FeedResult;
  /** The commands the key finished. A command that enters Insert mode is finished with an extra Esc to learn its name (`cj`). */
  done: CommandEvent[];
  /** Command lines that ran (host commands such as `:hint` aside) before this key. */
  lines: number;
}

interface Policy {
  /** The refusal message, shown with the bell. */
  why(p: Probe): string | null;
}

const NORMALISH: ReadonlySet<VimMode> = new Set(['normal', 'visual', 'vline', 'vblock']);
const VISUALS: ReadonlySet<VimMode> = new Set(['visual', 'vline', 'vblock']);

/**
 * Keys that walk like h j k l: the arrows, space and backspace (l and h that wrap), and the control keys the engine
 * reads as them (CTRL-N and CTRL-J are j, CTRL-P is k, CTRL-H is backspace).
 */
const HJKL_KEYS = new Set(['h', 'j', 'k', 'l', '<Left>', '<Right>', '<Up>', '<Down>', ' ', '<BS>', '<C-n>', '<C-j>', '<C-p>', '<C-h>']);
const HJKL_MOTIONS = new Set([...HJKL_KEYS, 'gj', 'gk']);

/** The motion of a command name: `dj` -> `j`, `gUk` -> `k`, `dvl` -> `l`, `j` -> `j`. */
function motionOf(name: string): string {
  if (HJKL_MOTIONS.has(name)) return name;
  return /^(?:[dcy<>=!]|g[~uU?]|z[fF])[vV]?(.+)$/.exec(name)?.[1] ?? name;
}

/** A digit that became (part of) a count: it waits in the pending keys and is not a register's name (`"1p`). */
function isCount(p: Probe): boolean {
  if (!/^\d$/.test(p.tok) || !NORMALISH.has(p.before.mode) || p.after.pending !== p.before.pending + p.tok) return false;
  const quotes = /"*$/.exec(p.before.pending)![0].length;
  return quotes % 2 === 0;
}

/** Keys that run a command line: Enter, and CTRL-J and CTRL-M, which the engine reads as Enter there. */
export const RUN_LINE_KEYS: ReadonlySet<string> = new Set(['<CR>', '<C-j>', '<C-m>']);

/** Does the key, typed in a command line, run it (rather than leave it, or hand a host command like `:hint` back)? */
function runsLine(p: Probe): boolean {
  return RUN_LINE_KEYS.has(p.tok) && p.before.mode === 'cmdline' && /^:./.test(p.before.cmdline ?? '') && (p.result.ex === null || p.result.changed);
}

/** Commands that take `|` as part of their argument, so it does not chain another command (as the engine's runEx). */
const NO_BAR = /^(g|gl|glo|glob|globa|global|v|vg|vgl|vglo|vglob|vgloba|vglobal|norm|norma|normal|s|&&?)(?![a-zA-Z])/;
const isAbbrev = (name: string, full: string, min: number) => name.length >= min && full.startsWith(name);

/** Skip a `pat` delimited by `delim` from `from` (backslash escapes): the index after its closing delimiter. */
function pastDelimited(s: string, delim: string, from: number): number {
  let i = from;
  while (i < s.length && s[i] !== delim) i += s[i] === '\\' ? 2 : 1;
  return Math.min(i, s.length) + 1;
}

/** A command's range, skipped as the engine's parseRange reads it: `%`, or addresses joined by `,` and `;`. */
function skipRange(s: string): string {
  let i = 0;
  const blanks = () => {
    while (s[i] === ' ' || s[i] === '\t') i++;
  };
  blanks();
  if (s[i] === '%') return s.slice(i + 1);
  for (;;) {
    blanks();
    const digits = /^\d+/.exec(s.slice(i));
    if (digits) i += digits[0].length;
    else if (s[i] === '.' || s[i] === '$') i++;
    else if (s[i] === "'") i += 2;
    else if (s[i] === '/' || s[i] === '?') i = pastDelimited(s, s[i], i + 1);
    for (let m = /^\s*[+-]\d*/.exec(s.slice(i)); m; m = /^\s*[+-]\d*/.exec(s.slice(i))) i += m[0].length;
    blanks();
    if (s[i] !== ',' && s[i] !== ';') return s.slice(i);
    i++;
  }
}

/** One Ex command a command line runs: its name as typed (`norm`, `s`, `g`) and what follows it. */
export interface ExCommand {
  name: string;
  arg: string;
}

/**
 * The Ex commands a command line runs, read as the engine's runEx reads it: after any range (`:%norm`, `:'<,'>d`,
 * `:/x/norm`), chained after `|` (and after a substitute's flags, `:s/a/b/|norm x`), and the command `:g` or `:v`
 * runs on each line, whatever their delimiter (`:g#a#norm x`). A command that fails is still listed.
 */
export function exCommands(line: string): ExCommand[] {
  const s = line.replace(/^[ \t:]+/, '');
  const rest = skipRange(s).replace(/^[ \t]+/, '');
  if (!NO_BAR.test(rest)) {
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === '\\' || rest[i] === '\x16') i++;
      else if (rest[i] === '|') return [...exCommands(rest.slice(0, i)), ...exCommands(rest.slice(i + 1))];
    }
  }
  const m = /^([a-zA-Z]+|[&<>~!=#@*])([\s\S]*)$/.exec(rest);
  if (!m) return [];
  const here: ExCommand = { name: m[1], arg: m[2] };
  const { name, arg } = here;
  if (isAbbrev(name, 'substitute', 1) || name === '&') {
    // a substitute with its own pattern ends at its flags, and a `|` there chains the next command
    const delim = arg[0];
    if (delim === undefined || /[a-zA-Z0-9&\s\\"|]/.test(delim)) return [here];
    const flags = arg.slice(pastDelimited(arg, delim, pastDelimited(arg, delim, 1)));
    const bar = flags.indexOf('|');
    return bar >= 0 ? [here, ...exCommands(flags.slice(bar + 1))] : [here];
  }
  if (isAbbrev(name, 'global', 1) || isAbbrev(name, 'vglobal', 1)) {
    const a = arg.startsWith('!') ? arg.slice(1) : arg;
    const delim = a[0];
    if (delim === undefined || /[a-zA-Z0-9\s]/.test(delim)) return [here];
    return [here, ...exCommands(a.slice(pastDelimited(a, delim, 1)))];
  }
  return [here];
}

const isNormal = (c: ExCommand) => isAbbrev(c.name, 'normal', 4);

/** Would running this command line run `:normal`, which types Normal-mode keys a guard never sees? */
export const runsNormal = (line: string): boolean => exCommands(line).some(isNormal);

/** The keys each `:normal` of a command line types, as the engine decodes them (`:norm! dw` types d and w). */
export const normalKeys = (line: string): string[][] => exCommands(line).filter(isNormal).map((c) => decodeKeys(c.arg.replace(/^!/, '').replace(/^[ \t]+/, '')));

/** On every card but the one-liner, a command line may not type the refused keys for you. */
function viaNormal(p: Probe): string | null {
  return runsLine(p) && runsNormal(p.before.cmdline ?? '') ? ':normal would type the keys this card refuses, so it is off too.' : null;
}

const POLICIES: Record<PolicyId, Policy> = {
  'no-hjkl': {
    why: (p) =>
      HJKL_KEYS.has(p.tok) && p.done.some((e) => HJKL_MOTIONS.has(motionOf(e.name)))
        ? 'No hjkl here: h j k l, the arrows, space and backspace stay still. Try w b e, f t, + -, 0 $ or a search.'
        : null,
  },
  'no-insert': {
    why: (p) =>
      p.after.mode === 'insert' && p.before.mode !== 'insert'
        ? 'No Insert mode here: i a o c s R and the rest are refused. Try p, r, ~, J, a register or :s.'
        : null,
  },
  'no-counts': {
    why: (p) => (isCount(p) ? 'No counts here: a number in front of a command is refused. Repeat with the dot, or let a command line count.' : null),
  },
  'one-line': {
    why: (p) => {
      if (NORMALISH.has(p.before.mode) && p.tok !== ':' && p.tok !== '<Esc>') return 'One command line only: the whole hole is a single Ex command, so start with a colon.';
      if (runsLine(p) && p.lines > 0) return 'One command line only, and it has run. :e! starts over.';
      return null;
    },
  },
  'no-x': {
    why: (p) =>
      ['x', 'X', '<Del>'].includes(p.tok) && p.done.some((e) => /^(v_)?(x|X|<Del>)$/.test(e.name))
        ? 'No x or X here (nor Del). d, s, r and the rest still work.'
        : null,
  },
  'no-dot': {
    why: (p) => (p.tok === '.' && p.done.some((e) => e.name === '.') ? 'No dot here. A count, a macro or a command line can repeat for you.' : null),
  },
  // Normal and Visual mode may still move, search, select, yank and mark: only a key that changes the text there is
  // refused, and @: is a command line again
  'ex-only': {
    why: (p) =>
      NORMALISH.has(p.before.mode) && (p.after.mode === 'insert' || (p.result.changed && !p.done.some((e) => e.name === '@:')))
        ? 'Command line only: Normal mode may move, search and select, but every change is a : command. @: repeats one.'
        : null,
  },
  'no-visual': {
    why: (p) =>
      VISUALS.has(p.after.mode) && !VISUALS.has(p.before.mode)
        ? 'No Visual mode here: v, V, Ctrl-V and gv are refused. Counts, operators, the dot and the command line still work.'
        : null,
  },
};

/** Watches one attempt and says which keys its policy refuses. Feed it every key the buffer receives. */
export class KeyGuard {
  private fed: string[] = [];

  constructor(
    readonly policy: PolicyId,
    private readonly start: { text: string; cursor?: Pos },
  ) {}

  /** Why `tok` is refused now, or null if the policy allows it. */
  check(tok: string): string | null {
    const p = this.probe(tok);
    return POLICIES[this.policy].why(p) ?? (this.policy === 'one-line' ? null : viaNormal(p));
  }

  /** `tok` went into the real buffer. */
  push(tok: string): void {
    this.fed.push(tok);
  }

  probe(tok: string): Probe {
    const done: CommandEvent[] = [];
    let live = false;
    const v = new Vim({ text: this.start.text, cursor: this.start.cursor, onCommand: (e) => live && done.push(e) });
    let lines = 0;
    for (const t of this.fed) {
      const at = snapshot(v);
      const result = v.feed(t);
      if (runsLine({ tok: t, before: at, after: { mode: v.mode, pending: v.pending }, result, done: [], lines })) lines++;
    }
    const before = snapshot(v);
    live = true;
    const result = v.feed(tok);
    const after = { mode: v.mode, pending: v.pending };
    if (after.mode === 'insert' && before.mode !== 'insert') v.feed('<Esc>');
    return { tok, before, after, result, done, lines };
  }
}

function snapshot(v: Vim): Probe['before'] {
  return { mode: v.mode, pending: v.pending, cmdline: v.cmdline };
}

/** Replay `keys` under a policy, as the scene would: the first refused key, if any, and the buffer it leaves. */
export function playUnder(policy: PolicyId, start: { text: string; cursor?: Pos }, keys: string | readonly string[]): { refused: { at: number; tok: string; why: string } | null; vim: Vim } {
  const guard = new KeyGuard(policy, start);
  const vim = new Vim({ text: start.text, cursor: start.cursor });
  const toks = typeof keys === 'string' ? parseKeys(keys) : keys;
  for (let i = 0; i < toks.length; i++) {
    const why = guard.check(toks[i]);
    if (why !== null) return { refused: { at: i, tok: toks[i], why }, vim };
    vim.feed(toks[i]);
    guard.push(toks[i]);
  }
  return { refused: null, vim };
}
