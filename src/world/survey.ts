/**
 * The world map's numbers: every region, whether the hero has set foot in it, where he is now, and how
 * much of it is done (chests, secrets, wardens, shrines). Pure, over the save and the maps.
 */
import { parseMap, type Ent } from './logic';
import { MAPS } from './maps';
import { ACT2_MAPS } from './maps-act2';
import { ACT3_MAPS } from './maps-act3';

/** The flag a region leaves once the hero has been there. */
export const visitFlag = (mapId: string) => `been:${mapId}`;
/** The flag a secret stone leaves once it has been read. */
export const readFlag = (signId: string) => `read:${signId}`;

export interface Tally {
  found: number;
  total: number;
}

export interface Region {
  id: string;
  name: string;
  act: 1 | 2 | 3;
  /** Its box on the world map: column and row (the Undertext's regions sit on a page of their own, below). */
  at: [number, number];
  /** Regions an exit from here leads to. */
  links: string[];
  visited: boolean;
  here: boolean;
  /** Chests on the road (not secrets). */
  chests: Tally;
  /** Secret chests and stones: rewards for coming back with a later rune. */
  secrets: Tally;
  wardens: Tally;
  /** Shrines cleared with the medal the mode asks for. */
  shrines: Tally;
}

export interface SurveySave {
  flags: readonly string[];
  chests: readonly string[];
  bugs: readonly string[];
}

/**
 * Where each region sits on the world map: the road runs east from the Hamlet and climbs north to the
 * Scriptorium, whose wings ring it (exits point the same way on the maps themselves). The Undertext lies
 * beneath it all, on a page of its own: its rows start at UNDER_ROW, and the stairs between the pages are
 * the only road that does not join two neighbours.
 */
export const UNDER_ROW = 5;
export const PLACES: Readonly<Record<string, [number, number]>> = {
  hamlet: [0, 3],
  wordwood: [1, 3],
  mire: [2, 3],
  peaks: [2, 2],
  scriptorium: [2, 1],
  tally: [1, 1],
  hive: [3, 1],
  echo: [1, 0],
  archive: [2, 0],
  grep: [3, 0],
  core: [1, UNDER_ROW],
  burrows: [0, UNDER_ROW],
  masks: [2, UNDER_ROW],
  lattice: [0, UNDER_ROW + 1],
  undertext: [1, UNDER_ROW + 1],
  marsh: [2, UNDER_ROW + 1],
  foundry: [2, UNDER_ROW + 2],
};

/** Which page of the world map a region is drawn on. */
export const pageOf = (id: string): 'buffer' | 'undertext' => (id in ACT3_MAPS ? 'undertext' : 'buffer');

const cache = new Map<string, Ent[]>();
function entsOf(id: string): Ent[] {
  let ents = cache.get(id);
  if (!ents) cache.set(id, (ents = parseMap(MAPS[id]).ents));
  return ents;
}

const tally = (items: readonly Ent[], done: (e: Ent) => boolean): Tally => ({ found: items.filter(done).length, total: items.length });

const isSecret = (e: Ent) => (e.def.t === 'chest' || e.def.t === 'sign') && !!e.def.secret;

/** Has this secret been found: a chest opened, or a stone read? */
function foundSecret(s: SurveySave, e: Ent): boolean {
  return e.def.t === 'chest' ? s.chests.includes(e.id) : s.flags.includes(readFlag(e.id));
}

/** Every region in road order. `here` is the map the hero stands in; `cleared` says whether a shrine's hole is done. */
export function survey(s: SurveySave, here: string, cleared: (hole: string) => boolean): Region[] {
  return Object.keys(MAPS).map((id, i) => {
    const ents = entsOf(id);
    const of = (t: Ent['def']['t']) => ents.filter((e) => e.def.t === t);
    const links = [...new Set(ents.flatMap((e) => (e.def.t === 'exit' ? [e.def.to] : [])))];
    return {
      id,
      name: MAPS[id].name,
      act: id in ACT3_MAPS ? 3 : id in ACT2_MAPS ? 2 : 1,
      at: PLACES[id] ?? [4, i % 4],
      links,
      visited: id === here || s.flags.includes(visitFlag(id)),
      here: id === here,
      chests: tally(of('chest').filter((e) => !isSecret(e)), (e) => s.chests.includes(e.id)),
      secrets: tally(ents.filter(isSecret), (e) => foundSecret(s, e)),
      wardens: tally(of('bug').filter((e) => e.def.t === 'bug' && e.def.warden), (e) => s.bugs.includes(e.id)),
      shrines: tally(of('shrine'), (e) => e.def.t === 'shrine' && cleared(e.def.hole)),
    };
  });
}

/** Secrets found across the whole land, for the Grimoire. */
export function secretTally(s: SurveySave): Tally {
  return tally(Object.keys(MAPS).flatMap((id) => entsOf(id).filter(isSecret)), (e) => foundSecret(s, e));
}
