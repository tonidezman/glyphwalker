/**
 * Seals: an enemy jams some keys. Refused keys ring the bell; every sealed round is solvable without them.
 * A jammed key is refused where it starts a command, never as typed text or an argument (`fx`, `rx`, `ix`), and so
 * is whatever does its job: a key that means the same (Space for `l`, Del for `x`), a two-key spelling (`gp` for
 * `p`, `g*` for `*`), a count after an operator (`d3w`), and what a command line or a macro would type for you
 * (`:undo`, `:put`, the keys of `:normal`, a register played with `@`). The Gauntlet's blots go through here too.
 */
import { parseKeys, Vim, type Pos } from '../../vim';
import { decodeKeys } from '../../vim/keys';
import type { Seal } from './types';

export const SEALS = {
  /** Beetles chew the sideways steps, so words and line ends have to do the walking. */
  sideways: { id: 'sideways', name: 'Sideways Seal', keys: ['h', 'l'] },
  /** Golems turn the delete keys to stone, so text objects and operators have to do the cutting. */
  stone: { id: 'stone', name: 'Stone Seal', keys: ['x', 'X'] },
  /** Lattice Spiders catch repeats in their webs: one selection has to do the work of the dot and the macro. */
  web: { id: 'web', name: 'Web Seal', keys: ['.', '@'] },
  /** Range Moles cave in the steps between lines: jump by line number instead. */
  tunnel: { id: 'tunnel', name: 'Tunnel Seal', keys: ['j', 'k'] },
  /** Glyph Shifters jam every change made in place: only `:s` may shift a glyph. */
  glyph: { id: 'glyph', name: 'Glyph Seal', keys: ['c', 's', 'r'] },
  /** Glob Toads hold the delete keys in their mouths: delete with the command line. */
  tongue: { id: 'tongue', name: 'Tongue Seal', keys: ['d', 'D'] },
} satisfies Record<string, Seal>;

/** Counts and a register may come first; anything else means the key is an argument, not a command. */
const COMMAND_PREFIX = /^(\d*)("[\s\S])?(\d*)$/;
/** The same, then the first key of a two-key command (`gp`, `g*`, `]p`). */
const TWO_KEY_PREFIX = /^\d*(?:"[\s\S])?\d*([g[\]])$/;
/** An operator waiting for its motion: a digit typed here is a count as well (`d3w`). */
const OPERATOR_PENDING = /^\d*(?:"[\s\S])?\d*(?:[dcy<>=!]|g[~uU?qw@]|z[fF])\d*$/;
/** A macro waiting for its register (`@`, `3@`). */
const MACRO_PENDING = /^\d*@$/;

/** Modes where keys are commands (Normal and every kind of Visual). */
const COMMAND_MODES: ReadonlySet<string> = new Set(['normal', 'visual', 'vline', 'vblock']);

export const inCommandMode = (vim: Vim) => COMMAND_MODES.has(vim.mode);

/** True when `vim` would read the next key as the start of a command. */
export function atCommandStart(vim: Vim): boolean {
  return inCommandMode(vim) && COMMAND_PREFIX.test(vim.pending);
}

/** Keys that do a sealable key's job in Normal and Visual mode. */
const SAME_AS: Readonly<Record<string, string>> = {
  ' ': 'l',
  '<Right>': 'l',
  '<BS>': 'h',
  '<C-h>': 'h',
  '<Left>': 'h',
  '<Down>': 'j',
  '<C-n>': 'j',
  '<C-j>': 'j',
  '<Up>': 'k',
  '<C-p>': 'k',
  '<Del>': 'x',
  '<Home>': '0',
  '<End>': '$',
  '<C-q>': '<C-v>',
};

/** The key whose job `tok` does when it starts a Normal or Visual mode command (Space is l, Del is x), or `tok`. */
export const sameKey = (tok: string): string => (Object.hasOwn(SAME_AS, tok) ? SAME_AS[tok] : tok);

/** Two-key commands that do a sealable key's job (`gn` starts Visual mode on the next match). */
const TWO_KEYS: Readonly<Record<string, readonly string[]>> = {
  'g*': ['*'],
  'g#': ['#'],
  gp: ['p'],
  gP: ['P'],
  '[p': ['p'],
  ']p': ['p'],
  '[P': ['P'],
  ']P': ['P'],
  gj: ['j'],
  gk: ['k'],
  gi: ['i'],
  gI: ['I'],
  gv: ['v'],
  gn: ['v', 'n'],
  gN: ['v', 'N'],
};

/** One command of a `:` line, as far as a key rule needs to know it. */
export interface ExCommand {
  /** The range searches for a line (`:/pat/`, `:?pat?`): the key that search is typed with. */
  search: '/' | '?' | null;
  /** The command's name as typed (`pu`, `norm`), or '' for a bare range. */
  name: string;
  bang: boolean;
  /** Everything after the name and `!`: the keys of `:normal`, the register of `:put`. */
  arg: string;
}

/** Is `name` an abbreviation of `full` at least `min` letters long (`pu` for `put`)? */
export const exAbbrev = (name: string, full: string, min: number) => name.length >= min && full.startsWith(name);

/** One line address with its offsets: a number, `.`, `$`, `%`, a mark, or a search. */
const ADDRESS = /^[ \t]*(?:\d+|[.$%]|'[\s\S]|\/(?:\\[\s\S]|[^\\/])*\/?|\?(?:\\[\s\S]|[^\\?])*\??|\\[/?&])?(?:[ \t]*[+-]\d*)*[ \t]*/;

/** The commands a `:` line (without its `:`) runs, `|`-chained ones and the command of `:g/pat/cmd` included. */
export function exCommands(text: string): ExCommand[] {
  const out: ExCommand[] = [];
  let s = text;
  while (out.length < 32) {
    s = s.replace(/^[ \t:|]+/, '');
    if (s === '') break;
    let search: ExCommand['search'] = null;
    for (;;) {
      const a = ADDRESS.exec(s)![0];
      const at = a.trimStart()[0];
      if (at === '/' || at === '?') search ??= at;
      s = s.slice(a.length);
      if (s[0] !== ',' && s[0] !== ';') break;
      s = s.slice(1);
    }
    const m = /^([a-zA-Z]+|[&<>~!=#@*])(!?)([\s\S]*)$/.exec(s);
    if (!m) {
      out.push({ search, name: '', bang: false, arg: s });
      break;
    }
    const [, name, bang, rest] = m;
    out.push({ search, name, bang: bang === '!', arg: rest });
    // :normal takes the rest of the line as its keys
    if (exAbbrev(name, 'normal', 4)) break;
    if (exAbbrev(name, 'global', 1) || exAbbrev(name, 'vglobal', 1)) {
      // :g/pat/cmd runs cmd on every match: skip the pattern, read the command
      const r = rest.replace(/^[ \t]+/, '');
      const d = r[0];
      if (d === undefined || /[\w\\"| ]/.test(d)) break;
      let i = 1;
      while (i < r.length && r[i] !== d) i += r[i] === '\\' ? 2 : 1;
      s = r.slice(i + 1);
      continue;
    }
    // anything else ends at the first `|` not escaped
    let i = 0;
    while (i < rest.length && rest[i] !== '|') i += rest[i] === '\\' || rest[i] === '\x16' ? 2 : 1;
    out[out.length - 1].arg = rest.slice(0, i);
    s = rest.slice(i + 1);
  }
  return out;
}

/** A rule over keys typed in Normal and Visual mode (a seal, the heist), and the `:` commands it forbids. */
export interface KeyRule {
  /** Is `tok` alone, typed at the state `vim` is in, refused? */
  refusesKey(vim: Vim, tok: string): boolean;
  /** Told each key once it has been fed (a rule may remember keys, as the heist remembers Ctrl-R). */
  after?(vim: Vim, tok: string): void;
  /** Is this `:` command refused outright (`:undo`, `:put` ...)? The keys of `:normal` go through `refusesKey`. */
  refusesEx?(cmd: ExCommand): boolean;
}

/** Macros inside macros are followed this deep. */
const MAX_DEPTH = 4;

/** Does `tok` run a `:` line (Enter, Ctrl-J or Ctrl-M in Command-line mode)? */
export const runsLine = (vim: Vim, tok: string) => vim.mode === 'cmdline' && (tok === '<CR>' || tok === '<C-j>' || tok === '<C-m>') && vim.cmdline?.[0] === ':';

/**
 * Does `tok` run something a rule refuses: a `:` line (a command `refusesEx` forbids, or `:normal` keys) or a
 * register played as a macro (`@a`)? Keys typed for you are fed one by one to a scratch copy of the buffer under a
 * fresh rule from `make`, so their typed text and arguments stay free, as they are when typed by hand.
 * `regs` holds the registers macros play from.
 */
export function runsRefused(make: () => KeyRule, vim: Vim, tok: string, regs: Vim = vim, depth = 0): boolean {
  if (depth >= MAX_DEPTH) return false;
  if (runsLine(vim, tok)) {
    const rule = make();
    for (const c of exCommands(vim.cmdline!.slice(1))) {
      if (rule.refusesEx?.(c)) return true;
      if (exAbbrev(c.name, 'normal', 4) && typedRefused(make, vim, decodeKeys(c.arg.replace(/^[ \t]+/, '')), regs, depth + 1)) return true;
    }
    return false;
  }
  // `@@` and `@:` replay what already ran
  if (inCommandMode(vim) && MACRO_PENDING.test(vim.pending) && tok !== '@' && tok !== ':') {
    const r = regs.register(tok);
    return r !== null && typedRefused(make, vim, decodeKeys(r.text), regs, depth + 1);
  }
  return false;
}

/** Would typing `keys` from the state `vim` is in meet a key the rule refuses? */
function typedRefused(make: () => KeyRule, vim: Vim, keys: readonly string[], regs: Vim, depth: number): boolean {
  const v = new Vim({ text: vim.getText(), cursor: vim.cursor });
  const rule = make();
  for (const k of keys) {
    if (rule.refusesKey(v, k) || runsRefused(make, v, k, regs, depth)) return true;
    v.feed(k);
    rule.after?.(v, k);
  }
  return false;
}

/** The Normal-mode key whose job a `:` command does, if any. */
function exKey(c: ExCommand): string | null {
  if (exAbbrev(c.name, 'undo', 1)) return 'u';
  if (exAbbrev(c.name, 'redo', 3)) return '<C-r>';
  if (exAbbrev(c.name, 'put', 2)) return c.bang ? 'P' : 'p';
  return null;
}

/** A seal's rule over single keys and `:` commands. */
function sealRule(keys: ReadonlySet<string>): KeyRule {
  const jams = (k: string | undefined) => k !== undefined && keys.has(k);
  return {
    refusesKey(vim, tok) {
      if (!inCommandMode(vim)) return false;
      const p = vim.pending;
      const start = COMMAND_PREFIX.exec(p);
      if (start) {
        // the 0 of `10j` is one more digit of a count, not the 0 motion
        if (tok === '0' && (start[3] !== '' || (start[2] === undefined && start[1] !== ''))) return false;
        // `u` and `U` undo only in Normal mode: in Visual modes they change case, another job
        if ((tok === 'u' || tok === 'U') && vim.mode !== 'normal') return false;
        return jams(tok) || jams(sameKey(tok));
      }
      const two = TWO_KEY_PREFIX.exec(p);
      if (two) return (TWO_KEYS[two[1] + tok] ?? []).some(jams);
      // a count between an operator and its motion is still a count; its motion is an argument
      return OPERATOR_PENDING.test(p) && /^[1-9]$/.test(tok) && jams(tok);
    },
    refusesEx: (c) => jams(c.search ?? undefined) || jams(exKey(c) ?? undefined),
  };
}

/** Does the seal refuse `tok`, typed at the state `vim` is in (see the top of this file)? */
export function sealRefuses(seal: Seal | null, vim: Vim, tok: string): boolean {
  if (!seal) return false;
  const keys: ReadonlySet<string> = new Set(seal.keys);
  return sealRule(keys).refusesKey(vim, tok) || runsRefused(() => sealRule(keys), vim, tok);
}

/**
 * Would typing `keys` into a challenge's buffer meet a key a seal on `sealed` refuses? Sealed rounds are dealt,
 * and their par and ghost lines chosen, so that this never happens: every sealed round is solvable at par.
 */
export function pressesSealed(ch: { text: string; cursor: Pos; kind?: 'edit' | 'reach' }, keys: string, sealed: readonly string[]): boolean {
  if (!sealed.length) return false;
  const seal: Seal = { id: 'check', name: '', keys: sealed };
  const v = new Vim({ text: ch.text, cursor: ch.cursor, readonly: ch.kind === 'reach' });
  for (const k of parseKeys(keys)) {
    if (sealRefuses(seal, v, k)) return true;
    v.feed(k);
  }
  return false;
}

export const sealMessage = (seal: Seal) => `${seal.name}: ${seal.keys.join(' and ')} are jammed. Find another way.`;
