/**
 * Skill mastery: what the player has practised, how well, and what is due for review.
 *
 * CONTRACT (owned by the mastery lane; other lanes only call these functions). Every mode calls
 * recordRound() when a round or hole ends. Skill ids are the taxonomy in src/learn/skills.ts
 * ('op.delete', 'to.word'); forgeTags() there turns them into Forge tags.
 */
import { applyRound, loadLedger, saveLedger } from './ledger';
import { skillsOfTag } from './parse';
import { dueFrom } from './schedule';
import { recordTally } from './tally';

export interface RoundRecord {
  source: 'battle' | 'arena' | 'golf' | 'daily' | 'gauntlet' | 'practice';
  /** The keys the player typed, as tokens, in order. */
  keys: readonly string[];
  /** The item's teaching solution and, when known, its best solution (Vim key notation). */
  solution: string;
  best?: string;
  /** The item's skill tags, when it has them (Challenge.skills). */
  skills?: readonly string[];
  solved: boolean;
  /** The solution was shown (hint ladder, timeout reveal), so the round proves less. */
  assisted: boolean;
  /** Milliseconds from the first key to the end of the round, when known. */
  ms?: number;
  /** Stable id of the item, when it has one. */
  id?: string;
}

/** Fold a finished round into the skill ledger and the lifetime tally (src/learn/tally.ts). */
export function recordRound(r: RoundRecord): void {
  const led = loadLedger();
  applyRound(led, r, Date.now());
  saveLedger(led);
  recordTally(r);
}

/** Skill ids due for practice, most urgent first. */
export function dueSkills(limit = 5): string[] {
  return dueFrom(loadLedger(), Date.now(), limit);
}

/** 0 unseen, 1 introduced, 2 practised, 3 fluent, 4 transferred, 5 automatic. Also takes a Challenge tag ('dw'). */
export function skillStage(id: string): number {
  const ids = skillsOfTag(id);
  if (!ids.length) return 0;
  const led = loadLedger();
  return Math.min(...ids.map((s) => led.skills[s]?.stage ?? 0));
}
