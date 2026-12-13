/** What the Profile shows and the achievements test, derived from one Stores snapshot (pure). */
import type { SaveData } from '../core/save';
import { COURSES } from '../golf/holes';
import { medalFor, medalLine, type Medal } from '../golf/medals';
import type { Ledger } from '../learn/ledger';
import { BELTS, SKILLS } from '../learn/skills';
import { SOURCES, totalOf } from '../learn/tally';
import { cellState, counts, longestRun, streakOn } from '../modes/daily/record';
import type { RunRecord } from '../modes/gauntlet/history';
import { utcDay } from '../modes/shared/day';
import { SCROLLS } from '../world/content';
import { parseMap, type BugKind, type Ent, type GameMap, type MapDef } from '../world/logic';
import type { ScriptBook } from '../world/script';
import { MAPS } from '../world/maps';
import { ACT2_MAPS } from '../world/maps-act2';
import { lifetimeTotals } from './lifetime';
import type { Stores } from './stores';

/* ---------- the adventure ---------- */

export type Act = 1 | 2 | 3;

/** One bug of a region: its family, whether it is a warden, and whether this adventure has beaten it. */
export interface FoeFacts {
  kind: BugKind;
  warden: boolean;
  beaten: boolean;
}

export interface RegionFacts {
  id: string;
  name: string;
  act: Act;
  /** The hero has been there: stands there now, or beat, opened or talked to something there. */
  reached: boolean;
  bugs: number;
  beaten: number;
  wardens: number;
  wardensBeaten: number;
  /** Chests behind a rune gate (see MarkDef.secret). */
  secrets: number;
  secretsFound: number;
  hearts: number;
  heartsFound: number;
  foes: FoeFacts[];
  /** Script rooms (the Undertext's editable land), and those this adventure has solved. */
  rooms: number;
  roomsSolved: number;
}

interface Region {
  id: string;
  name: string;
  act: Act;
  ents: Ent[];
  /** Script rooms by id, with the text that opens them. */
  rooms: { id: string; solved: readonly string[] }[];
  dialogs: string[];
}

/** The bugs that live only in the Undertext: Act III's five families and The Overwriter. */
export const UNDERTEXT_KINDS: ReadonlySet<BugKind> = new Set<BugKind>(['spider', 'mole', 'shifter', 'toad', 'automaton', 'overwriter']);

/**
 * A map lies in the Undertext when its bugs do, when its shrine sets an Undertext golf hole (`ut-…`), or when its
 * land is a script room; the world's own maps are told apart by what is in them, not by their names.
 */
function actOf(def: MapDef, map: GameMap): Act {
  const below = map.rooms.length > 0 || map.ents.some((e) => (e.def.t === 'bug' && UNDERTEXT_KINDS.has(e.def.kind)) || (e.def.t === 'shrine' && e.def.hole.startsWith('ut-')));
  return below ? 3 : def.id in ACT2_MAPS ? 2 : 1;
}

const regionCache = new WeakMap<Readonly<Record<string, MapDef>>, Region[]>();

function regions(maps: Readonly<Record<string, MapDef>>): Region[] {
  let out = regionCache.get(maps);
  if (!out) {
    out = Object.values(maps).map((def) => {
      const map = parseMap(def);
      const ents = map.ents;
      const rooms = map.rooms.map((r) => ({ id: r.id, solved: r.def.solved }));
      return { id: def.id, name: def.name, act: actOf(def, map), ents, rooms, dialogs: ents.flatMap((e) => (e.def.t === 'npc' ? [e.def.dialog] : [])) };
    });
    regionCache.set(maps, out);
  }
  return out;
}

/** The parts of the save the regions read; the world keeps edited script rooms beside the save's own fields. */
export type RegionSave = Pick<SaveData, 'map' | 'bugs' | 'chests' | 'flags'> & ScriptBook;

const same = (a: readonly string[] | undefined, b: readonly string[]) => !!a && a.length === b.length && a.every((l, i) => l === b[i]);

/** A script room is solved once its stones spell the text that opens it, or the world has flagged it so. */
const roomSolved = (save: RegionSave, flags: ReadonlySet<string>, room: Region['rooms'][number]) => flags.has(`script:${room.id}`) || same(save.scripts?.[room.id], room.solved);

/** Every region of the world (`maps`, the game's own by default) as this adventure stands in it. */
export function regionFacts(save: RegionSave | null, maps: Readonly<Record<string, MapDef>> = MAPS): RegionFacts[] {
  const bugs = new Set(save?.bugs ?? []);
  const chests = new Set(save?.chests ?? []);
  const flags = new Set(save?.flags ?? []);
  return regions(maps).map((r) => {
    const of = (test: (e: Ent) => boolean, done: Set<string>) => {
      const all = r.ents.filter(test);
      return [all.length, all.filter((e) => done.has(e.id)).length] as const;
    };
    const [nBugs, beaten] = of((e) => e.def.t === 'bug', bugs);
    const [wardens, wardensBeaten] = of((e) => e.def.t === 'bug' && !!e.def.warden, bugs);
    const [secrets, secretsFound] = of((e) => e.def.t === 'chest' && !!e.def.secret, chests);
    const [hearts, heartsFound] = of((e) => e.def.t === 'chest' && !!e.def.heart, chests);
    const foes = r.ents.flatMap((e): FoeFacts[] => (e.def.t === 'bug' ? [{ kind: e.def.kind, warden: !!e.def.warden, beaten: bugs.has(e.id) }] : []));
    const roomsSolved = save ? r.rooms.filter((room) => roomSolved(save, flags, room)).length : 0;
    const reached = !!save && (save.map === r.id || roomsSolved > 0 || r.ents.some((e) => bugs.has(e.id) || chests.has(e.id)) || r.dialogs.some((d) => flags.has(`talk:${d}`)));
    return { id: r.id, name: r.name, act: r.act, reached, bugs: nBugs, beaten, wardens, wardensBeaten, secrets, secretsFound, hearts, heartsFound, foes, rooms: r.rooms.length, roomsSolved };
  });
}

/* ---------- the Undertext ---------- */

/**
 * Save flags for a script room (a lectern where the room's own text is edited), by room id: `script:<room>`
 * when it is solved (a room whose stones spell its solved text counts without it), `script:<room>:par` when
 * that took no more keys than its par (its solution's keys), and `script:<room>:clean` when nothing was undone.
 * The flag `act3:done` marks the Overwriter's fall (as does its bug).
 */
export const SCRIPT_FLAG = /^script:([^:]+)(?::(par|clean))?$/;
export const ACT3_DONE = 'act3:done';

export interface ScriptFacts {
  /** Rooms solved: by their stones (in any region) or by a flag. */
  solved: number;
  /** Rooms solved at or under par, and without an undo. */
  par: number;
  clean: number;
  /** Script rooms in the world. */
  rooms: number;
}

export function scriptFacts(save: RegionSave | null, maps: Readonly<Record<string, MapDef>> = MAPS): ScriptFacts {
  const flags = new Set(save?.flags ?? []);
  const rooms = regions(maps).flatMap((r) => r.rooms);
  const solved = new Set(save ? rooms.filter((room) => roomSolved(save, flags, room)).map((room) => room.id) : []);
  const par = new Set<string>();
  const clean = new Set<string>();
  for (const f of flags) {
    const m = SCRIPT_FLAG.exec(f);
    if (!m) continue;
    // a room at par or clean was solved, whichever flags the world wrote
    solved.add(m[1]);
    if (m[2] === 'par') par.add(m[1]);
    if (m[2] === 'clean') clean.add(m[1]);
  }
  return { solved: solved.size, par: par.size, clean: clean.size, rooms: rooms.length };
}

/** Has this adventure seen the Overwriter fall? */
export const overwriterFallen = (save: Pick<SaveData, 'flags'> | null, regions: readonly RegionFacts[]): boolean =>
  !!save?.flags.includes(ACT3_DONE) || regions.some((r) => r.foes.some((x) => x.kind === 'overwriter' && x.beaten));

/** How far the story has gone: 1 to 3 for the act under way, 4 once the Overwriter has fallen. */
export function storyStage(save: Pick<SaveData, 'flags'> | null, regions: readonly RegionFacts[]): 1 | 2 | 3 | 4 {
  if (overwriterFallen(save, regions)) return 4;
  if (save?.flags.includes('act2:done') || regions.some((r) => r.act === 3 && r.reached)) return 3;
  return save?.flags.includes('act2') ? 2 : 1;
}

/** Grimoire pages with keys to learn: [known, all]. */
export function pagesOf(save: Pick<SaveData, 'scrolls'> | null): [number, number] {
  const pages = SCROLLS.filter((p) => p.keys.length > 0);
  return [pages.filter((p) => save?.scrolls.includes(p.id)).length, pages.length];
}

/* ---------- golf ---------- */

/** The Undertext's golf shrines, in the order its regions teach them (the hub's first). */
export const UNDERTEXT_HOLES: readonly string[] = ['ut-hub', 'ut-select', 'ut-range', 'ut-sub', 'ut-global', 'ut-norm'];

export interface ShrineFacts {
  /** Undertext shrine holes finished, and finished with gold or better. */
  played: number;
  gold: number;
}

export function shrineFacts(golf: Readonly<Record<string, number>>): ShrineFacts {
  const holes = new Map(COURSES.flatMap((c) => c.holes).map((h) => [h.id, h]));
  let played = 0;
  let gold = 0;
  for (const id of UNDERTEXT_HOLES) {
    const keys = golf[id];
    if (keys === undefined) continue;
    played++;
    const h = holes.get(id);
    const medal = h ? medalFor(keys, medalLine(h)) : null;
    if (medal === 'ace' || medal === 'gold') gold++;
  }
  return { played, gold };
}

export interface CourseFacts {
  id: string;
  name: string;
  holes: number;
  played: number;
  /** Holes by their best medal. */
  medals: Record<Medal, number>;
}

export function courseFacts(golf: Readonly<Record<string, number>>): CourseFacts[] {
  return COURSES.map((c) => {
    const medals: Record<Medal, number> = { ace: 0, gold: 0, silver: 0, bronze: 0 };
    for (const h of c.holes) {
      const keys = golf[h.id];
      if (keys !== undefined) medals[medalFor(keys, medalLine(h))]++;
    }
    return { id: c.id, name: c.name, holes: c.holes.length, played: medals.ace + medals.gold + medals.silver + medals.bronze, medals };
  });
}

/* ---------- belts ---------- */

export interface BeltFacts {
  n: number;
  name: string;
  theme: string;
  color: string;
  skills: number;
  /** atLeast[s]: skills at stage s or above (atLeast[0] is every skill of the belt). */
  atLeast: number[];
}

export function beltFacts(led: Ledger): BeltFacts[] {
  return BELTS.map((b) => {
    const stages = SKILLS.filter((s) => s.belt === b.n).map((s) => led.skills[s.id]?.stage ?? 0);
    const atLeast = [0, 1, 2, 3, 4, 5].map((n) => stages.filter((x) => x >= n).length);
    return { n: b.n, name: b.name, theme: b.theme, color: b.color, skills: stages.length, atLeast };
  });
}

/** A belt is earned once every skill in it is practised. */
export const beltEarned = (b: BeltFacts): boolean => b.atLeast[2] === b.skills;

/* ---------- the Gauntlet ---------- */

export interface GauntletFacts {
  runs: number;
  wins: number;
  /** Quires entered by the deepest run (0 to 3), and whether a run was ever won. */
  deepest: number;
  best: number;
  hardcoreWins: number;
  /** The most blots held by a won run. */
  blotsInWin: number;
}

/** Blots a finished run held, when its record says (an older record does not). */
export const blotsOf = (r: RunRecord): number => (typeof r.blots === 'number' && Number.isFinite(r.blots) ? r.blots : 0);

export function gauntletFacts(runs: readonly RunRecord[]): GauntletFacts {
  const won = runs.filter((r) => r.outcome === 'won');
  return {
    runs: runs.length,
    wins: won.length,
    deepest: Math.max(0, ...runs.map((r) => (r.outcome === 'won' ? 3 : Math.min(3, r.act + 1)))),
    best: Math.max(0, ...runs.map((r) => r.score)),
    hardcoreWins: won.filter((r) => r.difficulty === 'hardcore').length,
    blotsInWin: Math.max(0, ...won.map(blotsOf)),
  };
}

/* ---------- the Daily Kata ---------- */

export interface DailyFacts {
  /** The streak alive now, and the longest ever. */
  streak: number;
  best: number;
  /** Days that counted (all three played, one solved), and days with all three at or under par. */
  days: number;
  perfect: number;
}

export function dailyFacts(s: Pick<Stores, 'daily' | 'now'>): DailyFacts {
  const book = s.daily;
  const days = Object.keys(book.days).map(Number);
  return {
    streak: streakOn(book, utcDay(new Date(s.now))),
    best: Math.max(book.best, longestRun(book)),
    days: days.filter((d) => counts(book.days[d])).length,
    perfect: days.filter((d) => cellState(book.days[d], false) === 'perfect').length,
  };
}

/* ---------- lifetime ---------- */

export interface LifeFacts {
  /** Every key pressed in the game, active minutes and days played (the play clock). */
  keys: number;
  minutes: number;
  days: number;
  /** Rounds in every mode (the tally). */
  rounds: number;
  solved: number;
  clean: number;
  sharp: number;
  bestRun: number;
  fastest: number;
  /** Solved without help and without an undo. */
  steady: number;
  /** Modes with at least one round. */
  modes: number;
  /** Adventure battles, criticals and steps, every adventure added up. */
  battles: number;
  crits: number;
  steps: number;
  adventures: number;
}

export function lifeFacts(s: Pick<Stores, 'clock' | 'tally' | 'lifetime'>): LifeFacts {
  const t = totalOf(s.tally);
  const adv = lifetimeTotals(s.lifetime);
  return {
    keys: s.clock.keys,
    minutes: s.clock.minutes,
    days: s.clock.days,
    rounds: t.rounds,
    solved: t.solved,
    clean: t.clean,
    sharp: s.tally.sharp,
    bestRun: s.tally.bestRun,
    fastest: s.tally.fastest,
    steady: s.tally.steady,
    modes: SOURCES.filter((src) => s.tally.by[src].rounds > 0).length,
    battles: adv.battles,
    crits: adv.crits,
    steps: adv.steps,
    adventures: s.lifetime.adventures,
  };
}

/* ---------- all of it ---------- */

export interface Facts {
  s: Stores;
  life: LifeFacts;
  regions: RegionFacts[];
  /** 1 to 3: the act under way; 4: every act cleared. */
  story: 1 | 2 | 3 | 4;
  scripts: ScriptFacts;
  shrines: ShrineFacts;
  pages: [number, number];
  courses: CourseFacts[];
  belts: BeltFacts[];
  gauntlet: GauntletFacts;
  daily: DailyFacts;
}

/** Everything derived from one snapshot; `maps` are the world's regions (the game's own unless a test brings its own). */
export function factsOf(s: Stores, maps: Readonly<Record<string, MapDef>> = MAPS): Facts {
  const regions = regionFacts(s.save, maps);
  return {
    s,
    life: lifeFacts(s),
    regions,
    story: storyStage(s.save, regions),
    scripts: scriptFacts(s.save, maps),
    shrines: shrineFacts(s.golf),
    pages: pagesOf(s.save),
    courses: courseFacts(s.golf),
    belts: beltFacts(s.ledger),
    gauntlet: gauntletFacts(s.runs),
    daily: dailyFacts(s),
  };
}
