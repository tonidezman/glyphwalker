/**
 * A Gauntlet run as plain data and pure steps: enter a node, resolve it (a fight's BattleResult, a puzzle node's
 * results, a trial, a rest choice, the stationer's shelf, the anvil), take a reward. The scene only shows the
 * state and plays the nodes, so a run replays identically from its seed, its pool and the same choices.
 *
 * The state is saved at every step. A fight or a kata in progress is marked `live`, so a reload is never a free
 * retry: `settle` counts a fight left that way as lost and a kata as given up.
 */
import type { BattleResult } from '../../battle/scene';
import { perfects } from '../../core/util';
import type { Difficulty, Rules } from '../../rules';
import type { RunPool } from '../pools/types';
import type { PuzzleResult } from '../shared/puzzle';
import { mix, salt } from '../shared/seed';
import { BOONS, blotOffer, canHold, canTemper, combineMods, glossCount, glossOffer, MAX_GLOSSES, scoreMultiplier, TEMPER, temper } from './boons';
import { hollowDeck, nodeNumber } from './content';
import { nodeById, QUIRES, type NodeKind, type RunMap, type RunNode } from './map';

export interface Reward {
  /** Glosses to choose from, and the blot that may be taken instead (null when none is offered). */
  glosses: string[];
  blot: string | null;
  /** The margin is full: a gloss taken replaces one held, and the reward may be passed. */
  swap?: boolean;
}

export interface Tally {
  /** Plain fights and elites won, and their battle scores. */
  fights: number;
  elites: number;
  fightScore: number;
  bosses: number;
  /** Battle scores of the bosses, and the bonus each one is worth. */
  bossScore: number;
  bossBonus: number;
  puzzles: number;
  solved: number;
  atPar: number;
  puzzleScore: number;
  /** Trials faced, passed (solved at par or under) and their points. */
  trials: number;
  passed: number;
  trialScore: number;
  /** Score spent at the stationer's. */
  spent: number;
  crits: number;
  keys: number;
}

export type Outcome = 'running' | 'won' | 'lost' | 'fled';

/** A fight or a kata being played right now. Only a reload or a closed tab can leave one behind. */
export type Live = { kind: 'fight'; node: string } | { kind: 'kata'; node: string; at: number; id: string; par: number };

/** A kata's result as the run keeps it (without the key log). */
export type Played = Pick<PuzzleResult, 'id' | 'solved' | 'keys' | 'par' | 'ms'>;

/** A stationer's ware: a gloss (perhaps tempered) or a mended heart. */
export interface Ware {
  id: string;
  price: number;
  sold: boolean;
}

export interface RunState {
  v: 2;
  /** The frozen pool the run is dealt from (its code names it). */
  pool: number;
  seed: number;
  /** The week number when this is the Gauntlet of the week (its best is kept apart). */
  week: number | null;
  difficulty: Difficulty;
  /** The quire being played (0-2). */
  act: number;
  /** Node ids entered, in order, across the quires. */
  path: string[];
  /** The node entered but not finished: a fight or kata still to play, a rest, a shop or an anvil still open. */
  open: string | null;
  /** A reward still to choose. */
  reward: Reward | null;
  hp: number;
  maxHp: number;
  /** Gloss and blot ids held, in the order taken (`<id>+` once tempered). */
  boons: string[];
  /** Offers made so far (seeds the next one). */
  offers: number;
  tally: Tally;
  outcome: Outcome;
  live: Live | null;
  /** Results so far at the open puzzle or trial node, in order (kept across a reload). */
  done: Played[];
  /** The open stationer's shelf. */
  wares: Ware[] | null;
  /**
   * The fraction of a half-heart a damage gloss left owed after the last fight (BattleResult.owed): the next fight
   * starts from it, so Thick Vellum halves a run's timeouts instead of rounding each fight's first one away.
   * Absent when nothing is owed (and in runs saved before it was kept).
   */
  owed?: number;
}

/** Everything a step may need besides the state: the run's map and pool, and the rules of its difficulty. */
export interface RunCtx {
  map: RunMap;
  pool: RunPool;
  rules: Rules;
}

const EMPTY_TALLY: Tally = { fights: 0, elites: 0, fightScore: 0, bosses: 0, bossScore: 0, bossBonus: 0, puzzles: 0, solved: 0, atPar: 0, puzzleScore: 0, trials: 0, passed: 0, trialScore: 0, spent: 0, crits: 0, keys: 0 };

/**
 * Hearts follow the Arena's rules: its starting hearts, its heal after a won fight, twice that at a rest or after a
 * boss. A quire boss always gives back at least two half-hearts, so a mode that never heals (Hardcore) still
 * recovers a little between quires instead of carrying six half-hearts through some sixty rounds.
 */
export function heals(r: Rules) {
  return { start: r.arena.hearts * 2, fight: r.arena.healPerWave, rest: r.arena.healPerWave * 2, boss: Math.max(2, r.arena.healPerWave * 2) };
}

export function newRun(seed: number, r: Rules, pool: number, week: number | null = null): RunState {
  const hp = heals(r).start;
  return { v: 2, pool, seed, week, difficulty: r.difficulty, act: 0, path: [], open: null, reward: null, hp, maxHp: hp, boons: [], offers: 0, tally: { ...EMPTY_TALLY }, outcome: 'running', live: null, done: [], wares: null };
}

/** The last node entered in the current quire. */
export function lastNode(s: RunState, map: RunMap): RunNode | null {
  const id = [...s.path].reverse().find((p) => p.startsWith(`${s.act}.`));
  return id ? (nodeById(map, id) ?? null) : null;
}

/** Nodes the player may enter next (none while something is open or owed). */
export function choices(s: RunState, map: RunMap): RunNode[] {
  if (s.outcome !== 'running' || s.open || s.reward) return [];
  const last = lastNode(s, map);
  if (!last) return map.acts[s.act].rows[0];
  return last.next.flatMap((id) => nodeById(map, id) ?? []);
}

export function enter(s: RunState, ctx: RunCtx, id: string): RunState {
  const node = choices(s, ctx.map).find((n) => n.id === id);
  if (!node) throw new Error(`cannot enter ${id} now`);
  const next: RunState = { ...s, path: [...s.path, id], open: id, done: [] };
  return node.kind === 'shop' ? { ...next, wares: shelf(next, ctx, node) } : next;
}

export function openNode(s: RunState, map: RunMap, kinds: readonly NodeKind[]): RunNode {
  const n = s.open ? nodeById(map, s.open) : undefined;
  if (!n || !kinds.includes(n.kind)) throw new Error(`no open ${kinds.join('/')} node`);
  return n;
}

/** Where a run stands on its map: a quire and a row (-1 before the quire's first). */
type Spot = Pick<RunNode, 'act' | 'row'>;

/**
 * Could the rest of the run stand this blot? Not when the keys it denies would leave a fight still ahead (a plain
 * fight or an elite in a later row or quire) with fewer than half of its family's own deck: those rounds would be
 * stand-ins, and the blot a near-free multiplier (no Mute Dot while crickets are still to come).
 */
export function blotStands(s: Pick<RunState, 'boons'>, ctx: Pick<RunCtx, 'map' | 'pool'>, id: string, from: Spot): boolean {
  const own = BOONS.get(id)?.mods.deny ?? [];
  if (!own.length) return true;
  const deny = [...new Set([...(combineMods(s.boons).deny ?? []), ...own])];
  const ahead = (n: RunNode) => n.act > from.act || (n.act === from.act && n.row > from.row);
  const fights = new Map<string, RunNode>();
  for (const a of ctx.map.acts) for (const n of a.rows.flat()) if ((n.kind === 'fight' || n.kind === 'elite') && n.enemy && ahead(n)) fights.set(`${n.act} ${n.enemy}`, n);
  return ![...fights.values()].some((n) => hollowDeck(ctx.pool, n.act, n.enemy!, deny));
}

/**
 * Offer a reward and number it (a run with nothing left to offer gets none). Tempered offers come from elites. A
 * full margin turns the glosses into swaps; a blot comes only after a fight, and only one the run could stand.
 */
function offer(s: RunState, ctx: RunCtx, blotFrom: Spot | null, tempered = false): Pick<RunState, 'reward' | 'offers'> {
  const swap = glossCount(s.boons) >= MAX_GLOSSES;
  const glosses = glossOffer(s.seed, s.offers, s.boons, ctx.pool.glosses, 3, tempered, swap);
  const blot = blotFrom ? blotOffer(s.seed, s.offers, s.boons, ctx.pool.blots, (id) => blotStands(s, ctx, id, blotFrom)) : null;
  return { reward: glosses.length || blot ? { glosses, blot, ...(swap && glosses.length ? { swap: true } : {}) } : null, offers: s.offers + 1 };
}

const closed = (s: RunState): RunState => ({ ...s, open: null, live: null, done: [], wares: null });

/* ---------- fights ---------- */

export const BOSS_BONUS = 250;

export type FightOutcome = Pick<BattleResult, 'outcome' | 'hp' | 'crits' | 'keys' | 'score'> & Partial<Pick<BattleResult, 'owed'>>;

/** What a run owes into its next fight (RunState.owed), read defensively: a damaged save may hold anything. */
export function owedOf(s: Pick<RunState, 'owed'>): number {
  const o: unknown = s.owed;
  return typeof o === 'number' && Number.isFinite(o) && o > 0 ? Math.min(o, 1) : 0;
}

/** The run with `owed` kept, or dropped when nothing is owed. */
function withOwed(s: RunState, owed: number): RunState {
  const { owed: _was, ...rest } = s;
  return owed > 0 ? { ...rest, owed } : rest;
}

/** The fight at the open node begins: from here a reload counts it as lost. */
export function beginFight(s: RunState, map: RunMap): RunState {
  const node = openNode(s, map, ['fight', 'elite', 'boss']);
  return { ...s, live: { kind: 'fight', node: node.id } };
}

export function resolveFight(s: RunState, ctx: RunCtx, res: FightOutcome): RunState {
  const node = openNode(s, ctx.map, ['fight', 'elite', 'boss']);
  const r = ctx.rules;
  const boss = node.kind === 'boss';
  // the rounds solved before a fall still score
  const tally = {
    ...s.tally,
    crits: s.tally.crits + res.crits,
    keys: s.tally.keys + res.keys,
    fightScore: s.tally.fightScore + (boss ? 0 : res.score),
    bossScore: s.tally.bossScore + (boss ? res.score : 0),
  };
  if (res.outcome !== 'win') return { ...closed(s), hp: Math.max(0, res.hp), tally, outcome: res.outcome === 'flee' ? 'fled' : 'lost' };
  const h = heals(r);
  if (boss) {
    tally.bosses++;
    tally.bossBonus += Math.round(BOSS_BONUS * (node.act + 1) * r.arena.scoreScale * scoreMultiplier(s.boons));
  } else {
    tally.fights++;
    if (node.kind === 'elite') tally.elites++;
  }
  const hp = Math.min(s.maxHp, Math.max(1, res.hp) + (boss ? h.boss : h.fight));
  // a damage gloss's leftover fraction goes on into the next fight (see hurtScale)
  const next: RunState = withOwed({ ...closed(s), hp, tally }, res.owed ?? owedOf(s));
  if (boss && node.act === QUIRES.length - 1) return { ...next, outcome: 'won' };
  // an elite's spoils come tempered
  return { ...next, act: boss ? node.act + 1 : s.act, ...offer(next, ctx, boss ? { act: node.act + 1, row: -1 } : node, node.kind === 'elite') };
}

/* ---------- puzzles and trials ---------- */

/** Points for one puzzle: 150 at par, more under it, less over it (never under 40 for a solve). */
export function puzzlePoints(p: Pick<PuzzleResult, 'solved' | 'keys' | 'par'>): number {
  if (!p.solved) return 0;
  // a count can never go below nothing, whatever a result says (an older save, a miscounted free key)
  const keys = Math.max(0, p.keys);
  return keys <= p.par ? 150 + 20 * (p.par - keys) : Math.max(40, 150 - 15 * (keys - p.par));
}

/** Katas at the open node: two at a puzzle node, one at a trial. */
export const katasAt = (kind: NodeKind): number => (kind === 'trial' ? 1 : 2);

/** A kata's clock starts: from here a reload counts it as given up. */
export function beginKata(s: RunState, map: RunMap, at: number, p: { id: string; par: number }): RunState {
  const node = openNode(s, map, ['puzzle', 'trial']);
  return { ...s, live: { kind: 'kata', node: node.id, at, id: p.id, par: p.par } };
}

/** A kata ended (solved or given up): its result is kept with the node. */
export function keepKata(s: RunState, map: RunMap, at: number, r: Played): RunState {
  openNode(s, map, ['puzzle', 'trial']);
  const done = [...s.done.slice(0, at), { id: r.id, solved: r.solved, keys: Math.max(0, r.keys), par: r.par, ms: r.ms }];
  return { ...s, live: null, done };
}

/** A puzzle node is over. Puzzles without a result count as given up. A clean node earns a gloss. */
export function resolvePuzzles(s: RunState, ctx: RunCtx, results: readonly Played[], total: number): RunState {
  openNode(s, ctx.map, ['puzzle']);
  const scale = ctx.rules.arena.scoreScale * scoreMultiplier(s.boons);
  const solved = results.filter((x) => x.solved);
  const atPar = solved.filter((x) => x.keys <= x.par);
  const tally = {
    ...s.tally,
    puzzles: s.tally.puzzles + total,
    solved: s.tally.solved + solved.length,
    atPar: s.tally.atPar + atPar.length,
    puzzleScore: s.tally.puzzleScore + Math.round(results.reduce((a, x) => a + puzzlePoints(x), 0) * scale),
    keys: s.tally.keys + results.reduce((a, x) => a + x.keys, 0),
  };
  const next: RunState = { ...closed(s), tally };
  return results.length === total && atPar.length === total ? { ...next, ...offer(next, ctx, null) } : next;
}

/** A trial is over: a solve scores double, and a solve at par or under earns a gloss. */
export function resolveTrial(s: RunState, ctx: RunCtx, r: Played): RunState {
  openNode(s, ctx.map, ['trial']);
  const scale = ctx.rules.arena.scoreScale * scoreMultiplier(s.boons);
  const passed = r.solved && r.keys <= r.par;
  const tally = {
    ...s.tally,
    trials: s.tally.trials + 1,
    passed: s.tally.passed + (passed ? 1 : 0),
    trialScore: s.tally.trialScore + Math.round(2 * puzzlePoints(r) * scale),
    keys: s.tally.keys + r.keys,
  };
  const next: RunState = { ...closed(s), tally };
  return passed ? { ...next, ...offer(next, ctx, null) } : next;
}

/**
 * The katas at the open node have ended or the player left: once every kata has a result the node resolves;
 * otherwise it stays open and resumes at the first kata without one.
 */
export function closeKatas(s: RunState, ctx: RunCtx): RunState {
  const node = openNode(s, ctx.map, ['puzzle', 'trial']);
  const total = katasAt(node.kind);
  const next = { ...s, live: null };
  if (s.done.length < total) return next;
  return node.kind === 'trial' ? resolveTrial(next, ctx, s.done[0]) : resolvePuzzles(next, ctx, s.done, total);
}

/* ---------- rests, the stationer and the anvil ---------- */

/** The rest card chosen first: Study when resting would heal nothing (Hardcore, or a hero already whole). */
export const restDefault = (s: Pick<RunState, 'hp' | 'maxHp'>, r: Rules): 0 | 1 => (heals(r).rest === 0 || s.hp >= s.maxHp ? 1 : 0);

/** At a rest: recover hearts, or study a gloss instead. */
export function rest(s: RunState, ctx: RunCtx, choice: 'heal' | 'study'): RunState {
  openNode(s, ctx.map, ['rest']);
  const next = closed(s);
  if (choice === 'heal') return { ...next, hp: Math.min(s.maxHp, s.hp + heals(ctx.rules).rest) };
  return { ...next, ...offer(next, ctx, null) };
}

/** A gloss costs this much score at the stationer's, by quire (before the mode's score scale). */
export const GLOSS_PRICE = [300, 400, 500];
/** A tempered gloss costs half again as much. */
export const TEMPERED_MARKUP = 1.5;
/** One heart mended, by quire. */
export const MEND_PRICE = [200, 250, 300];
export const MEND = 'mend';
/** Half-hearts a mend restores. */
export const MEND_HALVES = 2;

const SHOP_SALT = salt('gauntlet-shop');

/** The shelf: three glosses (the last one tempered when it can be), and a mended heart where the mode heals. */
function shelf(s: RunState, ctx: RunCtx, node: RunNode): Ware[] {
  const scale = ctx.rules.arena.scoreScale;
  // a full margin still sees the shelf (cannotBuy says why nothing on it fits)
  const ids = glossOffer(s.seed, mix(SHOP_SALT, nodeNumber(node)), s.boons, ctx.pool.glosses, 3, false, glossCount(s.boons) >= MAX_GLOSSES);
  const wares: Ware[] = ids.map((id, i) => {
    const up = BOONS.get(id + TEMPER);
    const hot = i === ids.length - 1 && !!up && canHold(up, s.boons);
    return { id: hot ? id + TEMPER : id, price: Math.round(GLOSS_PRICE[node.act] * scale * (hot ? TEMPERED_MARKUP : 1)), sold: false };
  });
  if (heals(ctx.rules).rest > 0) wares.push({ id: MEND, price: Math.round(MEND_PRICE[node.act] * scale), sold: false });
  return wares;
}

/** Why a ware cannot be bought now, or null. */
export function cannotBuy(s: RunState, w: Ware): string | null {
  if (w.sold) return 'Already bought.';
  if (provisional(s) < w.price) return `It costs ${w.price}; the run has ${provisional(s)}.`;
  if (w.id === MEND) return s.hp >= s.maxHp ? 'You are already whole.' : null;
  const b = BOONS.get(w.id);
  if (b?.kind === 'gloss' && glossCount(s.boons) >= MAX_GLOSSES && canHold(b, s.boons, true)) return `Your margins hold ${MAX_GLOSSES} glosses at most.`;
  return b && canHold(b, s.boons) ? null : 'It would clash with what you hold.';
}

export function buy(s: RunState, ctx: RunCtx, i: number): RunState {
  openNode(s, ctx.map, ['shop']);
  const w = s.wares?.[i];
  const why = w ? cannotBuy(s, w) : 'Nothing there.';
  if (why || !w) throw new Error(why ?? 'nothing there');
  const wares = s.wares!.map((x, j) => (j === i ? { ...x, sold: true } : x));
  const tally = { ...s.tally, spent: s.tally.spent + w.price };
  if (w.id === MEND) return { ...s, wares, tally, hp: Math.min(s.maxHp, s.hp + MEND_HALVES) };
  return { ...s, wares, tally, boons: [...s.boons, w.id] };
}

/** Leave the stationer or the anvil. */
export function leave(s: RunState, ctx: RunCtx): RunState {
  openNode(s, ctx.map, ['shop', 'anvil']);
  return closed(s);
}

/** At the anvil: temper one held gloss into its stronger form. */
export function temperAt(s: RunState, ctx: RunCtx, id: string): RunState {
  openNode(s, ctx.map, ['anvil']);
  if (!canTemper(id, s.boons)) throw new Error(`${id} cannot be tempered`);
  return { ...closed(s), boons: temper(s.boons, id) };
}

/** An anvil with nothing to work on lets the player study a gloss instead. */
export function anvilStudy(s: RunState, ctx: RunCtx): RunState {
  openNode(s, ctx.map, ['anvil']);
  const next = closed(s);
  return { ...next, ...offer(next, ctx, null) };
}

/* ---------- rewards ---------- */

/**
 * `PASS` declines a reward, allowed once no gloss is left to offer (a run is never forced into a blot) and
 * whenever the margin is full (a swap is never forced either).
 */
export const PASS = 'pass';

/** Take a reward. With a full margin a gloss replaces one held, named by `drop`. */
export function takeReward(s: RunState, id: string, drop?: string): RunState {
  const w = s.reward;
  if (w && id === PASS && (!w.glosses.length || w.swap)) return { ...s, reward: null };
  if (!w || !(w.glosses.includes(id) || w.blot === id)) throw new Error(`${id} is not on offer`);
  if (!w.swap || !w.glosses.includes(id)) return { ...s, reward: null, boons: [...s.boons, id] };
  const at = drop === undefined ? -1 : s.boons.indexOf(drop);
  if (at < 0 || BOONS.get(drop!)?.kind !== 'gloss') throw new Error(`a full margin takes ${id} only in place of a held gloss`);
  const kept = [...s.boons.slice(0, at), ...s.boons.slice(at + 1)];
  if (!canHold(BOONS.get(id)!, kept)) throw new Error(`${id} cannot replace ${drop}`);
  return { ...s, reward: null, boons: [...kept, id] };
}

/** Held glosses a full margin could give up for `id`, in the order taken (one entry per id). */
export function swapOptions(s: Pick<RunState, 'boons'>, id: string): string[] {
  const b = BOONS.get(id);
  return [...new Set(s.boons)].filter((h) => {
    if (BOONS.get(h)?.kind !== 'gloss' || !b) return false;
    const at = s.boons.indexOf(h);
    return canHold(b, [...s.boons.slice(0, at), ...s.boons.slice(at + 1)]);
  });
}

/** What the reward screen lists, in order. */
export const rewardOptions = (w: Reward): string[] => [...w.glosses, ...(w.blot ? [w.blot] : []), ...(w.glosses.length && !w.swap ? [] : [PASS])];

/** The run is given up from the lobby (a new run started over it). */
export const abandon = (s: RunState): RunState => ({ ...closed(s), reward: null, outcome: 'fled' });

/**
 * A run loaded after a reload: a fight that was live counts as lost (the run is over), a kata that was live
 * counts as given up (the node resumes at the next kata). The note says what happened.
 */
export function settle(s: RunState): { run: RunState; note: string | null } {
  const live = s.live;
  if (!live || s.outcome !== 'running') return { run: s, note: null };
  if (live.kind === 'fight') {
    return { run: { ...closed(s), hp: 0, outcome: 'lost' }, note: 'The page closed in the middle of a fight, so the fight counts as lost.' };
  }
  const done = s.done.length > live.at ? s.done : [...s.done.slice(0, live.at), { id: live.id, solved: false, keys: 0, par: live.par, ms: 0 }];
  return { run: { ...s, live: null, done }, note: `The page closed in the middle of kata ${live.at + 1}, so it counts as given up.` };
}

/* ---------- the score ---------- */

export interface ScoreLine {
  label: string;
  detail: string;
  points: number;
}

export function provisional(s: RunState): number {
  const t = s.tally;
  return t.fightScore + t.bossScore + t.bossBonus + t.puzzleScore + t.trialScore - t.spent;
}

/**
 * The final score with its breakdown. Hearts left and the clearing bonus count only for a won run, and a run that
 * ends early (fallen, or left) banks half of what it scored: on one life, surviving is most of the game.
 */
export function breakdown(s: RunState, r: Rules): { lines: ScoreLine[]; total: number } {
  const t = s.tally;
  const scale = r.arena.scoreScale * scoreMultiplier(s.boons);
  const lines: ScoreLine[] = [
    { label: 'Fights', detail: `${t.fights} won${t.elites ? `, ${t.elites} elite` : ''} · ${t.crits} ${perfects(t.crits)}`, points: t.fightScore },
    { label: 'Bosses', detail: `${t.bosses} of ${QUIRES.length}`, points: t.bossScore + t.bossBonus },
    { label: 'Puzzles', detail: `${t.solved} of ${t.puzzles} solved · ${t.atPar} at par`, points: t.puzzleScore },
  ];
  if (t.trials) lines.push({ label: 'Trials', detail: `${t.passed} of ${t.trials} passed`, points: t.trialScore });
  if (t.spent) lines.push({ label: 'Stationer', detail: 'spent on glosses and mending', points: -t.spent });
  if (s.outcome === 'won') {
    lines.push({ label: 'Hearts left', detail: `${s.hp / 2} × 50`, points: Math.round(s.hp * 25 * scale) });
    lines.push({ label: 'Gauntlet cleared', detail: 'all three quires', points: Math.round(1000 * scale) });
  }
  const sum = lines.reduce((a, l) => a + l.points, 0);
  if (s.outcome !== 'won' && sum > 0) lines.push({ label: s.outcome === 'lost' ? 'Fallen' : 'Left early', detail: 'a run that ends early banks half', points: Math.floor(sum / 2) - sum });
  return { lines, total: lines.reduce((a, l) => a + l.points, 0) };
}

export const ROMAN = ['I', 'II', 'III'];

/** How far a run got, for the history: "Quire II", or "cleared". */
export function reached(s: Pick<RunState, 'outcome' | 'act'>): string {
  return s.outcome === 'won' ? 'cleared' : `Quire ${ROMAN[s.act] ?? s.act + 1}`;
}
