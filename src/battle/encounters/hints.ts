/**
 * The `:hint` ladder. Each `:hint` climbs one rung, up to `rules().battle.hintRungs`:
 *   1 the skill family in words, 2 the shape (keys with the specifics hidden),
 *   3 the keys themselves, 4 a ghost demo in the editor.
 * Rung 3 and above show the answer, so the round is assisted and cannot be critical.
 */
import type { BattleRules } from '../../rules';
import { parseKeys } from '../../vim';
import { familyOf, shapeOf } from './keyshape';
import type { DemoSpec } from './types';

/** The first rung that shows the solution. */
export const ASSIST_RUNG = 3;

export interface HintStep {
  rung: number;
  /** Half-hearts this rung costs (0 when it was already paid for). */
  cost: number;
  /** The ladder is at its top: the last rung is shown again, free. */
  repeat: boolean;
}

/** What the next `:hint` shows, or null when hints are sealed. The ladder starts at `hintFrom` (Hard: the shape). */
export function nextHint(shown: number, r: BattleRules): HintStep | null {
  if (r.hintRungs === 0) return null;
  if (shown >= r.hintRungs) return { rung: r.hintRungs, cost: 0, repeat: true };
  const rung = Math.max(shown + 1, r.hintFrom);
  return { rung, cost: r.hintCost[rung - 1] ?? 0, repeat: false };
}

/** The rung a timeout reveals, if any. */
export function timeoutRung(r: BattleRules): number {
  return r.timeoutReveals === 'solution' ? ASSIST_RUNG : r.timeoutReveals === 'shape' ? 2 : 0;
}

/** Everything the ladder can say about one solution. */
export interface HintContent {
  family: string;
  shape: string[];
  keys: string[];
  /** Where to apply it, when the round has several parts ("line 7"). */
  where: string | null;
  demo: DemoSpec;
}

export function hintContent(solution: string, demo: Omit<DemoSpec, 'keys'>, where: string | null = null): HintContent {
  const keys = parseKeys(solution);
  return { family: familyOf(keys), shape: shapeOf(keys), keys, where, demo: { ...demo, keys } };
}
