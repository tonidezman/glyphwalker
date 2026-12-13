/**
 * The Arena's waves: Act I's bugs and wardens up to King Klik, then Act II's families and their wardens, then
 * Act III's up to the Overwriter, then Act II and Act III in turn forever. From wave 9 the duels mix in forged
 * rounds at level 4, and from Act III on at level 5 (the clock keeps shrinking too: see arenaSpeed).
 */
import type { ForgeRequest } from '../../forge';
import type { BugKind } from '../../world/logic';

export interface ArenaFoe {
  kind: BugKind;
  warden: boolean;
  /** Forge level mixed into the duels (undefined: the enemy's own deck only). */
  forgeLevel?: ForgeRequest['level'];
}

const ACT1: readonly [BugKind, boolean][] = [
  ['slime', false],
  ['beetle', false],
  ['wraith', false],
  ['golem', false],
  ['slime', true],
  ['beetle', true],
  ['wraith', true],
  ['klik', true],
];

const ACT2: readonly [BugKind, boolean][] = [
  ['crab', false],
  ['cricket', false],
  ['eel', false],
  ['wasp', false],
  ['owl', false],
  ['crab', true],
  ['cricket', true],
  ['eel', true],
  ['wasp', true],
  ['owl', true],
];

const ACT3: readonly [BugKind, boolean][] = [
  ['spider', false],
  ['mole', false],
  ['shifter', false],
  ['toad', false],
  ['automaton', false],
  ['spider', true],
  ['mole', true],
  ['shifter', true],
  ['toad', true],
  ['automaton', true],
  ['overwriter', true],
];

/** Every lap after the first Act III lap. */
const LATER: readonly [BugKind, boolean][] = [...ACT2, ...ACT3];

/** The enemy of a 0-based wave. */
export function arenaFoe(wave: number): ArenaFoe {
  if (wave < ACT1.length) {
    const [kind, warden] = ACT1[wave];
    return { kind, warden };
  }
  let i = wave - ACT1.length;
  if (i < ACT2.length) {
    const [kind, warden] = ACT2[i];
    return { kind, warden, forgeLevel: 4 };
  }
  i -= ACT2.length;
  const [kind, warden] = i < ACT3.length ? ACT3[i] : LATER[(i - ACT3.length) % LATER.length];
  return { kind, warden, forgeLevel: 5 };
}
