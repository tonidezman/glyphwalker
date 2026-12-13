/**
 * The battle arithmetic, all read from `rules().battle` so no caller branches on the mode:
 * which par a round is judged against, how long its clock runs, what a solve is worth,
 * and what a timeout costs.
 */
import type { BattleRules } from '../../rules';
import { parseKeys } from '../../vim';
import type { Challenge } from '../challenges';
import { avoids } from './keyshape';
import { pressesSealed } from './seals';

export const keyLen = (keys: string) => parseKeys(keys).length;

/** The fastest known solution that a seal allows: what a ghost rival types. */
export function bestKeys(ch: Pick<Challenge, 'solution' | 'best'> & Partial<Pick<Challenge, 'text' | 'cursor' | 'kind'>>, sealed: readonly string[] = []): string {
  const b = ch.best;
  if (!b || keyLen(b) >= keyLen(ch.solution) || !avoids(b, sealed)) return ch.solution;
  // with the buffer at hand, every key is checked as the seal checks it (Space for l, d3w ...)
  return ch.text !== undefined && ch.cursor && pressesSealed({ text: ch.text, cursor: ch.cursor, kind: ch.kind }, b, sealed) ? ch.solution : b;
}

/** The solution a round's criticals are judged against: the teaching one, or the best known one. */
export function parKeys(ch: Parameters<typeof bestKeys>[0], r: BattleRules, sealed: readonly string[] = []): string {
  return r.critPar === 'best' ? bestKeys(ch, sealed) : ch.solution;
}

export interface Pace {
  /** Seconds before the first key would be due (a ghost's thinking time). */
  base: number;
  /** Seconds per key of par (a ghost's typing interval). */
  perKey: number;
}

/** The game's original tuning cut wardens' clocks by a tenth. */
const CLASSIC_WARDEN = 0.9;

/**
 * Clock pace from the rules, or from the enemy's own numbers when the rules leave them null
 * (the classic tuning, where wardens get a tenth less). `speed` is the Arena's wave decay.
 */
export function paceFor(r: BattleRules, enemy: { timeBase: number; timePerKey: number }, warden: boolean, speed = 1): Pace {
  const classic = r.clockBase === null || r.clockPerKey === null;
  const f = (classic && warden ? CLASSIC_WARDEN : 1) * speed;
  return { base: (r.clockBase ?? enemy.timeBase) * f, perKey: (r.clockPerKey ?? enemy.timePerKey) * f };
}

export const clockSeconds = (p: Pace, par: number) => p.base + p.perKey * par;

/**
 * The Arena's clock shrinks 5% a wave, down to 75%: Hard's and Hardcore's flat clocks are tight already, and a lower
 * floor put their wardens under 0.45 s a key by wave 6.
 */
export const arenaSpeed = (wave: number) => Math.max(0.75, Math.pow(0.95, wave));

export interface SolveStats {
  keys: number;
  par: number;
  /**
   * The teaching solution's length, when par is a shorter best line (Hard and Hardcore): the bug only regrows past
   * twice the longer of the two, so the line the game teaches is never punished.
   */
  taught?: number;
  /** A solution was shown this round (hint rung 3+, or a timeout that revealed it). */
  assisted: boolean;
  /** No undo, bell or restart this round. */
  clean: boolean;
}

export interface Verdict {
  crit: boolean;
  /** Damage to the enemy; negative when a sloppy solve makes it regrow. */
  damage: number;
  regrow: boolean;
}

export function judge(s: SolveStats, r: BattleRules): Verdict {
  const crit = !s.assisted && s.keys <= s.par + r.critSlack && (!r.critClean || s.clean);
  const regrow = !crit && r.overParHeals && s.keys > 2 * Math.max(s.par, s.taught ?? 0);
  return { crit, damage: regrow ? -1 : crit ? r.critDamage : 1, regrow };
}

/**
 * Seconds to read a buffer of `rows` lines before its clock starts: the mode's flat grace, plus a little for
 * every line where the rules give it, so a long file or a trawl tests keystrokes rather than reading speed.
 */
export function readingGrace(r: BattleRules, rows: number): number {
  return r.grace + Math.min(r.graceLineMax, r.gracePerLine * Math.max(0, rows));
}

/** What the line after a round says beside the player's keys. */
export interface RecapFacts {
  /** Keys the player came in under par (0 when not under). */
  beatBy: number;
  /**
   * Whether to show the best known line, and under which name: `best` when it is shorter than par, `par line`
   * when it is par itself. Shown after a miss, and after a solve only when it is shorter than what the player
   * typed (or matches a solve at par, to compare routes): a longer line is never offered as the better way.
   */
  line: 'best' | 'par line' | null;
}

export function recapFacts(o: { solved: boolean; keys: number; par: number; lineLen: number }): RecapFacts {
  const label = o.lineLen < o.par ? 'best' : 'par line';
  const beatBy = o.solved && o.keys < o.par ? o.par - o.keys : 0;
  const show = !o.solved || o.keys > o.lineLen || (o.keys === o.lineLen && o.lineLen === o.par);
  return { beatBy, line: show ? label : null };
}

/** Keys after which the bug strikes at once (Hardcore's budget), or null when there is no budget. */
export function strikeBudget(par: number, r: BattleRules): number | null {
  const b = r.overBudget;
  return b ? Math.max(par + b.plus, Math.ceil(b.factor * par)) : null;
}

/** Half-hearts a timeout costs. `boss` covers wardens and the king. */
export function timeoutDamage(r: BattleRules, boss: boolean, firstOfFight: boolean): number {
  if (firstOfFight && r.freeFirstTimeout) return 0;
  return boss ? r.timeoutDamageWarden : r.timeoutDamage;
}

export const scaledHp = (base: number, r: BattleRules) => Math.max(1, r.enemyHpMin, Math.round(base * r.enemyHpScale));

/** What `:q` does: leave (paying `cost` half-hearts, never below half a heart) or stay. */
export function fleeCheck(r: BattleRules, boss: boolean, hp: number): { ok: true; hp: number } | { ok: false; why: 'warden' } {
  if (boss && !r.fleeWardens) return { ok: false, why: 'warden' };
  return { ok: true, hp: Math.max(1, hp - r.fleeCost) };
}
