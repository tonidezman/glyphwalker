/**
 * Pure overworld rules: map parsing and how each Vim motion moves the hero.
 * No DOM / canvas in here so the whole adventure can be simulated in tests.
 */
import { compilePattern } from '../vim/pattern';
import { roomCells, type RoomDef } from './script';

export type Terrain =
  | '.' // grass
  | ',' // flowers
  | '"' // tall grass
  | ':' // path
  | '~' // liquid (water / bog / lava by theme)
  | '%' // mire: can't be stood on, only dashed across
  | '#' // rock wall
  | 'T' // tree
  | '=' // bridge
  | '_' // stone floor
  | 'H' // house wall
  | 'R' // roof
  | 'D' // door
  | 'W' // window
  | 'F' // fence
  | '*' // boulder
  | '|' // bookshelf (the Scriptorium's walls)
  | ' '; // void

const TERRAIN_CHARS = new Set('.,":~%#T=_HRDWF*| '.split(''));
const SOLID = new Set(['#', 'T', 'H', 'R', 'D', 'W', 'F', '*', '|', ' ']);
/** Tall things can't be leapt over. Fences and boulders are low. */
const TALL = new Set(['#', 'T', 'H', 'R', 'D', 'W', '|', ' ']);

export type BugKind =
  | 'slime' | 'beetle' | 'wraith' | 'golem' | 'klik'
  | 'crab' | 'cricket' | 'eel' | 'wasp' | 'owl'
  // Act III, the Undertext: selection, ranges, substitution, :global, :normal, and the final boss
  | 'spider' | 'mole' | 'shifter' | 'toad' | 'automaton' | 'overwriter';

/** Every kind of bug, for checks that must cover them all. */
export const BUG_KINDS = ['slime', 'beetle', 'wraith', 'golem', 'klik', 'crab', 'cricket', 'eel', 'wasp', 'owl', 'spider', 'mole', 'shifter', 'toad', 'automaton', 'overwriter'] as const satisfies readonly BugKind[];
// the compiler refuses this line if a kind is ever added to BugKind but not to BUG_KINDS
const everyKind: Record<Exclude<BugKind, (typeof BUG_KINDS)[number]>, never> = {};
void everyKind;

export type NpcSprite =
  | 'sage' | 'villager' | 'scribe' | 'keeper' | 'fisher'
  // Act III
  | 'proofreader' | 'lacemaker' | 'surveyor' | 'engraver' | 'pondkeeper' | 'clockmaker';

/**
 * `secret` on a chest or sign names the rune that gates it: an optional reward meant for a return trip
 * once that rune is found (the tests prove it is unreachable without it, and reachable with it).
 */
export type MarkDef =
  | { t: 'glyphs'; text: string; hot?: string; under?: Terrain }
  | { t: 'spawn'; under?: Terrain }
  | { t: 'exit'; to: string; at: string; under?: Terrain }
  /** `aside`: after the first talk the NPC steps out of the way by this offset (teachers guarding a road). */
  | { t: 'npc'; sprite: NpcSprite; name: string; dialog: string; tint?: string; aside?: [number, number]; under?: Terrain }
  | { t: 'sign'; text: string[]; secret?: string; under?: Terrain }
  | { t: 'chest'; runes?: string[]; heart?: boolean; lesson: string; secret?: string; under?: Terrain }
  | { t: 'shrine'; hole: string; under?: Terrain }
  | { t: 'bug'; kind: BugKind; warden?: boolean; under?: Terrain }
  | { t: 'thorn'; under?: Terrain }
  /** A gate that swings open once the chest with this entity id has been opened. */
  | { t: 'gate'; chest: string; under?: Terrain }
  /** A seal that breaks once the bug with this entity id is beaten (a warden's door). */
  | { t: 'seal'; bug: string; under?: Terrain }
  /** Pulling it lifts the portcullis with entity id `opens` for `moves` moves of the hero. */
  | { t: 'lever'; opens: string; moves: number; under?: Terrain }
  /** Shut unless its lever was pulled a few moves ago (it never drops on someone standing under it). */
  | { t: 'portcullis'; under?: Terrain }
  /** A Hive drone: it copies every move of a dance played back where it can see (dance.ts). It rests in `cradle` once that melts its wax. */
  | { t: 'drone'; cradle: string; under?: Terrain }
  /** A wax cradle. When drones rest in every cradle that names the same wax wall, that wall melts for good. Nothing stops on it. */
  | { t: 'cradle'; melts: string; under?: Terrain }
  /** A wall of wax, melted for good by drones in its cradles (the flag `melt:<id>`). */
  | { t: 'wax'; under?: Terrain }
  /** A script room's top-left corner: the block of stones that is a text buffer (script.ts). Not an entity. */
  | { t: 'script'; room: RoomDef; under?: Terrain }
  /** The lectern that opens the script room with this id to Vim. */
  | { t: 'lectern'; room: string; under?: Terrain };

export interface MapDef {
  id: string;
  name: string;
  theme: string;
  rows: string[];
  marks: Record<string, MarkDef>;
}

export interface Cell {
  t: Terrain;
  glyph: string | null;
  hot: boolean;
  /** A script room's raised stone (an uppercase letter): a wall, though it bears a glyph. */
  wall?: boolean;
  /** A script room's door word: SHUT stands, OPEN lets you through. */
  door?: 'shut' | 'open';
  /** What a raised stone stands on (drawn beneath it). */
  ground?: Terrain;
}

export interface Ent {
  id: string;
  mark: string;
  def: Exclude<MarkDef, { t: 'glyphs' } | { t: 'script' }>;
  x: number;
  y: number;
  /** Where it started (bugs wander around this). */
  ox: number;
  oy: number;
  gone: boolean;
}

/** A script room as laid on its map: where its stones begin, and the text they spell now. */
export interface Room {
  id: string;
  x: number;
  y: number;
  def: RoomDef;
  lines: string[];
}

export interface GameMap {
  id: string;
  name: string;
  theme: string;
  w: number;
  h: number;
  cells: Cell[][];
  ents: Ent[];
  spawns: Record<string, { x: number; y: number }>;
  rooms: Room[];
}

export function parseMap(def: MapDef): GameMap {
  const h = def.rows.length;
  const w = def.rows[0].length;
  const cells: Cell[][] = [];
  const ents: Ent[] = [];
  const spawns: GameMap['spawns'] = {};
  const runs: { x: number; y: number; d: Extract<MarkDef, { t: 'glyphs' }> }[] = [];
  const rooms: Room[] = [];
  const seen: Record<string, number> = {};
  for (const k of Object.keys(def.marks)) if (TERRAIN_CHARS.has(k)) throw new Error(`${def.id}: mark '${k}' is a terrain character`);

  for (let y = 0; y < h; y++) {
    const row = def.rows[y];
    if (row.length !== w) throw new Error(`${def.id}: row ${y} is ${row.length} wide, expected ${w}`);
    const line: Cell[] = [];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (TERRAIN_CHARS.has(ch)) {
        line.push({ t: ch as Terrain, glyph: null, hot: false });
        continue;
      }
      const m = def.marks[ch];
      if (!m) throw new Error(`${def.id}: unknown map character '${ch}' at ${x},${y}`);
      let under = m.under;
      if (!under) {
        // Default the ground beneath a marker to whatever is beside it.
        const guess = row[x + 1] !== undefined && TERRAIN_CHARS.has(row[x + 1]) ? row[x + 1] : row[x - 1];
        const g = TERRAIN_CHARS.has(guess) ? (guess as Terrain) : '.';
        under = m.t === 'glyphs' ? g : m.t === 'script' ? m.room.gap : SOLID.has(g) || g === '~' || g === '%' ? '.' : g;
      }
      line.push({ t: under, glyph: null, hot: false });
      if (m.t === 'glyphs') {
        runs.push({ x, y, d: m });
      } else if (m.t === 'script') {
        const n = (seen[ch] = (seen[ch] ?? 0) + 1);
        rooms.push({ id: `${def.id}.${ch}${n > 1 ? n : ''}`, x, y, def: m.room, lines: m.room.text.slice() });
      } else if (m.t === 'spawn') {
        spawns[ch] = { x, y };
      } else {
        const n = (seen[ch] = (seen[ch] ?? 0) + 1);
        ents.push({ id: `${def.id}.${ch}${n > 1 ? n : ''}`, mark: ch, def: m, x, y, ox: x, oy: y, gone: false });
      }
    }
    cells.push(line);
  }

  for (const r of runs) {
    for (let i = 0; i < r.d.text.length; i++) {
      const ch = r.d.text[i];
      if (ch === ' ') continue;
      const x = r.x + i;
      if (x >= w) throw new Error(`${def.id}: glyph run '${r.d.text}' leaves the map`);
      if (i > 0 && !TERRAIN_CHARS.has(def.rows[r.y][x])) {
        throw new Error(`${def.id}: glyph run '${r.d.text}' overlaps marker '${def.rows[r.y][x]}'`);
      }
      const c = cells[r.y][x];
      c.glyph = ch;
      c.hot = !!r.d.hot && r.d.hot[i] === '!';
    }
  }
  const map: GameMap = { id: def.id, name: def.name, theme: def.theme, w, h, cells, ents, spawns, rooms };
  for (const room of rooms) {
    const { w: rw, h: rh, text } = room.def;
    if (room.x + rw > w || room.y + rh > h) throw new Error(`${room.id}: the room leaves the map`);
    if (text.length > rh || text.some((l) => l.length > rw)) throw new Error(`${room.id}: its text does not fit its ${rw}x${rh} stones`);
    for (let y = room.y; y < room.y + rh; y++) {
      for (let x = room.x; x < room.x + rw; x++) {
        if ((x !== room.x || y !== room.y) && def.rows[y][x] !== room.def.gap) throw new Error(`${room.id}: '${def.rows[y][x]}' at ${x},${y} is inside the room`);
      }
    }
    paintRoom(map, room, room.lines);
  }
  return map;
}

/** The room whose stones cover (x, y), if any. */
export function roomAt(map: GameMap, x: number, y: number): Room | null {
  for (const r of map.rooms) if (x >= r.x && y >= r.y && x < r.x + r.def.w && y < r.y + r.def.h) return r;
  return null;
}

/** Lay a room's text out as its stones (see script.ts for what each character becomes). */
export function paintRoom(map: GameMap, room: Room, lines: readonly string[]) {
  room.lines = lines.slice();
  const cells = roomCells(room.def, room.lines);
  for (let y = 0; y < room.def.h; y++) {
    for (let x = 0; x < room.def.w; x++) map.cells[room.y + y][room.x + x] = { ...cells[y][x] };
  }
  TEXT.delete(map);
}

/** Exits are walked onto and cradles flown into; everything else stands in the way. */
export const isSolidEnt = (e: Ent) => !e.gone && e.def.t !== 'exit' && e.def.t !== 'cradle';

/** The flag a wax wall leaves once its drones have melted it. */
export const meltFlag = (waxId: string) => `melt:${waxId}`;

/** The progress that changes a map: what is beaten, opened, cut and talked to, and what its rooms spell. */
export interface MapProgress {
  bugs: readonly string[];
  chests: readonly string[];
  flags: readonly string[];
  scripts?: Readonly<Record<string, readonly string[]>>;
}

/** Bring a freshly parsed map in line with saved progress (bugs return to their posts). */
export function applyProgress(map: GameMap, p: MapProgress) {
  for (const room of map.rooms) {
    const lines = p.scripts?.[room.id] ?? room.def.text;
    if (lines.length !== room.lines.length || lines.some((l, i) => l !== room.lines[i])) paintRoom(map, room, lines);
  }
  for (const e of map.ents) {
    const d = e.def;
    if (d.t === 'bug') {
      e.gone = p.bugs.includes(e.id);
      e.x = e.ox;
      e.y = e.oy;
    } else if (d.t === 'thorn') e.gone = p.flags.includes(`cut:${e.id}`);
    else if (d.t === 'gate') e.gone = p.chests.includes(d.chest);
    else if (d.t === 'seal') e.gone = p.bugs.includes(d.bug);
    else if (d.t === 'portcullis') e.gone = false;
    else if (d.t === 'wax') e.gone = p.flags.includes(meltFlag(e.id));
    else if (d.t === 'drone') {
      // a drone whose wax has melted rests in its cradle; every other drone is back at its post
      const cradle = map.ents.find((c) => c.id === d.cradle);
      const rests = cradle?.def.t === 'cradle' && p.flags.includes(meltFlag(cradle.def.melts));
      e.x = rests ? cradle.x : e.ox;
      e.y = rests ? cradle.y : e.oy;
    } else if (d.t === 'npc' && d.aside) {
      const moved = p.flags.includes(`talk:${d.dialog}`);
      e.x = e.ox + (moved ? d.aside[0] : 0);
      e.y = e.oy + (moved ? d.aside[1] : 0);
    }
  }
}

export function entAt(map: GameMap, x: number, y: number): Ent | null {
  for (const e of map.ents) if (!e.gone && e.x === x && e.y === y) return e;
  return null;
}

export function cellAt(map: GameMap, x: number, y: number): Cell | null {
  return x >= 0 && y >= 0 && x < map.w && y < map.h ? map.cells[y][x] : null;
}

/** Can the hero rest on this tile (ignoring entities)? */
export function standable(c: Cell | null): boolean {
  if (!c) return false;
  if (c.glyph) return !c.hot && !c.wall;
  return !SOLID.has(c.t) && c.t !== '~' && c.t !== '%';
}

/** Whatever stands in the way on a tile (a drone resting in a cradle shares its tile). */
function blockerAt(map: GameMap, x: number, y: number): Ent | null {
  for (const e of map.ents) if (e.x === x && e.y === y && isSolidEnt(e)) return e;
  return null;
}

/* ---------- single-line word motions over a row of glyphs ---------- */

function cls(ch: string | undefined, big: boolean): number {
  if (ch === undefined || ch === ' ') return 0;
  if (big) return 1;
  return /[A-Za-z0-9_]/.test(ch) ? 1 : 2;
}

export function wordFwd(line: string, col: number, big: boolean): number | null {
  const n = line.length;
  let i = col;
  const c = cls(line[i], big);
  if (c !== 0) while (i < n && cls(line[i], big) === c) i++;
  while (i < n && cls(line[i], big) === 0) i++;
  return i < n ? i : null;
}

export function wordEnd(line: string, col: number, big: boolean): number | null {
  const n = line.length;
  let i = col + 1;
  while (i < n && cls(line[i], big) === 0) i++;
  if (i >= n) return null;
  const c = cls(line[i], big);
  while (i + 1 < n && cls(line[i + 1], big) === c) i++;
  return i;
}

export function wordBack(line: string, col: number, big: boolean): number | null {
  let i = col - 1;
  while (i >= 0 && cls(line[i], big) === 0) i--;
  if (i < 0) return null;
  const c = cls(line[i], big);
  while (i - 1 >= 0 && cls(line[i - 1], big) === c) i--;
  return i;
}

/** A map's rows of rune-stones are worked out once, and again whenever a script room is repainted. */
const TEXT = new WeakMap<GameMap, string[]>();

export function rowText(map: GameMap, y: number): string {
  let rows = TEXT.get(map);
  if (!rows) TEXT.set(map, (rows = map.cells.map((r) => r.map((c) => c.glyph ?? ' ').join(''))));
  return rows[y];
}

/* ---------- motions ---------- */

/**
 * `nomatch`: a search found no rune-stones (E486); `nomark`: a jump to a mark that is not set (E20);
 * `offstone`: a search offset (`/moon/e+1`) points past the stones of its match.
 */
export type Why = 'wall' | 'liquid' | 'mire' | 'ember' | 'entity' | 'none' | 'tall' | 'nobracket' | 'nomatch' | 'nomark' | 'offstone';

export type Motion =
  | { ok: true; x: number; y: number; kind: 'step' | 'leap' | 'dash' | 'warp' }
  | { ok: false; why: Why; ent?: Ent; x?: number; y?: number };

export const DIRS: Record<string, [number, number]> = { h: [-1, 0], l: [1, 0], k: [0, -1], j: [0, 1] };

const fail = (why: Why, extra: { ent?: Ent; x?: number; y?: number } = {}): Motion => ({ ok: false, why, ...extra });

function step(map: GameMap, x: number, y: number, dx: number, dy: number): Motion {
  const tx = x + dx;
  const ty = y + dy;
  const c = cellAt(map, tx, ty);
  if (!c) return fail('wall');
  const b = blockerAt(map, tx, ty);
  if (b) return fail('entity', { ent: b, x: tx, y: ty });
  if (c.glyph && !c.wall) return c.hot ? fail('ember', { x: tx, y: ty }) : { ok: true, x: tx, y: ty, kind: 'step' };
  if (c.t === '~') return fail('liquid', { x: tx, y: ty });
  if (c.t === '%') return fail('mire', { x: tx, y: ty });
  if (SOLID.has(c.t)) return fail('wall', { x: tx, y: ty });
  return { ok: true, x: tx, y: ty, kind: 'step' };
}

/** Why a landing on (x, y) fails, or null when the hero can land there. */
function landing(map: GameMap, x: number, y: number): Motion | null {
  const c = map.cells[y][x];
  const b = blockerAt(map, x, y);
  if (b) return fail('entity', { ent: b, x, y });
  if (c.glyph && c.hot) return fail('ember', { x, y });
  if (!standable(c)) return fail(c.t === '~' ? 'liquid' : c.t === '%' ? 'mire' : 'wall', { x, y });
  return null;
}

function leapTo(map: GameMap, x: number, y: number, tx: number): Motion {
  if (tx === x) return fail('none');
  const lo = Math.min(x, tx);
  const hi = Math.max(x, tx);
  for (let i = lo + 1; i < hi; i++) {
    if (TALL.has(map.cells[y][i].t) || blockerAt(map, i, y)) return fail('tall', { x: i, y });
  }
  return landing(map, tx, y) ?? { ok: true, x: tx, y, kind: 'leap' };
}

function dash(map: GameMap, x: number, y: number, dx: number, dy: number): Motion {
  let cx = x;
  let cy = y;
  for (;;) {
    const nx = cx + dx;
    const ny = cy + dy;
    const c = cellAt(map, nx, ny);
    if (!c || blockerAt(map, nx, ny)) break;
    if (!(standable(c) || (c.t === '%' && !c.glyph))) break;
    cx = nx;
    cy = ny;
  }
  if (cx === x && cy === y) {
    const s = step(map, x, y, dx, dy);
    return s.ok ? fail('wall') : s;
  }
  if (!standable(map.cells[cy][cx])) return fail('mire', { x: cx, y: cy });
  return { ok: true, x: cx, y: cy, kind: 'dash' };
}

const OPEN = '([{';
const CLOSE = ')]}';

function warp(map: GameMap, x: number, y: number): Motion {
  const g = map.cells[y][x].glyph;
  if (!g || !(OPEN + CLOSE).includes(g)) return fail('nobracket');
  const fwd = OPEN.includes(g);
  const mate = fwd ? CLOSE[OPEN.indexOf(g)] : OPEN[CLOSE.indexOf(g)];
  let depth = 0;
  let i = y * map.w + x;
  const total = map.w * map.h;
  for (i += fwd ? 1 : -1; i >= 0 && i < total; i += fwd ? 1 : -1) {
    const cx = i % map.w;
    const cy = (i - cx) / map.w;
    const ch = map.cells[cy][cx].glyph;
    if (ch === g) depth++;
    else if (ch === mate) {
      if (depth === 0) {
        const b = blockerAt(map, cx, cy);
        if (b) return fail('entity', { ent: b, x: cx, y: cy });
        return { ok: true, x: cx, y: cy, kind: 'warp' };
      }
      depth--;
    }
  }
  return fail('nobracket');
}

/**
 * `}` (dir 1) and `{` (dir -1), Vim's findpar() turned on its side: the hero's column is the text, a
 * rune-stone is a non-blank line and any other tile a blank one. The leap runs to the first blank tile
 * past the next run of stones (from inside a run, past the rest of it), `count` runs in one bound, over
 * anything low, as `w` does along a row.
 */
function paragraph(map: GameMap, x: number, y: number, dir: 1 | -1, count: number): Motion {
  const stone = (cy: number) => !!map.cells[cy][x].glyph;
  let cy = y;
  for (let n = 0; n < count; n++) {
    let skipped = false;
    for (let first = true; ; first = false) {
      if (stone(cy)) skipped = true;
      else if (!first && skipped) break;
      cy += dir;
      if (cy < 0 || cy >= map.h) return fail('none');
    }
  }
  for (let i = y + dir; i !== cy; i += dir) {
    if (TALL.has(map.cells[i][x].t) || blockerAt(map, x, i)) return fail('tall', { x, y: i });
  }
  return landing(map, x, cy) ?? { ok: true, x, y: cy, kind: 'leap' };
}

/** Motions that are jumps in Vim: each sets the jump-back mark (`''`) before it moves. */
export const JUMP_MOTIONS: ReadonlySet<string> = new Set(['G', 'gg', '%', '{', '}']);

/** Keys the overworld understands as motions (after `gg` is collapsed to one token). */
export const WORLD_MOTIONS = ['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E', '0', '$', 'gg', 'G', 'f', 'F', 't', 'T', '%', '{', '}'] as const;

/**
 * Resolve one motion from (x, y).
 * `count` only matters for word / find leaps, where it is applied to the row's text first
 * (so `2w` can sail over a word whose first stone is an ember). `again` marks a seek repeated with
 * `;` or `,`: a `t` repeated from just before its glyph must not stick there, so it seeks one further.
 */
/** Whether single steps (`h` `j` `k` `l`, one per entry) can all be walked from (x, y) without bumping into anything. */
export function stepsClear(map: GameMap, x: number, y: number, steps: readonly string[]): boolean {
  for (const k of steps) {
    const m = resolveMotion(map, x, y, k);
    if (!m.ok) return false;
    x = m.x;
    y = m.y;
  }
  return true;
}

export function resolveMotion(map: GameMap, x: number, y: number, key: string, arg = '', count = 1, again = false): Motion {
  const m = resolveOnce(map, x, y, key, arg, count);
  if (again && !m.ok && m.why === 'none' && (key === 't' || key === 'T')) return resolveOnce(map, x, y, key, arg, count + 1);
  return m;
}

function resolveOnce(map: GameMap, x: number, y: number, key: string, arg: string, count: number): Motion {
  if (key in DIRS) return step(map, x, y, DIRS[key][0], DIRS[key][1]);
  switch (key) {
    case '0':
      return dash(map, x, y, -1, 0);
    case '$':
      return dash(map, x, y, 1, 0);
    case 'gg':
      return dash(map, x, y, 0, -1);
    case 'G':
      return dash(map, x, y, 0, 1);
    case '%':
      return warp(map, x, y);
    case '}':
    case '{':
      return paragraph(map, x, y, key === '}' ? 1 : -1, count);
  }
  const line = rowText(map, y);
  let col: number | null = x;
  for (let n = 0; n < count && col !== null; n++) {
    switch (key) {
      case 'w':
      case 'W':
        col = wordFwd(line, col, key === 'W');
        break;
      case 'e':
      case 'E':
        col = wordEnd(line, col, key === 'E');
        break;
      case 'b':
      case 'B':
        col = wordBack(line, col, key === 'B');
        break;
      case 'f':
      case 't': {
        // `t` repeated from just before a match must skip that match, like Vim's `;`
        const from: number = key === 't' && n > 0 ? col + 1 : col;
        const i = line.indexOf(arg, from + 1);
        col = i < 0 || arg === ' ' || arg === '' ? null : key === 't' ? i - 1 : i;
        break;
      }
      case 'F':
      case 'T': {
        const from: number = key === 'T' && n > 0 ? col - 1 : col;
        const i = from - 1 < 0 ? -1 : line.lastIndexOf(arg, from - 1);
        col = i < 0 || arg === ' ' || arg === '' ? null : key === 'T' ? i + 1 : i;
        break;
      }
      default:
        return fail('none');
    }
  }
  if (col === null) return fail('none');
  return leapTo(map, x, y, col);
}

/* ---------- jumps: marks and search ---------- */

/** Blink straight to a tile, ignoring what lies between (a mark jump). The tile must be free to stand on. */
export function jumpTo(map: GameMap, x: number, y: number, tx: number, ty: number): Motion {
  if (!cellAt(map, tx, ty)) return fail('nomark');
  if (tx === x && ty === y) return fail('none');
  return landing(map, tx, ty) ?? { ok: true, x: tx, y: ty, kind: 'warp' };
}

/** Where a search match lands: its first stone, its last (`/word/e`), or a few stones off either. */
export interface SearchOffset {
  end: boolean;
  off: number;
}

/** One match of a search: `x` is its first stone, `len` how many characters it spans. */
export interface SearchHit {
  x: number;
  y: number;
  len: number;
}

/**
 * Split what was typed after `/` or `?` into the pattern and an offset (`e`, `e-1`, `s+2`, `b`), as Vim
 * does. Line offsets (`/word/+1`) have no meaning on stones and are refused: null.
 */
export function parseSearch(text: string, delim: '/' | '?'): { pattern: string; offset: SearchOffset } | null {
  let i = 0;
  while (i < text.length && text[i] !== delim) i += text[i] === '\\' ? 2 : 1;
  const pattern = text.slice(0, i);
  const rest = i < text.length ? text.slice(i + 1) : '';
  if (rest === '') return { pattern, offset: { end: false, off: 0 } };
  const m = /^([esb])([+-]\d*)?$/.exec(rest);
  if (!m) return null;
  const sign = m[2] ?? '';
  const off = sign === '' ? 0 : sign.length === 1 ? (sign === '+' ? 1 : -1) : parseInt(sign, 10);
  return { pattern, offset: { end: m[1] === 'e', off } };
}

/**
 * Every match of a Vim pattern on the map's rune-stones, in reading order. Each row of stones is a
 * line (other tiles read as spaces); a match must start on a stone, since the Lantern only shows stones.
 * A script room's stones are a buffer, not the land's: the Searchlight does not see into them (`rooms`
 * true counts them too, to say so).
 */
export function searchHits(map: GameMap, pattern: string, rooms = false): SearchHit[] {
  const out: SearchHit[] = [];
  if (pattern === '') return out;
  const re = compilePattern(pattern);
  for (let y = 0; y < map.h; y++) {
    const line = rowText(map, y);
    if (!line.trim()) continue;
    re.lastIndex = 0;
    for (let m = re.exec(line); m; m = re.exec(line)) {
      if (m[0] === '') {
        re.lastIndex++;
        continue;
      }
      if (map.cells[y][m.index].glyph && (rooms || !roomAt(map, m.index, y))) out.push({ x: m.index, y, len: m[0].length });
      // overlapping matches count too (`/aa` in `aaa` matches twice), as Vim finds them
      re.lastIndex = m.index + 1;
    }
  }
  return out;
}

/**
 * `/` `?` `n` `N`: blink to the `count`-th match after (or before, `back`) the hero, wrapping around the
 * map as Vim's 'wrapscan' does. The landing stone must be cool and free. `from` is where the search
 * starts when that is not the hero's own tile (`*` starts from the first letter of the word it picked).
 */
export function searchMotion(
  map: GameMap,
  x: number,
  y: number,
  pattern: string,
  back: boolean,
  count = 1,
  offset: SearchOffset = { end: false, off: 0 },
  from: { x: number; y: number } = { x, y },
): Motion {
  const hits = searchHits(map, pattern);
  if (!hits.length) return fail('nomatch');
  const n = hits.length;
  let i: number;
  if (back) {
    i = n - 1;
    while (i >= 0 && !(hits[i].y < from.y || (hits[i].y === from.y && hits[i].x < from.x))) i--;
    if (i < 0) i = n - 1;
    i = (((i - (count - 1)) % n) + n) % n;
  } else {
    i = hits.findIndex((h) => h.y > from.y || (h.y === from.y && h.x > from.x));
    if (i < 0) i = 0;
    i = (i + count - 1) % n;
  }
  const h = hits[i];
  const tx = (offset.end ? h.x + h.len - 1 : h.x) + offset.off;
  const c = cellAt(map, tx, h.y);
  if (!c?.glyph) return fail('offstone', { x: tx, y: h.y });
  return jumpTo(map, x, y, tx, h.y);
}

const KEYWORD = /[A-Za-z0-9_]/;

/**
 * What `*` and `#` search for: the keyword under the hero, or the next one after him on the row, with the
 * column of its first letter. Vim searches from that letter, so the occurrence picked is never the one found.
 */
export function keywordAt(map: GameMap, x: number, y: number): { word: string; x: number } | null {
  const line = rowText(map, y);
  let i = x;
  while (i < line.length && !KEYWORD.test(line[i])) i++;
  if (i >= line.length) return null;
  let a = i;
  while (a > 0 && KEYWORD.test(line[a - 1])) a--;
  let b = i;
  while (b + 1 < line.length && KEYWORD.test(line[b + 1])) b++;
  return { word: line.slice(a, b + 1), x: a };
}

/** The keyword `*` and `#` search for (see keywordAt). */
export function wordAt(map: GameMap, x: number, y: number): string | null {
  return keywordAt(map, x, y)?.word ?? null;
}
