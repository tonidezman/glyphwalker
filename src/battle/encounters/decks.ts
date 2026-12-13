/**
 * Act II and Act III decks. A family's duels alternate between its hand-written bank (shuffled, no repeats until
 * the bank is used up) and the enemy's general deck, which forges rounds from the family's own fault operators.
 * The later Act II families' banks also review what came before (interleaving). Echoes, trawls, macro trials and
 * heists have banks of their own; echoes and trials carry key budgets. Each Act III family deals its crafts (see
 * Craft), budgeted; its family deck (the Gauntlet's pools are baked from it) mixes the bank with forged rounds, while
 * an Encounter forges every Act III ghost race (see encounter.ts).
 */
import { shuffle } from '../../core/util';
import type { BugKind } from '../../world/logic';
import { challengeDeck, type Challenge } from '../challenges';
import { TALLY_DUELS } from './act2/crab';
import { DOT_DUELS, ECHOES } from './act2/cricket';
import { TRAWLS } from './act2/eel';
import { HEISTS } from './act2/owl';
import { TRIALS } from './act2/wasp';
import { NORMS } from './act3/automaton';
import { BURROWS } from './act3/mole';
import { SHIFTS } from './act3/shifter';
import { WEBS } from './act3/spider';
import { GLOBS } from './act3/toad';
import { keyLen } from './judge';
import type { BattleRules } from '../../rules';
import type { Craft, CraftType, Echo, Trial } from './types';

/** The hand-written banks a family's duels come from (its own first, then the review banks). */
const DUEL_BANKS: Partial<Record<BugKind, readonly (readonly Challenge[])[]>> = {
  crab: [TALLY_DUELS],
  cricket: [DOT_DUELS],
  eel: [TRAWLS],
  wasp: [TALLY_DUELS, DOT_DUELS],
  owl: [DOT_DUELS, TRAWLS, TALLY_DUELS],
};

/** An endless supply that deals a bank in shuffled order, reshuffling when it runs out. */
export function bankDeck<T>(bank: readonly T[], r: () => number): () => T {
  let queue: T[] = [];
  return () => {
    if (!queue.length) queue = shuffle([...bank], r);
    return queue.pop()!;
  };
}

/**
 * The deck an Act II or Act III family deals duels from, or null for the families of Act I (they use
 * challengeDeck). An Act III family's duels share `crafts`, its craft deck, when given (so a fight never deals the
 * same craft twice before the bank is used up), and come from its general deck every third time.
 */
export function familyDeck(kind: BugKind, warden: boolean, r: () => number, knows?: (key: string) => boolean, crafts?: () => Craft): (() => Challenge) | null {
  const general = () => challengeDeck(kind, warden, r, knows);
  const bank = CRAFT_BANKS[kind];
  if (bank) {
    const own = crafts ?? bankDeck(bank, r);
    const forged = general();
    let k = 0;
    return () => (++k % 3 === 0 ? forged() : craftChallenge(own()));
  }
  const banks = DUEL_BANKS[kind];
  if (!banks) return null;
  const decks = banks.map((b) => bankDeck(b, r));
  const forged = general();
  let n = 0;
  return () => {
    n++;
    return n % 2 === 0 ? forged() : decks[((n - 1) / 2) % decks.length]();
  };
}

/** Each Act III family's crafts, and the kind of round they make. */
export const CRAFT_BANKS: Readonly<Partial<Record<BugKind, readonly Craft[]>>> = { spider: WEBS, mole: BURROWS, shifter: SHIFTS, toad: GLOBS, automaton: NORMS };
export const CRAFT_OF: Readonly<Partial<Record<BugKind, CraftType>>> = { spider: 'web', mole: 'burrow', shifter: 'shift', toad: 'glob', automaton: 'norm' };

/** The craft deck of an Act III family, or null for the other kinds. */
export function craftDeck(kind: BugKind, r: () => number): (() => Craft) | null {
  const bank = CRAFT_BANKS[kind];
  return bank ? bankDeck(bank, r) : null;
}

/** A craft as a challenge (its budget travels in the round plan, its file name with the challenge). */
export const craftChallenge = (c: Craft): Challenge & { file: string } => ({
  kind: 'edit',
  prompt: c.prompt,
  text: c.text,
  cursor: c.cursor,
  target: c.target,
  solution: c.solution,
  ...(c.best ? { best: c.best } : {}),
  id: c.id,
  skills: c.skills,
  file: c.file,
});

/**
 * Spare keys a budget may give over a route of `route` keys and still stop every route in `stopped` (by hand,
 * retyped, a rival from an earlier act) two keys short: the key that solves a round may be the one past its budget,
 * so a route only one over would still win.
 */
const roomUnder = (route: number, stopped: readonly string[]) => Math.min(...stopped.map(keyLen)) - route - 2;

/** The fewest spare keys a craft's budget gives its family's route; a long route gets 15% (see craftBudget). */
export const CRAFT_SLACK = 2;

/**
 * A craft's budget: the family's route and room for a slip, which grows with the route (15%, at least 2) as far as
 * by hand and the rivals still blow it. Doing it by hand does not fit.
 */
export function craftBudget(c: Craft): number {
  const par = keyLen(c.solution);
  return par + Math.min(Math.max(CRAFT_SLACK, Math.ceil(0.15 * par)), roomUnder(par, [c.byHand, ...(c.rivals ?? [])]));
}

/** Medium's spare keys over an echo's and a macro trial's routes (see budgetSlack). */
export const ECHO_SLACK = 4;
export const TRIAL_SLACK = 4;

/**
 * Spare keys an echo's or a macro trial's budget gives, by difficulty (BattleRules.budgetSlack): Medium 4, Easy 6
 * (Medium's and its critical allowance), Hard and Hardcore 2 (they judge against the best line). The budgets below
 * never let it reach a route that retypes.
 */
export function budgetSlack(r: Pick<BattleRules, 'budgetSlack'>): number {
  return r.budgetSlack;
}

/** An echo's budget: one typed change plus dots, and `slack` spare keys. Retyping the change does not fit. */
export function echoBudget(e: Echo, slack = ECHO_SLACK): number {
  const par = keyLen(e.solution);
  return par + Math.min(slack, roomUnder(par, [e.retyped]));
}

/** A macro trial's budget: the longest macro route (record, `@q`, then `@@`), and `slack` spare keys. */
export function trialBudget(t: Trial, slack = TRIAL_SLACK): number {
  const route = Math.max(keyLen(t.solution), keyLen(t.relay));
  return route + Math.min(slack, roomUnder(route, [t.lineByLine]));
}

export const echoDeck = (r: () => number) => bankDeck(ECHOES, r);
export const trialDeck = (r: () => number) => bankDeck(TRIALS, r);
export const heistDeck = (r: () => number) => bankDeck(HEISTS, r);
export const trawlDeck = (r: () => number) => bankDeck(TRAWLS, r);
