/**
 * The pool generator: bakes the Daily Kata's and the Gauntlet's content from the live forge, decks and golf holes
 * into the JSON the modes deal from. Only the tests import it (tests/modes-pools.test.ts writes a missing pool
 * file). A pool file once written is frozen: new content is a new version, never a rewrite of an old one.
 */
import { challengeDeck, EDITS, KEYS_ALL, KEYS_LINE, makeReach, type Challenge, type Tier } from '../../battle/challenges';
import { familyDeck } from '../../battle/encounters';
import { forgeChallenge, type ForgeRequest } from '../../forge';
import { dailyHole } from '../../golf/daily';
import { COURSES, type Hole } from '../../golf/holes';
import { parseKeys, type Pos } from '../../vim';
import type { BugKind } from '../../world/logic';
import { BLOT_IDS, BLOTS, GLOSS_IDS } from '../gauntlet/boons';
import { encodeAct, generateAct, QUIRES } from '../gauntlet/map';
import { POLICIES } from '../gauntlet/trials';
import { isoDay } from '../shared/day';
import { pressesDenied, solves } from '../shared/puzzle';
import { fingerprint, mix, rng, salt, shuffle } from '../shared/seed';
import { itemPuzzle } from './items';
import type { DailyDay, DailyPool, PoolItem, QuirePool, RunPool, TrialEntry } from './types';

type Level = NonNullable<ForgeRequest['level']>;

/* ---------- items ---------- */

export function challengeItem(ch: Challenge): PoolItem {
  const id = ch.id ?? `reach:${fingerprint(`${ch.text}|${ch.cursor.row}.${ch.cursor.col}|${ch.goal?.row}.${ch.goal?.col}`)}`;
  return {
    id,
    kind: ch.kind,
    prompt: ch.prompt,
    text: ch.text,
    cursor: { ...ch.cursor },
    ...(ch.target !== undefined ? { target: ch.target } : {}),
    ...(ch.goal ? { goal: { ...ch.goal } } : {}),
    solution: ch.solution,
    ...(ch.best ? { best: ch.best } : {}),
    ...(ch.skills ? { skills: [...ch.skills] } : {}),
    src: ch.kind === 'reach' ? 'reach' : /^forge[:@]/.test(id) ? 'forge' : 'bank',
  };
}

export function holeItem(h: Hole): PoolItem {
  return {
    id: `golf:${h.id}`,
    kind: 'edit',
    prompt: h.blurb,
    text: h.start,
    cursor: { ...(h.cursor ?? { row: 0, col: 0 }) },
    target: h.target,
    solution: h.solution,
    ...(h.best ? { best: h.best } : {}),
    src: 'golf',
    name: h.name,
  };
}

/** Does the item replay: its par solution (and its best, strictly shorter) through the engine, without a bell? */
export function itemSound(it: PoolItem): boolean {
  const p = itemPuzzle(it, 'check');
  if (it.kind === 'edit' && (it.target === undefined || it.target === it.text)) return false;
  if (it.kind === 'reach' && !it.goal) return false;
  if (!solves(p, it.solution)) return false;
  return !it.best || (solves(p, it.best) && parseKeys(it.best).length < parseKeys(it.solution).length);
}

/** The pool's item list: each item verified once, stored once, referred to by index. */
class Items {
  readonly list: PoolItem[] = [];
  private at = new Map<string, number>();

  add(it: PoolItem): number | null {
    const key = `${it.id}\u0000${it.text}\u0000${it.target ?? ''}\u0000${it.solution}\u0000${it.best ?? ''}`;
    const have = this.at.get(key);
    if (have !== undefined) return have;
    if (!itemSound(it)) return null;
    this.list.push(it);
    this.at.set(key, this.list.length - 1);
    return this.list.length - 1;
  }
}

/* ---------- the Daily Kata ---------- */

const DAILY_SEED = salt('daily-kata');
const mod = (a: number, n: number) => ((a % n) + n) % n;

const WARM_TITLES = ['First Light', 'Loose Ink', 'Morning Margin', 'Cold Brush', 'Open Hand', 'Still Water', 'Soft Step', 'Clean Slate', 'Small Hours', 'Grey Dawn', 'Quiet Desk', 'Fresh Nib'];
const MAIN_TITLES = ['The Knot', 'Crooked Line', 'Second Draft', 'Iron Quill', 'Narrow Gate', 'Long Shadow', 'Folded Page', 'Steady Hand', 'Hard Frost', 'Deep Margin', 'Split Seam', 'Old Errata'];

/** A warm-up stays short; a main kata has some meat on it (pars in keys). */
const WARM_MAX_PAR = 8;
const MAIN_MIN_PAR = 6;
const TRIES = 6;
/** The Daily's stretch holes: the first seven courses, as the Daily dealt them before pools were frozen. */
const DAILY_COURSES = 7;
/** Days a daily pool holds before it comes round again: a year of katas. */
export const DAILY_DAYS = 366;

/**
 * A forged edit of the given level: the first of a few seeded tries whose par suits the slot, else the first
 * forged at all. A hand-written bank item stands in if the forge has nothing.
 */
function dailyForged(day: number, slot: number, level: number, tier: Tier, suits: (par: number) => boolean): Challenge {
  let first: Challenge | null = null;
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const ch = forgeChallenge({ seed: mix(day, DAILY_SEED, slot, 2, attempt), level: level as Level });
    if (!ch) continue;
    if (suits(parseKeys(ch.solution).length)) return ch;
    first ??= ch;
  }
  return first ?? EDITS[tier][mix(day, DAILY_SEED, slot, 3) % EDITS[tier].length];
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** The stretch walks every hole once before repeating, and is never the Golf Dojo's daily hole of the same date. */
function dailyStretch(day: number, holes: readonly Hole[]): Hole {
  const n = holes.length;
  let step = 41;
  while (gcd(step, n) !== 1) step++;
  let i = mod(day * step + 29, n);
  if (holes[i].id === dailyHole(isoDay(day)).id) i = (i + 1) % n;
  return holes[i];
}

/**
 * Forge levels of a day's warm-up and main kata. The warm-up is level 1 or 2. Pool 1's main kata was level 3 to 7
 * (Act I and the start of Act II), so an expert finished the day in seconds; from pool 2 it ranges over 3 to 15,
 * every level the forge knows, and Saturdays and Sundays draw from 11 to 15 (selection, ranges, :s, :g, :normal).
 */
export function dailyLevels(version: number, day: number): [warm: number, main: number] {
  const warm = 1 + mod(day, 2);
  if (version < 2) return [warm, 3 + mod(day, 5)];
  // day 0 (1 January 1970) was a Thursday: 0 is a Sunday, 6 a Saturday
  const weekday = mod(day + 4, 7);
  return [warm, weekday === 0 || weekday === 6 ? 11 + mod(day * 3, 5) : 3 + mod(day * 5, 13)];
}

/** `count` days of katas from `from`, exactly as the forge-fed Daily dealt them. */
export function generateDailyPool(version: number, from: number, count: number): DailyPool {
  const items = new Items();
  const holes = COURSES.slice(0, DAILY_COURSES).flatMap((c) => c.holes);
  const need = (i: number | null, what: string): number => {
    if (i === null) throw new Error(`daily pool: ${what} does not replay`);
    return i;
  };
  const days: DailyDay[] = [];
  for (let day = from; day < from + count; day++) {
    const [warm, main] = dailyLevels(version, day);
    const w = need(items.add(challengeItem(dailyForged(day, 0, warm, 'beetle', (par) => par <= WARM_MAX_PAR))), `warm-up ${day}`);
    const m = need(items.add(challengeItem(dailyForged(day, 1, main, 'golem', (par) => par >= MAIN_MIN_PAR))), `main ${day}`);
    const s = need(items.add(holeItem(dailyStretch(day, holes))), `stretch ${day}`);
    const t: [string, string] = [WARM_TITLES[mix(day, DAILY_SEED, 0, 1) % WARM_TITLES.length], MAIN_TITLES[mix(day, DAILY_SEED, 1, 1) % MAIN_TITLES.length]];
    days.push({ w, m, s, lv: [warm, main], t });
  }
  return { kind: 'daily', version, from, items: items.list, days };
}

/* ---------- the Gauntlet ---------- */

/** Layouts kept per quire: 64 each, so a seed picks one of 262,144 maps. */
export const LAYOUTS = 64;
/** Duels kept per enemy per quire, as its own deck dealt them. */
export const DECK_SIZE = 24;
/** Forge level of each quire's generated puzzles and spares (6 brings in Act II's counted commands). */
export const QUIRE_LEVELS: readonly Level[] = [2, 4, 6];
const SPARES = 18;
const EDIT_COUNT = 30;
const REACH_COUNT = 16;
const TRIALS_PER_POLICY = 5;
/** Golf holes a quire's puzzle nodes may set: the early courses first, the later ones in the last quire. */
const HOLE_COURSES: readonly (readonly number[])[] = [[], [0, 1, 2, 3], [3, 4, 5, 6]];
const PUZZLE_TITLES = ['Marginal Note', 'Ink Trap', 'Errata', 'Palimpsest', 'Smudged Rubric', 'Crossed Line', 'Stray Serif', 'Torn Leaf', 'Faded Gloss', 'Bound Wrong'];

const GEN = salt('pool-generator');
/** Every key some blot can deny. */
const DENIABLE = [...new Set(BLOTS.flatMap((b) => b.mods.deny ?? []))];
/** Reach keys no blot denies: these reaches survive any run. */
const ROBUST_REACH = KEYS_ALL.filter((k) => !DENIABLE.includes(k));

const at = (row: number, col: number): Pos => ({ row, col });
const safeEdit = (id: string, prompt: string, text: string, target: string, solution: string): Challenge => ({ kind: 'edit', id: `safe.${id}`, prompt, text, target, cursor: at(0, 0), solution, skills: [] });
const safeReach = (id: string, text: string, cursor: Pos, goal: Pos, solution: string): Challenge => ({ kind: 'reach', id: `safe.${id}`, prompt: 'Strike the weak point! Move the cursor onto it.', text, cursor, goal, solution });

/** The last fallbacks: every command they start is a key no blot denies (see SAFE_KEYS). */
export const SAFE_ITEMS: readonly Challenge[] = [
  safeEdit('stray-line', 'A stray line crept into the list. Delete it.', 'apples\nstray line\npears', 'apples\npears', 'jdd'),
  safeEdit('scribble', 'The last line is scribble. Delete it.', 'north\nsouth\nscribble', 'north\nsouth', 'Gdd'),
  safeEdit('noise', 'Two lines of noise sit on top. Delete both.', 'noise\nnoise\nsignal\nsignal', 'signal\nsignal', 'dj'),
  safeEdit('drafts', 'Everything under the title is an old draft. Delete it.', 'Title\ndraft one\ndraft two', 'Title', 'jdG'),
  safeEdit('gap', 'A blank line splits the verse. Close it.', 'first half\n\nsecond half', 'first half\nsecond half', 'jdd'),
  safeReach('floor', 'alpha\nbeta\ngamma\ndelta', at(0, 0), at(3, 0), 'G'),
  safeReach('ceiling', 'one\ntwo\nthree', at(2, 2), at(0, 0), 'gg'),
  safeReach('column', 'left side\nmiddle\nright side', at(0, 2), at(2, 2), 'jj'),
];

function forgeMany(items: Items, want: number, seedOf: (i: number) => number, req: Omit<ForgeRequest, 'seed'>, ok: (it: PoolItem) => boolean = () => true): number[] {
  const out: number[] = [];
  for (let t = 0; out.length < want && t < want * 6; t++) {
    const ch = forgeChallenge({ ...req, seed: seedOf(t) });
    if (!ch) continue;
    const it = challengeItem(ch);
    if (!ok(it)) continue;
    const i = items.add(it);
    if (i !== null && !out.includes(i)) out.push(i);
  }
  return out;
}

function quirePool(items: Items, act: number): QuirePool {
  const q = QUIRES[act];
  const level = QUIRE_LEVELS[act];
  const r = rng(mix(GEN, act));

  const layouts = new Set<string>();
  for (let i = 0; layouts.size < LAYOUTS && i < LAYOUTS * 20; i++) layouts.add(encodeAct(generateAct(rng(mix(GEN, act, 1, i)), act)));

  const decks: Partial<Record<BugKind, number[]>> = {};
  [...new Set([...q.fights, ...q.elites])].forEach((kind, k) => {
    const dr = rng(mix(GEN, act, 2, k));
    const deal = familyDeck(kind, false, dr) ?? challengeDeck(kind, false, dr);
    const ids: number[] = [];
    for (let t = 0; ids.length < DECK_SIZE && t < DECK_SIZE * 4; t++) {
      const i = items.add(challengeItem(deal()));
      if (i !== null && !ids.includes(i)) ids.push(i);
    }
    decks[kind] = ids;
  });

  // spares: each forged around the keys of one to three blots at once
  const denying = BLOTS.filter((b) => b.mods.deny?.length);
  const spare: number[] = [];
  for (let t = 0; spare.length < SPARES && t < SPARES * 8; t++) {
    const deny = [...new Set(shuffle(denying, r).slice(0, 1 + Math.floor(r() * 3)).flatMap((b) => b.mods.deny ?? []))];
    const [i] = forgeMany(items, 1, (u) => mix(GEN, act, 3, t, u), { level, deny }, (it) => !pressesDenied(it, it.solution, deny));
    if (i !== undefined && !spare.includes(i)) spare.push(i);
  }

  const edits = forgeMany(items, EDIT_COUNT, (t) => mix(GEN, act, 4, t), { level });

  const reaches: number[] = [];
  for (let t = 0; reaches.length < REACH_COUNT && t < REACH_COUNT * 6; t++) {
    const robust = t % 2 === 1;
    const ch = makeReach(robust ? ROBUST_REACH : KEYS_LINE, r);
    const it = challengeItem(ch);
    if (robust && pressesDenied(it, it.solution, DENIABLE)) continue;
    const i = items.add(it);
    if (i !== null && !reaches.includes(i)) reaches.push(i);
  }

  const holes = HOLE_COURSES[act].flatMap((c) => COURSES[c]?.holes ?? []).flatMap((h) => items.add(holeItem(h)) ?? []);

  const trials: TrialEntry[] = [];
  POLICIES.forEach((policy, p) => {
    const fits = (it: PoolItem) => !pressesDenied(it, it.solution, policy.deny);
    const forged = forgeMany(items, TRIALS_PER_POLICY, (t) => mix(GEN, act, 5, p, t), { level, ...(policy.deny.length ? { deny: policy.deny } : {}) }, fits);
    const golf = shuffle(
      holes.filter((i) => fits(items.list[i])),
      r,
    ).slice(0, 2);
    for (const item of [...forged, ...golf]) trials.push({ policy: policy.id, item });
  });

  return { layouts: [...layouts], decks, spare, edits, reaches, holes, trials };
}

export function generateRunPool(version: number): RunPool {
  const items = new Items();
  const quires = QUIRES.map((_, act) => quirePool(items, act));
  const safe = SAFE_ITEMS.map((ch) => {
    const i = items.add(challengeItem(ch));
    if (i === null) throw new Error(`safe item ${ch.id} does not replay`);
    return i;
  });
  return { kind: 'run', version, glosses: [...GLOSS_IDS], blots: [...BLOT_IDS], titles: [...PUZZLE_TITLES], items: items.list, quires, safe };
}

/** A pool as the JSON file holds it: one day, quire or item per line, so diffs and reviews stay readable. */
export function poolJson(pool: DailyPool | RunPool): string {
  const lines = (xs: readonly unknown[]) => `[\n${xs.map((x) => JSON.stringify(x)).join(',\n')}\n]`;
  if (pool.kind === 'daily') {
    const { items, days, ...head } = pool;
    return `${JSON.stringify(head).slice(0, -1)},"days":${lines(days)},"items":${lines(items)}}\n`;
  }
  const { items, quires, ...head } = pool;
  return `${JSON.stringify(head).slice(0, -1)},"quires":${lines(quires)},"items":${lines(items)}}\n`;
}
