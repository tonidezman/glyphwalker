import { parseKeys } from '../vim/keys';
import type { GolfRules } from '../rules';
import type { Hole } from './holes';

export type Medal = 'ace' | 'gold' | 'silver' | 'bronze';

export const MEDAL_LABEL: Record<Medal, string> = { ace: 'Ace!', gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };

const RANK: Record<Medal, number> = { bronze: 1, silver: 2, gold: 3, ace: 4 };

/** The key counts a hole's medals are measured against (identical on every tee). */
export interface MedalLine {
  par: number;
  /** Length of the beginner route. */
  naive: number;
  /**
   * Silver at or under this: halfway between naive and par, rounded down, but at least two keys over par where the
   * naive route leaves room (never so wide that the naive route itself earns silver).
   */
  silver: number;
  /** Ace at or under this, only on holes that store a strictly shorter `best`. */
  ace: number | null;
}

const strokes = (keys: string) => parseKeys(keys).length;

export function medalLine(h: Hole): MedalLine {
  const par = strokes(h.solution);
  const naive = strokes(h.naive);
  const best = h.best === undefined ? null : strokes(h.best);
  const silver = Math.max(Math.floor((naive + par) / 2), Math.min(naive - 1, par + 2));
  return { par, naive, silver, ace: best !== null && best < par ? best : null };
}

/** Any solve earns bronze. */
export function medalFor(keys: number, line: MedalLine): Medal {
  if (line.ace !== null && keys <= line.ace) return 'ace';
  if (keys <= line.par) return 'gold';
  if (keys <= line.silver) return 'silver';
  return 'bronze';
}

/** Does this medal clear a hole under the given rule? */
export function meetsClear(m: Medal | null, clearWith: GolfRules['clearWith'], line: MedalLine): boolean {
  if (m === null) return false;
  if (clearWith === 'any') return true;
  // a hole without an ace line cannot ask for one: gold is the top it offers
  const need: Medal = clearWith === 'ace' && line.ace === null ? 'gold' : clearWith;
  return RANK[m] >= RANK[need];
}
