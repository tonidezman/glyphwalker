/** Frozen pool items as the modes use them: puzzles for the runner, challenges for a fight's deck. */
import type { Challenge } from '../../battle/challenges';
import { pressesDenied, type Puzzle } from '../shared/puzzle';
import type { PoolItem } from './types';

export function itemPuzzle(it: PoolItem, title: string): Puzzle {
  return {
    id: it.id,
    kind: it.kind,
    // a golf hole keeps its own name and blurb
    title: it.src === 'golf' && it.name ? it.name : title,
    prompt: it.kind === 'reach' ? 'Put the cursor on the marked cell.' : it.prompt,
    text: it.text,
    cursor: { ...it.cursor },
    ...(it.target !== undefined ? { target: it.target } : {}),
    ...(it.goal ? { goal: { ...it.goal } } : {}),
    solution: it.solution,
    ...(it.best ? { best: it.best } : {}),
    ...(it.skills ? { skills: [...it.skills] } : {}),
    source: it.src,
  };
}

export function itemChallenge(it: PoolItem): Challenge {
  return {
    kind: it.kind,
    prompt: it.prompt,
    text: it.text,
    cursor: { ...it.cursor },
    ...(it.target !== undefined ? { target: it.target } : {}),
    ...(it.goal ? { goal: { ...it.goal } } : {}),
    solution: it.solution,
    ...(it.best ? { best: it.best } : {}),
    ...(it.skills ? { skills: [...it.skills] } : {}),
    id: it.id,
  };
}

/** The item when its par solution never starts a command with a denied key (a `best` that does is dropped), else null. */
export function fitItem(it: PoolItem, deny: readonly string[]): PoolItem | null {
  if (!deny.length) return it;
  if (pressesDenied(it, it.solution, deny)) return null;
  if (it.best && pressesDenied(it, it.best, deny)) {
    const { best: _drop, ...rest } = it;
    return rest;
  }
  return it;
}
