/**
 * What a deny list (a Gauntlet blot, a trial's policy) refuses in the puzzle runner: exactly what a seal of the
 * same keys refuses in a fight, because both go through the battle's seal rule (src/battle/encounters/seals.ts).
 * A kata and a fight under the same blot refuse the same keys: a denied key where it starts a command, a key or
 * a two-key command that does its job, a count after an operator, a search address, and whatever a command line
 * or a macro would type for it. This module only says why, for the runner's message.
 */
import { inCommandMode, sealRefuses } from '../../battle/encounters/seals';
import type { Seal } from '../../battle/encounters/types';
import type { Vim } from '../../vim';

/** 'key': a denied key, or one that does its job; 'line': a command line, and 'macro': a register played, that would do it for you. */
export type Refusal = 'key' | 'line' | 'macro';

/** A deny list as the seal a fight would put on its keys. */
export const denySeal = (deny: readonly string[]): Seal => ({ id: 'deny', name: 'Deny', keys: deny });

/** A macro waiting for the register to play (`@`, `3@`). */
const MACRO_PENDING = /^\d*@$/;

/** Would typing `tok` now do what `deny` forbids? Null when the key is allowed. */
export function refusal(deny: readonly string[], vim: Vim, tok: string): Refusal | null {
  if (!deny.length || !sealRefuses(denySeal(deny), vim, tok)) return null;
  // a seal refuses nothing typed on a command line but the key that runs it
  if (vim.mode === 'cmdline') return 'line';
  return inCommandMode(vim) && MACRO_PENDING.test(vim.pending) ? 'macro' : 'key';
}
