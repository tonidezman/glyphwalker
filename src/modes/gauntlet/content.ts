/**
 * What a Gauntlet node deals, chosen from the run's frozen pool: a fight's setup and deck, a puzzle node's two
 * katas, a trial's kata and policy. Deterministic from the run seed, the node and the keys the run's blots deny,
 * and nothing dealt leans on a key the player may not press.
 */
import type { Challenge } from '../../battle/challenges';
import type { BattleRules } from '../../rules';
import type { BugKind } from '../../world/logic';
import { fitItem, itemChallenge, itemPuzzle } from '../pools/items';
import type { PoolItem, RunPool } from '../pools/types';
import type { Puzzle } from '../shared/puzzle';
import { mix, pick, rng, salt, shuffle } from '../shared/seed';
import { QUIRES, type RunNode } from './map';
import { POLICIES, policyById, type Policy } from './trials';

/**
 * Rounds an elite must win, per quire. Plain fights run on the enemy's HP, so glosses that deal more damage
 * shorten them; bosses fight with their boss files. An elite is an endurance test: every win counts one.
 */
const ELITE_ROUNDS = [4, 5, 6];
/** A deck thinned by blots is topped up from the quire's spares, then reaches, then the safe fallbacks. */
const MIN_DECK = 5;

export interface FightSpec {
  kind: BugKind;
  warden: boolean;
  theme: string;
  seed: number;
  act: number;
  /** Rounds to win (elites); undefined lets the enemy's HP or boss file decide. */
  rounds?: number;
}

const FIGHT_SALT = salt('gauntlet-fight');
const DECK_SALT = salt('gauntlet-deck');
const PUZZLE_SALT = salt('gauntlet-puzzle');
const TRIAL_SALT = salt('gauntlet-trial');

export const nodeNumber = (n: Pick<RunNode, 'act' | 'row' | 'lane'>) => n.act * 100 + n.row * 10 + n.lane;

/** An elite's rounds scale with the difficulty's enemy toughness, as HP does everywhere else. */
export function fightSpec(seed: number, node: RunNode, b: BattleRules): FightSpec {
  return {
    kind: node.enemy ?? 'slime',
    warden: !!node.warden,
    theme: QUIRES[node.act].theme,
    seed: mix(seed, FIGHT_SALT, nodeNumber(node)),
    act: node.act,
    ...(node.kind === 'elite' ? { rounds: eliteRounds(node.act, b) } : {}),
  };
}

export const eliteRounds = (act: number, b: BattleRules): number => Math.max(3, Math.round(ELITE_ROUNDS[act] * b.enemyHpScale));

/** Items from `lists`, in order and without repeats, that fit the denied keys. */
function fitting(pool: RunPool, lists: readonly (readonly number[])[], deny: readonly string[], want = Infinity): PoolItem[] {
  const out: PoolItem[] = [];
  const seen = new Set<string>();
  for (const ids of lists) {
    if (out.length >= want) break;
    for (const i of ids) {
      const it = fitItem(pool.items[i], deny);
      if (it && !seen.has(it.id)) {
        seen.add(it.id);
        out.push(it);
      }
    }
  }
  return out;
}

/** A deck keeps at least this share of its own items under a run's blots, or the blot is not offered (see blotStands). */
export const KEEP_SHARE = 0.5;

const hollowMemo = new WeakMap<RunPool, Map<string, boolean>>();

/** Would these denied keys leave a fight's own frozen deck with fewer than half of its items? (Remembered per pool.) */
export function hollowDeck(pool: RunPool, act: number, kind: BugKind, deny: readonly string[]): boolean {
  const ids = pool.quires[act]?.decks[kind] ?? [];
  if (!ids.length || !deny.length) return false;
  let memo = hollowMemo.get(pool);
  if (!memo) hollowMemo.set(pool, (memo = new Map()));
  const key = `${act} ${kind} ${[...deny].sort().join(' ')}`;
  let hollow = memo.get(key);
  if (hollow === undefined) {
    const own = new Set(ids.map((i) => pool.items[i].id)).size;
    hollow = fitting(pool, [ids], deny).length < own * KEEP_SHARE;
    memo.set(key, hollow);
  }
  return hollow;
}

/** The items a fight deals from: the enemy's own frozen deck, topped up when blots thin it. Never empty. */
export function deckItems(pool: RunPool, act: number, kind: BugKind, deny: readonly string[]): PoolItem[] {
  const q = pool.quires[act];
  const own = fitting(pool, [q.decks[kind] ?? []], deny);
  if (own.length >= MIN_DECK) return own;
  const more = fitting(pool, [q.spare, q.reaches, pool.safe], deny).filter((it) => !own.some((o) => o.id === it.id));
  return [...own, ...more.slice(0, MIN_DECK - own.length + 3)];
}

/**
 * The fight's deck, dealt in the order the enemy's own deck dealt it when the pool was made, from a seeded
 * starting point, and round again when it runs out.
 */
export function fightDeck(spec: FightSpec, deny: readonly string[], pool: RunPool): () => Challenge {
  const items = deckItems(pool, spec.act, spec.kind, deny);
  let i = mix(spec.seed, DECK_SALT) % items.length;
  return () => itemChallenge(items[i++ % items.length]);
}

const titleOf = (pool: RunPool, seed: number, node: RunNode, i: number, s: number) => pool.titles[mix(seed, s, nodeNumber(node), i) % pool.titles.length];

/**
 * A puzzle node's two katas. The first quire sets a reach and a forged edit; later quires a forged edit and a
 * golf hole. All of them can be solved at par without the denied keys.
 */
export function nodePuzzles(seed: number, node: RunNode, deny: readonly string[], pool: RunPool): Puzzle[] {
  const r = rng(mix(seed, PUZZLE_SALT, nodeNumber(node)));
  const q = pool.quires[node.act];
  const taken = new Set<string>();
  const choose = (lists: readonly (readonly number[])[], i: number): Puzzle => {
    for (const ids of [...lists, pool.safe]) {
      const fit = fitting(pool, [ids], deny).filter((it) => !taken.has(it.id));
      if (!fit.length) continue;
      const it = pick(fit, r);
      taken.add(it.id);
      return itemPuzzle(it, titleOf(pool, seed, node, i, PUZZLE_SALT));
    }
    throw new Error(`no puzzle fits ${node.id}`);
  };
  if (node.act === 0) return [choose([q.reaches], 0), choose([q.edits], 1)];
  return [choose([q.edits], 0), choose([q.holes, q.edits], 1)];
}

export interface TrialSpec {
  policy: Policy;
  puzzle: Puzzle;
  /** Everything refused: the policy's keys and the run's blots. */
  deny: string[];
}

/** A trial's kata and the policy it is played under, solvable at par under both the policy and the run's blots. */
export function trialFor(seed: number, node: RunNode, deny: readonly string[], pool: RunPool): TrialSpec {
  const r = rng(mix(seed, TRIAL_SALT, nodeNumber(node)));
  const title = titleOf(pool, seed, node, 0, TRIAL_SALT);
  for (const e of shuffle(pool.quires[node.act].trials, r)) {
    const policy = policyById(e.policy);
    if (!policy) continue;
    const all = [...new Set([...policy.deny, ...deny])];
    const it = fitItem(pool.items[e.item], all);
    if (it) return { policy, puzzle: itemPuzzle(it, title), deny: all };
  }
  // nothing frozen fits: a safe fallback under the policy that refuses no keys
  const purse = POLICIES.find((p) => !p.deny.length)!;
  const [it] = fitting(pool, [pool.safe], deny);
  if (!it) throw new Error(`no trial fits ${node.id}`);
  return { policy: purse, puzzle: itemPuzzle(it, title), deny: [...deny] };
}
