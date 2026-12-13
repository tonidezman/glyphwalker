/**
 * The Daily Kata: the same three puzzles for everyone on a UTC day: a forged warm-up, a forged main kata of a
 * higher level, and a golf hole as the stretch. They come from a frozen daily pool (pools/daily-v<N>.json),
 * so a day's trio is the same wherever and whenever it is played, whatever later happens to the forge.
 */
import { exNames } from '../../learn/cmdline';
import { parseCommands, skillsOf, type Command } from '../../learn/parse';
import { skillById } from '../../learn/skills';
import { loadDailyPool } from '../pools';
import { itemPuzzle } from '../pools/items';
import { mix, rng } from '../shared/seed';
import { parseKeys } from '../../vim/keys';
import type { DailyPool, PoolItem } from '../pools/types';
import { DAY_MS } from '../shared/day';
import type { Puzzle } from '../shared/puzzle';

export { DAY_MS, isoDay, utcDay } from '../shared/day';

/** Kata #1 was set on 1 December 2026 (UTC). */
export const FIRST_DAY = Date.UTC(2026, 11, 1) / DAY_MS;
export const SLOTS = ['warm-up', 'main', 'stretch'] as const;

/**
 * Each daily pool and the first day it sets. A new version starts on a later day and never on a day already
 * played, so every past day keeps the trio it had.
 */
export const DAILY_POOLS: readonly { version: number; from: number }[] = [
  { version: 1, from: FIRST_DAY },
  // main katas from every forge level, weekends from the Undertext's (see dailyLevels in pools/generate.ts)
  { version: 2, from: Date.UTC(2027, 0, 1) / DAY_MS },
];

export interface DailyKata {
  day: number;
  no: number;
  /** The pool version the trio comes from (stamped on the share line). */
  pool: number;
  /** Warm-up, main, stretch. */
  puzzles: Puzzle[];
  /** The forge levels of the warm-up and the main kata. */
  levels: [number, number];
}

export const kataNumber = (day: number): number => day - FIRST_DAY + 1;

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** The pool version that sets a day's katas. */
export function poolVersionOn(day: number): number {
  let v = DAILY_POOLS[0].version;
  for (const p of DAILY_POOLS) if (day >= p.from) v = p.version;
  return v;
}

/** The pool's entry for a day: its days in order from its first, round again once they run out. */
const dayOf = (day: number, pool: DailyPool) => pool.days[mod(day - pool.from, pool.days.length)];

/** A day's trio: the pool's days in order from its first, round again once they run out. */
export function dailyKata(day: number, pool: DailyPool): DailyKata {
  const d = dayOf(day, pool);
  return {
    day,
    no: kataNumber(day),
    pool: pool.version,
    puzzles: [itemPuzzle(pool.items[d.w], d.t[0]), itemPuzzle(pool.items[d.m], d.t[1]), itemPuzzle(pool.items[d.s], 'Stretch')],
    levels: [d.lv[0], d.lv[1]],
  };
}

/** A day's trio, loading its pool first. */
export async function loadKata(day: number): Promise<DailyKata> {
  return dailyKata(day, await loadDailyPool(poolVersionOn(day)));
}

/**
 * A command a kata's par line uses, as typed there (`E`, `ci"`, `:g`), shown on the card before the attempt, with
 * the skills it stands for (the hub marks a chip whose skills the player has not used yet).
 */
export interface KataNeed {
  /** The command's first skill. */
  id: string;
  ids: string[];
  keys: string;
  name: string;
}

/** Chips a card shows at most; home-row steps go without saying. */
const NEEDS_SHOWN = 5;

/** Every skill a par line uses, home-row steps aside. */
const needIds = (solution: string) => skillsOf(solution).filter((id) => id !== 'mo.hjkl');

/** Keys whose next key is their argument; f F t T r take any character, so their chip shows them bare. */
const TAKES_ARG = new Set(['f', 'F', 't', 'T', 'r', 'm', "'", '`', 'q', '@', '"']);
const ANY_CHAR = new Set(['f', 'F', 't', 'T', 'r']);

/** A Normal-mode command as a chip: its own keys (no typed text), counts dropped (`c3w` reads `cw`, `3.` reads `.`). */
function normalChip(c: Command): string {
  const keys = c.keys.slice(0, c.stem);
  const out: string[] = [];
  let counting = false;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (TAKES_ARG.has(k) && i + 1 < keys.length) {
      out.push(ANY_CHAR.has(k) ? k : k + keys[i + 1]);
      i++;
      counting = false;
    } else if (/^[1-9]$/.test(k) || (k === '0' && counting)) counting = true;
    else {
      counting = false;
      out.push(k);
    }
  }
  const chip = out.join('');
  // a counted home-row step still needs its count: keep it as typed
  return /^[hjkl]$/.test(chip) && c.skills.some((id) => id !== 'mo.hjkl') ? keys.join('') : chip;
}

/** Skills each ex command owns, by the name it stands for; the first command of a line keeps the rest (ranges, patterns). */
const EX_OWNS: Record<string, readonly string[]> = {
  s: ['ex.sub', 'ex.sub-special', 'ex.sub-flags', 'ex.sub-repeat'],
  '&': ['ex.sub-repeat'],
  '&&': ['ex.sub-repeat'],
  '~': ['ex.sub-repeat'],
  g: ['ex.global', 'ex.global-cmd'],
  v: ['ex.global', 'ex.global-cmd'],
  d: ['ex.lines'],
  y: ['ex.lines'],
  pu: ['ex.lines'],
  m: ['ex.move-copy'],
  t: ['ex.move-copy', 'put.dup'],
  j: ['ex.join-shift'],
  '>': ['ex.join-shift'],
  '<': ['ex.join-shift'],
  sort: ['ex.sort'],
  norm: ['ex.normal', 'mac.parallel'],
};

/** A command line as chips, one per ex command it runs: `:g/buy/t$` gives `:g` and `:t`. */
function exChips(c: Command, skills: readonly string[]): { keys: string; ids: string[] }[] {
  const src = c.keys.slice(1, c.keys[c.keys.length - 1] === '<CR>' ? -1 : undefined).join('');
  const names = exNames(src);
  if (!names.length) return [];
  const later = new Set(names.slice(1).flatMap((n) => EX_OWNS[n.name] ?? []));
  return names.map((n, i) => ({
    keys: `:${n.typed}`,
    ids: i === 0 ? skills.filter((id) => !later.has(id) || (EX_OWNS[n.name] ?? []).includes(id)) : skills.filter((id) => (EX_OWNS[n.name] ?? []).includes(id)),
  }));
}

/**
 * What a kata asks for, read from its par line's own commands: only the first attempt counts, so a learner sees
 * before starting which keys it needs (and the hub marks the ones they have not used yet). Each chip is a command
 * the par line types (`:g/buy/t$` needs `:g` and `:t`), never a stand-in example.
 */
export function kataNeeds(p: Pick<Puzzle, 'solution'>): KataNeed[] {
  const chips = new Map<string, Set<string>>();
  for (const c of parseCommands(p.solution)) {
    const skills = c.skills.filter((id) => id !== 'mo.hjkl');
    if (!skills.length) continue;
    const parts = c.kind === 'ex' && c.keys[0] === ':' ? exChips(c, skills) : [{ keys: normalChip(c), ids: skills }];
    for (const part of parts) {
      if (!part.keys) continue;
      const ids = chips.get(part.keys) ?? new Set<string>();
      for (const id of part.ids) ids.add(id);
      chips.set(part.keys, ids);
    }
  }
  return [...chips]
    .slice(0, NEEDS_SHOWN)
    .map(([keys, set]) => {
      const ids = [...set];
      const k = skillById(ids[0] ?? '');
      return { id: ids[0] ?? '', ids, keys, name: k?.name ?? keys };
    });
}

/** Titles of a learner's trio, warm-up to stretch. */
const LEARNER_TITLES = ['First Brush', 'Second Brush', 'Third Brush'] as const;

/**
 * A learner's trio for a day: three puzzles from the day's pool whose par lines need only skills the player has
 * met (`knows`, read from the ledger), shuffled by the day and played easiest first. It is practice beside the
 * Daily proper, which stays the same for everyone; null when the pool holds fewer than three such puzzles. The
 * day's own katas are never among them: the trio is offered before the one attempt that counts, and its cards
 * show each par solution.
 */
export function learnerTrio(day: number, pool: DailyPool, knows: (skill: string) => boolean): Puzzle[] | null {
  const par = (solution: string) => parseKeys(solution).length;
  const d = dayOf(day, pool);
  const own = [d.w, d.m, d.s].map((i) => pool.items[i]);
  const isOwn = (it: PoolItem) => own.some((o) => o.id === it.id || (o.text === it.text && o.target === it.target && o.solution === it.solution));
  const fits = pool.items.filter((it) => par(it.solution) > 1 && needIds(it.solution).every(knows) && !isOwn(it));
  if (fits.length < 3) return null;
  const r = rng(mix(day, 0x1ea7));
  const picked: typeof fits = [];
  const left = [...fits];
  while (picked.length < 3) picked.push(...left.splice(Math.floor(r() * left.length), 1));
  return picked.sort((a, b) => par(a.solution) - par(b.solution)).map((it, i) => itemPuzzle(it, LEARNER_TITLES[i]));
}
