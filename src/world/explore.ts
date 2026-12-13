/**
 * Plays the overworld as a graph, the way a player could: every motion the owned runes allow (counts
 * included), interactions only by bumping as the scene does, chests and the gates they open, thorns cut
 * with the blade, teachers stepping aside, seals broken by their wardens, levers and the few moves their
 * portcullis stays up, wax melted by dancing drones, script rooms opened at their lecterns (with the runes
 * their solution needs, the room takes its solved text), exits to other maps. Bugs are assumed beaten.
 * Pure; the tests use it to prove the adventure completes, gates hold and every secret is reachable.
 */
import { hasRune } from './content';
import { cradlesOf, sees } from './dance';
import { applyProgress, entAt, meltFlag, parseMap, resolveMotion, roomAt, standable, type Ent, type GameMap } from './logic';
import { MAPS } from './maps';
import { roomNeeds } from './script';

export type Pos = [map: string, x: number, y: number];

export interface Progress {
  bugs: string[];
  chests: string[];
  flags: string[];
  /** Script rooms' text, by room id (a room left out lies as it was found). */
  scripts?: Record<string, string[]>;
}

export interface ExploreOptions {
  /** Runes owned at the start. */
  runes?: string[];
  /** Pick up the runes in chests opened along the way (default true). */
  collect?: boolean;
  /** Keys that may never be used, even once owned (rune ablation). */
  ban?: string[];
  /** Entities that block and never respond, e.g. a teacher not yet spoken to. */
  inert?: string[];
  /** Beat bugs on contact (default true); otherwise they just block. */
  fight?: boolean;
  /** Follow exits to other maps (default true). */
  travel?: boolean;
  progress?: Progress;
}

export interface Exploration {
  /** Every cell stood on, as `map:x,y`. */
  cells: Set<string>;
  /** Every entity bumped into. */
  met: Set<string>;
  /** Chests in the order they were opened. */
  opened: string[];
  runes: string[];
  progress: Progress;
}

export const cellKey = (map: string, x: number, y: number) => `${map}:${x},${y}`;

export function freshMaps(): Record<string, GameMap> {
  const out: Record<string, GameMap> = {};
  for (const def of Object.values(MAPS)) out[def.id] = parseMap(def);
  return out;
}

const WORDS = ['w', 'b', 'e', 'W', 'B', 'E'];
const DASHES = ['0', '$', 'gg', 'G', '%'];
const FINDS = ['f', 'F', 't', 'T'];
const PARAGRAPHS = ['{', '}'];

/** Every stone a search can land on: with a count, `/` reaches any match, so any cool, free stone (outside script rooms). */
export function searchTargets(map: GameMap): [number, number][] {
  const out: [number, number][] = [];
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) if (map.cells[y][x].glyph && standable(map.cells[y][x]) && !entAt(map, x, y) && !roomAt(map, x, y)) out.push([x, y]);
  }
  return out;
}

/**
 * Every tile one motion carries the hero to from (x, y), searches and mark jumps aside (those reach the
 * same places from anywhere). Steps into people and things are left to the caller.
 */
export function successors(map: GameMap, x: number, y: number, usable: (k: string) => boolean): [number, number][] {
  const out: [number, number][] = [];
  for (const k of ['h', 'j', 'k', 'l']) {
    const m = resolveMotion(map, x, y, k);
    if (m.ok) out.push([m.x, m.y]);
  }
  for (const [k, arg, n] of leaps(map, y, usable)) {
    const m = resolveMotion(map, x, y, k, arg, n);
    if (m.ok) out.push([m.x, m.y]);
  }
  return out;
}

/** A tile on one map as a number: rows and columns stay under 256. */
const at = (x: number, y: number) => (y << 8) | x;
const ax = (k: number) => k & 255;
const ay = (k: number) => k >> 8;

interface Tile {
  to: number[];
  bumps: Ent[];
}

export function explore(start: Pos, opts: ExploreOptions = {}, maps: Record<string, GameMap> = freshMaps()): Exploration {
  const runes = [...(opts.runes ?? [])];
  const ban = new Set(opts.ban ?? []);
  const inert = new Set(opts.inert ?? []);
  const fight = opts.fight ?? true;
  const travel = opts.travel ?? true;
  const collect = opts.collect ?? true;
  const progress: Progress = {
    bugs: [...(opts.progress?.bugs ?? [])],
    chests: [...(opts.progress?.chests ?? [])],
    flags: [...(opts.progress?.flags ?? [])],
    scripts: { ...(opts.progress?.scripts ?? {}) },
  };
  const met = new Set<string>();
  const opened: string[] = [];
  const usable = (k: string) => !ban.has(k) && hasRune(runes, k);
  const sync = () => Object.values(maps).forEach((m) => applyProgress(m, progress));
  sync();

  /** Levers pulled this pass, with where the hero stood to pull them. */
  const pulls: { lever: Ent; map: string; x: number; y: number }[] = [];

  /** Returns true when the world changed in a way that can open new ground. */
  const bump = (e: Ent, mid: string, x: number, y: number): boolean => {
    met.add(e.id);
    if (inert.has(e.id)) return false;
    const d = e.def;
    switch (d.t) {
      case 'npc': {
        const flag = `talk:${d.dialog}`;
        if (progress.flags.includes(flag)) return false;
        progress.flags.push(flag);
        return !!d.aside;
      }
      case 'chest':
        if (progress.chests.includes(e.id)) return false;
        progress.chests.push(e.id);
        opened.push(e.id);
        if (collect) for (const r of d.runes ?? []) if (!runes.includes(r)) runes.push(r);
        return true;
      case 'thorn':
        if (!usable('x')) return false;
        progress.flags.push(`cut:${e.id}`);
        return true;
      case 'bug':
        if (!fight) return false;
        progress.bugs.push(e.id);
        return true;
      case 'lever':
        if (!pulls.some((p) => p.lever === e && p.x === x && p.y === y)) pulls.push({ lever: e, map: mid, x, y });
        return false;
      case 'lectern': {
        const room = maps[mid].rooms.find((r) => r.id === d.room);
        const scripts = (progress.scripts ??= {});
        if (!room || scripts[room.id] || !roomNeeds(room.def).every(usable)) return false;
        scripts[room.id] = room.def.solved.slice();
        return true;
      }
      default:
        return false;
    }
  };

  /*
   * Each pass floods from the start again, since a gate that opened can make new moves from old ground.
   * What a tile offers (its moves and what a step bumps into) is cached per map until that map's people
   * and things change, and dropped whenever a new rune turns up.
   */
  const cache = new Map<string, Map<number, Tile>>();
  const shape = new Map<string, string>();
  let owned = '';
  const refresh = () => {
    if (runes.join() !== owned) {
      owned = runes.join();
      cache.clear();
    }
    for (const m of Object.values(maps)) {
      const sig = m.ents.map((e) => (e.gone ? '-' : `${e.x},${e.y}`)).join('|') + m.rooms.map((r) => r.lines.join('/')).join('|');
      if (shape.get(m.id) !== sig) cache.delete(m.id);
      shape.set(m.id, sig);
    }
  };
  const tile = (map: GameMap, k: number): Tile => {
    let tiles = cache.get(map.id);
    if (!tiles) cache.set(map.id, (tiles = new Map()));
    let t = tiles.get(k);
    if (!t) {
      const x = ax(k);
      const y = ay(k);
      const bumps: Ent[] = [];
      for (const d of ['h', 'j', 'k', 'l']) {
        const m = resolveMotion(map, x, y, d);
        if (!m.ok && m.why === 'entity' && m.ent) bumps.push(m.ent);
      }
      tiles.set(k, (t = { to: successors(map, x, y, usable).map(([a, b]) => at(a, b)), bumps }));
    }
    return t;
  };

  /** Tiles first reached through a lifted portcullis, per map: later passes flood on from them. */
  const seeds = new Map<string, Set<number>>();
  const lifts = new Map<string, number[]>();
  let seen = new Map<string, Set<number>>();
  for (let changed = true; changed; ) {
    changed = false;
    refresh();
    pulls.length = 0;
    seen = new Map();
    const queue: [string, number][] = [[start[0], at(start[1], start[2])]];
    for (const [mid, ks] of seeds) for (const k of ks) queue.push([mid, k]);
    while (queue.length) {
      const [mid, k] = queue.pop()!;
      let visited = seen.get(mid);
      const map = maps[mid];
      if (!visited) {
        seen.set(mid, (visited = new Set()));
        // the Searchlight lands on any cool stone of a land from anywhere in it
        if (usable('/')) for (const [x, y] of searchTargets(map)) queue.push([mid, at(x, y)]);
      }
      if (visited.has(k)) continue;
      visited.add(k);
      const x = ax(k);
      const y = ay(k);
      const here = entAt(map, x, y);
      if (here?.def.t === 'exit') {
        // arriving on an exit always leaves the map
        if (travel) {
          const sp = maps[here.def.to].spawns[here.def.at];
          queue.push([here.def.to, at(sp.x, sp.y)]);
        }
        continue;
      }
      const t = tile(map, k);
      for (const e of t.bumps) if (bump(e, mid, x, y)) changed = true;
      for (const n of t.to) queue.push([mid, n]);
    }
    // a portcullis stays up for a few moves after its lever is pulled: see how far those moves carry
    for (const p of pulls) {
      const map = maps[p.map];
      const visited = seen.get(p.map)!;
      const key = `${p.lever.id}@${p.x},${p.y}|${owned}|${shape.get(p.map)}|${visited.size}`;
      let got = lifts.get(key);
      if (!got) lifts.set(key, (got = liftRun(map, p, usable, visited, (k) => tile(map, k).to)));
      let mine = seeds.get(p.map);
      if (!mine) seeds.set(p.map, (mine = new Set()));
      for (const k of got) {
        if (visited.has(k) || mine.has(k)) continue;
        mine.add(k);
        changed = true;
      }
    }
    if (usable('q') && usable('@')) {
      for (const [mid, visited] of seen) {
        for (const w of meltable(maps[mid], visited, progress.flags, usable)) {
          progress.flags.push(meltFlag(w.id));
          changed = true;
        }
      }
    }
    if (changed) sync();
  }
  const cells = new Set<string>();
  for (const [mid, ks] of seen) for (const k of ks) cells.add(cellKey(mid, ax(k), ay(k)));
  return { cells, met, opened, runes, progress };
}

/** What it takes to reckon a script room's ground: its land, the hero's place and runes, and what he has done there. */
export interface Reckoning {
  map: string;
  room: string;
  /** Where the hero stands. */
  x: number;
  y: number;
  runes: readonly string[];
  /** Bugs beaten, chests opened, thorns cut, teachers talked to (its rooms' text is not read: see groundWith). */
  progress: Progress;
}

/**
 * Every tile of one land the hero could reach from where he stands with this room reading `lines`. The reckoning
 * asks whether the way through this room is open, so nothing else may open it: the land's other rooms lie as they
 * were found (an open door elsewhere can let a stanza leap cross the Core's sea), no lectern answers, and the
 * Searchlight is put away (it blinks to a stone across any water).
 */
export function groundWith(r: Reckoning, lines: readonly string[]): Set<string> {
  const m = parseMap(MAPS[r.map]);
  const inert = m.ents.filter((e) => e.def.t === 'lectern').map((e) => e.id);
  const progress: Progress = { ...r.progress, scripts: { [r.room]: lines.slice() } };
  return explore([m.id, r.x, r.y], { runes: [...r.runes], ban: ['/', '?'], collect: false, travel: false, inert, progress }, { [m.id]: m }).cells;
}

/**
 * The ground a script room leads to: tiles past its stones (never its own) that its solved text lets the hero reach
 * and that were closed while it lay as found. The room is open once any of them can be reached: new stones alone (a
 * rung of a ladder still too short, a column turned the wrong way) open nothing.
 */
export function groundBeyond(r: Reckoning): Set<string> {
  const room = parseMap(MAPS[r.map]).rooms.find((x) => x.id === r.room);
  const out = new Set<string>();
  if (!room) return out;
  const { w, h, text, solved } = room.def;
  const closed = groundWith(r, text);
  for (const c of groundWith(r, solved)) {
    if (closed.has(c)) continue;
    const [x, y] = c.slice(c.indexOf(':') + 1).split(',').map(Number);
    if (x >= room.x && y >= room.y && x < room.x + w && y < room.y + h) continue;
    out.add(c);
  }
  return out;
}

/** Is the way through a room open: can the hero reach any of the ground it leads to (see groundBeyond) with it reading `lines`? */
export function roomOpen(r: Reckoning, beyond: ReadonlySet<string>, lines: readonly string[]): boolean {
  if (!beyond.size) return false;
  for (const c of groundWith(r, lines)) if (beyond.has(c)) return true;
  return false;
}

/**
 * Everywhere the hero can be within the lever's few moves while its portcullis is up. A mark (or the
 * jump-back mark) brings him to any tile he has stood on in one move, and the Searchlight to any cool
 * stone. Only tiles in line with a lifted portcullis move differently while it is up; the rest reuse
 * `shut`. The portcullis never drops on someone under it, so a hero in the doorway gets one more move.
 */
function liftRun(
  map: GameMap,
  pull: { lever: Ent; x: number; y: number },
  usable: (k: string) => boolean,
  visited: Set<number>,
  shut: (k: number) => number[],
): number[] {
  const def = pull.lever.def;
  if (def.t !== 'lever') return [];
  const doors = map.ents.filter((e) => e.id === def.opens && e.def.t === 'portcullis');
  for (const d of doors) d.gone = true;
  const inLine = (x: number, y: number) => doors.some((d) => d.x === x || d.y === y);
  const step = (k: number): number[] => {
    const x = ax(k);
    const y = ay(k);
    if (entAt(map, x, y)?.def.t === 'exit') return [];
    return inLine(x, y) ? successors(map, x, y, usable).map(([a, b]) => at(a, b)) : shut(k);
  };
  const jumps: number[] = [];
  if (usable('m')) jumps.push(...visited);
  if (usable('/')) for (const [x, y] of searchTargets(map)) jumps.push(at(x, y));

  const from = at(pull.x, pull.y);
  const reached = new Set<number>([from]);
  let frontier = [from];
  for (let move = 0; move < def.moves && frontier.length; move++) {
    const next: number[] = [];
    for (const k of [...frontier.flatMap(step), ...(move === 0 ? jumps : [])]) {
      if (reached.has(k)) continue;
      reached.add(k);
      next.push(k);
    }
    frontier = next;
  }
  // whoever is under the portcullis when time runs out still gets to step off it
  for (const d of doors) if (reached.has(at(d.x, d.y))) for (const k of step(at(d.x, d.y))) reached.add(k);
  for (const d of doors) d.gone = false;
  return [...reached];
}

/**
 * Wax walls the Waggle Dance can melt: each of its cradles lies within reach of a drone that sees a tile
 * the hero has stood on. A drone copies any dance, so it reaches every tile its own moves reach; that
 * one dance can carry every drone home at once (and that the hero has room to dance it) is left to the
 * scripted solutions in the tests.
 */
function meltable(map: GameMap, visited: Set<number>, flags: readonly string[], usable: (k: string) => boolean): Ent[] {
  const out: Ent[] = [];
  const reach = new Map<Ent, Set<number>>();
  const flies = (d: Ent): Set<number> => {
    let r = reach.get(d);
    if (r) return r;
    reach.set(d, (r = new Set([at(d.ox, d.oy)])));
    const queue = [at(d.ox, d.oy)];
    while (queue.length) {
      const k = queue.pop()!;
      for (const [x, y] of successors(map, ax(k), ay(k), usable)) {
        if (r.has(at(x, y))) continue;
        r.add(at(x, y));
        queue.push(at(x, y));
      }
    }
    return r;
  };
  const drones = map.ents.filter((d) => d.def.t === 'drone' && [...visited].some((k) => sees(d, ax(k), ay(k))));
  for (const w of map.ents) {
    if (w.def.t !== 'wax' || w.gone || flags.includes(meltFlag(w.id))) continue;
    const cradles = cradlesOf(map, w);
    if (cradles.length && cradles.every((c) => drones.some((d) => flies(d).has(at(c.x, c.y))))) out.push(w);
  }
  return out;
}

/** Every non-step motion worth trying on row y: word leaps with counts, dashes, warps, seeks and paragraph leaps. */
function leaps(map: GameMap, y: number, usable: (k: string) => boolean): [string, string, number][] {
  const out: [string, string, number][] = [];
  for (const k of DASHES) if (usable(k)) out.push([k, '', 1]);
  for (const k of PARAGRAPHS) if (usable(k)) for (let n = 1; n <= 4; n++) out.push([k, '', n]);
  const glyphs = new Set<string>();
  for (const c of map.cells[y]) if (c.glyph) glyphs.add(c.glyph);
  if (!glyphs.size) return out;
  for (const k of WORDS) if (usable(k)) for (let n = 1; n <= 9; n++) out.push([k, '', n]);
  for (const k of FINDS) if (usable(k)) for (const ch of glyphs) for (let n = 1; n <= 3; n++) out.push([k, ch, n]);
  return out;
}
