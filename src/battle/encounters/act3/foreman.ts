/**
 * The Norm Automaton's seal, the Foreman's: hands off the text. A key that would enter Insert (or Replace) mode is
 * refused where it starts a command: `i a I A o O s S c C R` and `gi gI gR` in Normal mode, `c s I A C S R` in
 * Visual mode (where `o` and `i` stay motions and text objects). So is a macro played by hand that would type one.
 * A `:` line is free, `:normal` included: there the machine types for you, and that is the point.
 */
import { parseKeys, Vim, type Pos } from '../../../vim';
import { atCommandStart, inCommandMode, runsRefused, type KeyRule } from '../seals';
import type { Seal } from '../types';

const NORMAL: ReadonlySet<string> = new Set(['i', 'a', 'I', 'A', 'o', 'O', 's', 'S', 'c', 'C', 'R', '<Insert>']);
const VISUAL: ReadonlySet<string> = new Set(['c', 's', 'I', 'A', 'C', 'S', 'R']);
/** After `g` (with a count or register before it): `gi`, `gI` and `gR` enter Insert or Replace mode. */
const G_PREFIX = /^\d*(?:"[\s\S])?\d*g$/;
const G_KEYS: ReadonlySet<string> = new Set(['i', 'I', 'R']);

/** For the round's label: the keys the seal is about (it refuses the rest of their family too). */
export const FOREMAN_SEAL: Seal = { id: 'foreman', name: "Foreman's Seal", keys: ['i', 'a', 'o', 'c', 's'] };

export const FOREMAN_MESSAGE = "Foreman's Seal: no typing by hand. Let a :normal line do the typing.";

/** Does `tok`, typed at the state `vim` is in, enter Insert mode by hand? */
function entersInsert(vim: Vim, tok: string): boolean {
  if (!inCommandMode(vim)) return false;
  if (G_PREFIX.test(vim.pending)) return G_KEYS.has(tok);
  if (!atCommandStart(vim)) return false;
  return (vim.mode === 'normal' ? NORMAL : VISUAL).has(tok);
}

const rule = (): KeyRule => ({ refusesKey: entersInsert });

/** The Foreman's rule over a whole round. */
export class Foreman {
  refuses(vim: Vim, tok: string): boolean {
    if (entersInsert(vim, tok)) return true;
    // a `:` line runs with the machine's hands, so only a macro played by hand is checked key by key
    if (vim.mode === 'cmdline') return false;
    return runsRefused(rule, vim, tok);
  }
}

/** Can `keys` be typed into this buffer under the Foreman's seal? */
export function foremanAllows(ch: { text: string; cursor: Pos }, keys: string): boolean {
  const v = new Vim({ text: ch.text, cursor: ch.cursor });
  const f = new Foreman();
  for (const k of parseKeys(keys)) {
    if (f.refuses(v, k)) return false;
    v.feed(k);
  }
  return true;
}
