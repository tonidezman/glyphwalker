/**
 * BattleMods (the Gauntlet's buffs and handicaps) as pure arithmetic, so the scene and the tests share it.
 * Every function is the identity when the mods leave its field undefined.
 */
import type { BattleRules } from '../../rules';
import type { BattleMods } from '../scene';
import type { Pace, Verdict } from './judge';
import type { Seal } from './types';

/** The rules a fight runs under: `critSlack` is added to the mode's allowance. */
export function modRules(b: BattleRules, m?: BattleMods): BattleRules {
  return m?.critSlack ? { ...b, critSlack: b.critSlack + m.critSlack } : b;
}

/** `clockScale` stretches the whole clock, and a ghost rival's typing with it. */
export function modPace(p: Pace, m?: BattleMods): Pace {
  const s = m?.clockScale ?? 1;
  return s === 1 ? p : { base: p.base * s, perKey: p.perKey * s };
}

/** `deny` as a seal over every round of the fight (refused with a bell and a message naming `sealName`). */
export function modSeal(m?: BattleMods): Seal | null {
  return m?.deny?.length ? { id: 'mods', name: m.sealName ?? 'Seal', keys: m.deny } : null;
}

/**
 * HP a solved round takes off the enemy: `critDamage` for a critical (default: the mode's, 2 except on Easy),
 * `hitDamage` for a plain hit (default 1); a sloppy solve that makes the bug regrow keeps its -1. In a fight of
 * `rounds`, every win takes one.
 */
export function solveDamage(v: Verdict, m?: BattleMods, rounds = false): number {
  if (rounds) return 1;
  if (v.regrow) return v.damage;
  return v.crit ? (m?.critDamage ?? v.damage) : (m?.hitDamage ?? 1);
}

/**
 * Half-hearts a timeout or a strike costs after `damageScale`, and the fraction left over. The fraction is owed to
 * the next hit (`owed` in) instead of being rounded away, so a gloss does what its card says on average (Thick
 * Vellum: half, as 0, 1, 0, 1 on Medium) and no stack of them makes timeouts free.
 */
export function hurtScale(half: number, m?: BattleMods, owed = 0): { dmg: number; owed: number } {
  const exact = Math.max(0, half * (m?.damageScale ?? 1)) + Math.max(0, owed);
  const dmg = Math.floor(exact + 1e-9);
  const left = exact - dmg;
  return { dmg, owed: left > 1e-9 ? left : 0 };
}

/**
 * The share of its points a solved round earns: the HP it took off (no more than was left), against what the same
 * solve takes without the fight's mods. A boon that changes damage then changes how many rounds a fight lasts, not
 * what it scores: Dull Nib's extra rounds are worth half each, Heavy Quill's fewer rounds half again, and damage
 * past the last HP earns nothing. A plain hit always earns its whole share, and so do a regrow and a fight of rounds
 * (BattleConfig.rounds).
 */
export function scoreShare(v: Verdict, m: BattleMods | undefined, hpLeft: number, rounds = false): number {
  if (rounds || v.regrow) return 1;
  const plain = v.crit ? v.damage : 1;
  return plain > 0 ? Math.min(solveDamage(v, m), hpLeft) / plain : 1;
}

/** A solved round's points before any multiplier: a critical or a hit, the share of the clock left, the combo. */
export function roundPoints(crit: boolean, timeFrac: number, combo: number, share = 1): number {
  return ((crit ? 150 : 60) + Math.round(timeFrac * 40) + (combo > 1 ? combo * 20 : 0)) * share;
}

/** Points after the mode's score multiplier and the fight's `scoreScale`. */
export function scorePoints(points: number, modeScale: number, m?: BattleMods): number {
  return Math.round(points * modeScale * (m?.scoreScale ?? 1));
}
