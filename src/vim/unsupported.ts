/**
 * Real Vim commands this emulator does not implement. The parser recognises
 * each one with all of its keys so it can be refused as a single command
 * (bell plus one of these messages) instead of leaving keys behind that would
 * run as other commands.
 */

const NA = ' is not available here';

/** One-key Normal-mode commands and motions. */
export const MISSING_KEYS: Record<string, string> = {
  U: 'U (undo line)' + NA + '; use u',
  K: 'K (keyword help)' + NA,
  Q: 'Q (Ex mode)' + NA,
  '<C-]>': 'Ctrl-] (tags)' + NA,
  '<C-t>': 'Ctrl-T (tags)' + NA,
  '<C-^>': 'Ctrl-^ (alternate file)' + NA,
  '<C-z>': 'Ctrl-Z (suspend)' + NA,
};

/** `g` commands, by the key after the `g`. */
export const MISSING_G: Record<string, string> = {
  '0': 'g0 (screen-line motion)' + NA,
  '^': 'g^ (screen-line motion)' + NA,
  $: 'g$ (screen-line motion)' + NA,
  m: 'gm (screen-line motion)' + NA,
  M: 'gM (middle of line)' + NA,
  o: 'go (go to byte)' + NA,
  d: 'gd (go to definition)' + NA,
  D: 'gD (go to definition)' + NA,
  a: 'ga (character code)' + NA,
  '8': 'g8 (character bytes)' + NA,
  f: 'gf (open file)' + NA,
  F: 'gF (open file)' + NA,
  x: 'gx (open link)' + NA,
  s: 'gs (sleep)' + NA,
  h: 'gh (Select mode)' + NA,
  H: 'gH (Select mode)' + NA,
  '<C-h>': 'g Ctrl-H (Select mode)' + NA,
  V: 'gV' + NA,
  Q: 'gQ (Ex mode)' + NA,
  q: 'gq (format lines)' + NA,
  w: 'gw (format lines)' + NA,
  '@': 'g@ (operator function)' + NA,
  '+': 'g+ (undo branches)' + NA,
  '-': 'g- (undo branches)' + NA,
  t: 'gt (tab pages)' + NA,
  T: 'gT (tab pages)' + NA,
  '<Tab>': 'g Tab (tab pages)' + NA,
  '<C-g>': 'g Ctrl-G (word count)' + NA,
  '<': 'g< (old messages)' + NA,
  ']': 'g] (tags)' + NA,
  '<C-]>': 'g Ctrl-] (tags)' + NA,
  '<C-a>': 'g Ctrl-A works on a Visual selection',
  '<C-x>': 'g Ctrl-X works on a Visual selection',
};

/** Operators that take a motion; the whole `{op}{motion}` is refused. */
export const MISSING_OPERATORS: Record<string, string> = {
  gq: 'gq (format lines)' + NA,
  gw: 'gw (format lines)' + NA,
  'g@': 'g@ (operator function)' + NA,
  zf: 'zf (folding)' + NA,
};

export const MISSING_WINDOW = 'Window commands (Ctrl-W) are not available here';
export const MISSING_CMDWIN = 'The command-line window (q:)' + NA;
export const MISSING_FILTER = 'Filtering through an external command (!)' + NA;
export const MISSING_EXPR = 'The expression register (=)' + NA;

/** Registers that hold nothing here. */
export function missingRegister(reg: string): string | null {
  if (reg === '*' || reg === '+') return `The clipboard register ${reg}` + NA;
  if (reg === '%' || reg === '#') return `The file name register ${reg}` + NA;
  if (reg === '~') return 'The drop register ~' + NA;
  if (reg === '=') return MISSING_EXPR;
  return null;
}

/** `[x` / `]x` motions other than `[(` `[{` `])` `]}`. */
export function missingBracket(first: string, second: string): string {
  return `${first}${second.length === 1 ? second : ' ' + second}` + NA;
}

/** Insert-mode keys. `swallow`: how many following keys belong to the command. */
export const MISSING_INSERT: Record<string, { message: string; swallow: number }> = {
  '<C-k>': { message: 'Digraphs (Ctrl-K) are not available here', swallow: 2 },
  '<C-x>': { message: 'Ctrl-X completion' + NA, swallow: 1 },
  '<C-g>': { message: 'Insert-mode Ctrl-G commands are not available here', swallow: 1 },
  '<C-n>': { message: 'Completion (Ctrl-N)' + NA, swallow: 0 },
  '<C-p>': { message: 'Completion (Ctrl-P)' + NA, swallow: 0 },
};
