/**
 * What the overworld costs you, by difficulty: hazard damage, defeat and wake-up, shrine rest,
 * roaming-bug pace, and the region snapshot Hardcore rewinds to. Pure functions over plain data,
 * so every mode's rules can be unit-tested without a canvas.
 */
import type { WorldRules } from '../rules';
import type { SaveData } from '../core/save';
import type { MarkBook } from './jumps';
import { cellAt, entAt, standable, type GameMap, type Why } from './logic';
import type { ScriptBook } from './script';

export interface Spot {
  map: string;
  x: number;
  y: number;
}

/* ---------- hazards ---------- */

/** Bumping into these hurts (by the mode's `hazardDamage`); walls and people just stop you. */
export function isHazard(why: Why): boolean {
  return why === 'ember' || why === 'liquid' || why === 'mire';
}

const DASHES = new Set(['0', '$', 'gg', 'G']);

/**
 * Does this failed motion cost hearts? Steps, leaps and seeks that would land on a hazard do.
 * A dash that cannot even start stays put, as `$` does at the end of a line; one that would end
 * in the mire is a real landing, and hurts.
 */
export function hurts(why: Why, key: string): boolean {
  if (!isHazard(why)) return false;
  return !DASHES.has(key) || why === 'mire';
}

export interface HazardHit {
  hp: number;
  /** Half-hearts actually lost. */
  lost: number;
  /** The hit emptied the last heart. */
  defeated: boolean;
}

export function hazardHit(hp: number, damage: number): HazardHit {
  const lost = Math.min(Math.max(0, damage), Math.max(0, hp));
  const left = hp - lost;
  // a hero with no hearts left is not immune: a hit that should hurt him floors him
  return { hp: left, lost, defeated: left <= 0 && (lost > 0 || damage > 0) };
}

/** "½ heart", "1 heart", "1½ hearts". */
export function heartsText(halves: number): string {
  const whole = Math.floor(halves / 2);
  const half = halves % 2 === 1;
  if (whole === 0) return half ? '½ heart' : '0 hearts';
  return `${whole}${half ? '½' : ''} heart${whole === 1 && !half ? '' : 's'}`;
}

/* ---------- defeat ---------- */

export type DefeatCause = 'battle' | 'hazard';

export interface WakePlan {
  /** Fight the same bug again at once instead of waking anywhere. */
  refight: boolean;
  /** Undo the region visit (bugs, chests, thorns) before waking. */
  rewind: boolean;
  at: Spot;
  heal: 'full' | 'half';
  /** Which wake-up message fits. */
  note: 'refight' | 'shake' | 'shrine' | 'entry' | 'rewind';
}

export function planDefeat(
  rule: WorldRules['defeat'],
  cause: DefeatCause,
  s: { here: Spot; entry: Spot; checkpoint?: Spot | null },
): WakePlan {
  switch (rule) {
    case 'retry':
      // a hazard has no fight to retry: shake it off where you stand
      return cause === 'battle'
        ? { refight: true, rewind: false, at: s.here, heal: 'full', note: 'refight' }
        : { refight: false, rewind: false, at: s.here, heal: 'full', note: 'shake' };
    case 'shrine':
      return s.checkpoint
        ? { refight: false, rewind: false, at: s.checkpoint, heal: 'half', note: 'shrine' }
        : { refight: false, rewind: false, at: s.entry, heal: 'half', note: 'entry' };
    case 'entry':
      return { refight: false, rewind: false, at: s.entry, heal: 'full', note: 'entry' };
    case 'rewind':
      return { refight: false, rewind: true, at: s.entry, heal: 'full', note: 'rewind' };
  }
}

/** Half of the hearts (rounded up to the next half heart), never zero. */
export function wakeHp(heal: WakePlan['heal'], maxHp: number): number {
  return heal === 'full' ? maxHp : Math.max(1, Math.ceil(maxHp / 2));
}

/** What a defeat will cost, said before it happens (the battle's defeat card): where you wake, and with what. */
export function defeatNote(plan: WakePlan, maxHp: number): string {
  const hearts = heartsText(wakeHp(plan.heal, maxHp));
  switch (plan.note) {
    case 'refight':
    case 'shake':
      return `Nothing is lost: you try again at once, with ${hearts}.`;
    case 'shrine':
      return `You will wake at the last shrine you visited, with ${hearts}.`;
    case 'entry':
      return `You will wake where you entered this land, with ${hearts}.`;
    case 'rewind':
      return `The land rewinds: everything since you arrived here is undone, and you wake where you entered, with ${hearts}.`;
  }
}

/* ---------- shrines ---------- */

export function shrineHeals(
  rule: WorldRules['shrineHeal'],
  o: { finished: boolean; healedThisVisit: boolean; hp: number; maxHp: number },
): boolean {
  if (rule === 'never' || !o.finished || o.hp >= o.maxHp) return false;
  return rule === 'always' || !o.healedThisVisit;
}

/* ---------- roaming bugs ---------- */

/** Seconds until a roaming bug's next step; `r` is a uniform random number in [0, 1). */
export function bugDelay(step: readonly [number, number], r: number): number {
  return step[0] + r * (step[1] - step[0]);
}

/** Does a bug pursue (and attack) the hero? `chase` 0 means bugs only fight when walked into. */
export function bugHunts(chase: number, o: { dist: number; taught: boolean; cooldown: number }): boolean {
  return chase > 0 && o.taught && o.cooldown <= 0 && o.dist <= chase;
}

/* ---------- the region visit (Hardcore rewinds to it) ---------- */

type Progress = Pick<SaveData, 'bugs' | 'chests' | 'runes' | 'scrolls' | 'flags' | 'maxHp'> & MarkBook & ScriptBook;

/** A snapshot of progress taken when the hero enters a map. */
export interface Visit extends Spot {
  bugs: string[];
  chests: string[];
  runes: string[];
  scrolls: string[];
  /** The changes to the land itself (cut thorns, melted wax) that stood on arrival. */
  undo: string[];
  /** Every mark as it stood on arrival. */
  marks: MarkBook['marks'];
  fileMarks: MarkBook['fileMarks'];
  /** What the script rooms read on arrival (absent in a visit begun before there were any). */
  scripts?: ScriptBook['scripts'];
  maxHp: number;
  /** A shrine has already restored hearts during this visit. */
  healed: boolean;
}

/** Flags that change the land itself, which a rewind takes back: a cut thorn, melted wax. */
export const changesLand = (flag: string) => flag.startsWith('cut:') || flag.startsWith('melt:');

/** Marks are plain data: a deep copy keeps the snapshot apart from the save. */
const copy = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

export function startVisit(save: Progress, at: Spot): Visit {
  return {
    ...at,
    bugs: [...save.bugs],
    chests: [...save.chests],
    runes: [...save.runes],
    scrolls: [...save.scrolls],
    undo: save.flags.filter(changesLand),
    marks: copy(save.marks),
    fileMarks: copy(save.fileMarks),
    scripts: copy(save.scripts),
    maxHp: save.maxHp,
    healed: false,
  };
}

/**
 * Undo the visit: bugs beaten come back, chests opened close again (taking back their runes, hearts
 * and lesson pages), cut thorns grow back, melted wax sets again, every script room reads as it did, and every
 * mark is back where it was (marks dropped during the visit are gone, moved ones return). Talks and everything
 * else are kept.
 */
export function rewindVisit(save: Progress, v: Visit, lessonOf: (chestId: string) => string | undefined): void {
  const lost = new Set<string>();
  for (const id of save.chests) {
    if (v.chests.includes(id)) continue;
    const l = lessonOf(id);
    if (l && !v.scrolls.includes(l)) lost.add(l);
  }
  save.bugs = [...v.bugs];
  save.chests = [...v.chests];
  save.runes = [...v.runes];
  save.maxHp = v.maxHp;
  save.scrolls = save.scrolls.filter((s) => !lost.has(s));
  save.flags = save.flags.filter((f) => !changesLand(f) || v.undo.includes(f));
  save.marks = copy(v.marks);
  save.fileMarks = copy(v.fileMarks);
  save.scripts = copy(v.scripts);
  v.healed = false;
}

/**
 * What a defeat leaves in the save once the hero wakes: the region rewound when the plan says so, then his
 * hearts restored (after the rewind, which may take back a heart container). Where he wakes is the scene's.
 */
export function settleDefeat(
  save: Progress & { hp: number },
  v: Visit,
  plan: WakePlan,
  lessonOf: (chestId: string) => string | undefined,
): void {
  if (plan.rewind) rewindVisit(save, v, lessonOf);
  save.hp = wakeHp(plan.heal, save.maxHp);
}

/* ---------- a safe place to stand ---------- */

/** The nearest standable, unoccupied cell to (x, y), searching in growing diamonds. */
export function nearestOpen(map: GameMap, x: number, y: number): { x: number; y: number } {
  const free = (cx: number, cy: number) => standable(cellAt(map, cx, cy)) && !entAt(map, cx, cy);
  for (let r = 0; r < map.w + map.h; r++) {
    for (let dx = -r; dx <= r; dx++) {
      const dy = r - Math.abs(dx);
      if (free(x + dx, y + dy)) return { x: x + dx, y: y + dy };
      if (dy !== 0 && free(x + dx, y - dy)) return { x: x + dx, y: y - dy };
    }
  }
  return { x, y };
}
