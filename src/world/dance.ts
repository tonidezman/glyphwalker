/**
 * The Waggle Dance: the world's macros. `qa` records the keys you type into register a (`qA` adds to
 * it) until `q`; `@a` plays them back as if typed again, `@@` plays the last register played, and a
 * count plays it that many times. As in Vim the playback stops at the first key that fails.
 *
 * Hive drones copy every move of a dance played back where they can see it (never a plain walk), from
 * wherever they hover; a drone that bumps just waits for the next move. When drones rest in every
 * cradle of a wax wall, the wall melts for good. Pure: the scene and the headless walker share it.
 */
import { meltFlag, resolveMotion, type Ent, type GameMap } from './logic';

/** Dances as the save keeps them: Vim keeps its registers between sessions too. */
export interface DanceBook {
  dances?: Record<string, string[]>;
  /** The register `@@` plays. */
  lastDance?: string;
}

/** The most keys one playback may send, recursion included: a dance that calls itself forever stops here. */
export const MAX_PLAYBACK = 4000;

/** Recording a dance into a register. */
export class Recorder {
  /** The register being recorded into (always lowercase), or null. */
  reg: string | null = null;
  private keys: string[] = [];
  private append = false;

  start(name: string) {
    this.reg = name.toLowerCase();
    this.append = name !== this.reg;
    this.keys = [];
  }

  /** A key the player typed while recording (keys a playback sends are never recorded). */
  feed(tok: string) {
    if (this.reg !== null) this.keys.push(tok);
  }

  /** Stop, and keep the dance without the `q` that stopped it. Returns the register, or null if none was recording. */
  stop(book: DanceBook): string | null {
    const reg = this.reg;
    if (reg === null) return null;
    const keys = this.keys[this.keys.length - 1] === 'q' ? this.keys.slice(0, -1) : this.keys;
    const dances = (book.dances ??= {});
    dances[reg] = this.append ? [...(dances[reg] ?? []), ...keys] : keys;
    this.reg = null;
    this.keys = [];
    return reg;
  }
}

export type Playback = { ok: true; reg: string; keys: string[] } | { ok: false; error: string };

/** The keys `@{name}` sends (`@@`: the last register played), `count` times over. */
export function playback(book: DanceBook, name: string, count: number): Playback {
  const reg = name === '@' ? book.lastDance : name.toLowerCase();
  if (!reg) return { ok: false, error: 'E748: No previously used register' };
  const keys = book.dances?.[reg];
  if (!keys?.length) return { ok: false, error: `Register ${reg} is empty. Record a dance with \`q${reg}\` first.` };
  book.lastDance = reg;
  const out: string[] = [];
  for (let i = 0; i < count && out.length < MAX_PLAYBACK; i++) out.push(...keys);
  return { ok: true, reg, keys: out };
}

/** A dance as `:registers` shows it: special keys in Vim's notation. */
export function danceText(keys: readonly string[]): string {
  return keys.map((k) => (k === ' ' ? '<Space>' : k)).join('');
}

/* ---------- drones ---------- */

/** How far a drone sees: a dancer within this many columns and rows of it, or of its post. */
export const SIGHT = 8;

const isDrone = (e: Ent) => e.def.t === 'drone' && !e.gone;

/** Does this drone see a dancer at (x, y)? */
export function sees(d: Ent, x: number, y: number): boolean {
  const near = (ax: number, ay: number) => Math.abs(ax - x) <= SIGHT && Math.abs(ay - y) <= SIGHT;
  return near(d.x, d.y) || near(d.ox, d.oy);
}

/** A drone whose wax has melted rests in its cradle and dances no more. */
export function resting(map: GameMap, d: Ent, flags: readonly string[]): boolean {
  const def = d.def;
  if (def.t !== 'drone') return false;
  const cradle = map.ents.find((c) => c.id === def.cradle);
  return cradle?.def.t === 'cradle' && flags.includes(meltFlag(cradle.def.melts));
}

/** The drones that will copy a dance played back from (x, y). */
export function watchers(map: GameMap, x: number, y: number, flags: readonly string[]): Ent[] {
  return map.ents.filter((d) => isDrone(d) && !resting(map, d, flags) && sees(d, x, y));
}

/**
 * One move of a dance, copied by each watching drone from where it hovers. Steps come one at a time
 * (`3j` is three moves), every other motion with its count. A drone that bumps stays put. Returns the drones that moved.
 */
export function follow(map: GameMap, drones: readonly Ent[], key: string, arg = '', count = 1): Ent[] {
  const moved: Ent[] = [];
  for (const d of drones) {
    const m = resolveMotion(map, d.x, d.y, key, arg, count);
    if (!m.ok) continue;
    d.x = m.x;
    d.y = m.y;
    moved.push(d);
  }
  return moved;
}

/** The cradles that hold a wax wall shut. */
export function cradlesOf(map: GameMap, wax: Ent): Ent[] {
  return map.ents.filter((c) => c.def.t === 'cradle' && c.def.melts === wax.id);
}

/** Wax walls whose every cradle now holds a drone: they melt (flag set, wall gone). Returns them. */
export function melt(map: GameMap, flags: string[]): Ent[] {
  const out: Ent[] = [];
  for (const w of map.ents) {
    if (w.def.t !== 'wax' || flags.includes(meltFlag(w.id))) continue;
    const cradles = cradlesOf(map, w);
    if (!cradles.length || !cradles.every((c) => map.ents.some((d) => isDrone(d) && d.x === c.x && d.y === c.y))) continue;
    flags.push(meltFlag(w.id));
    w.gone = true;
    out.push(w);
  }
  return out;
}

/** Drones that have lost sight of the hero fly back to their posts (resting ones stay). Returns those that left. */
export function homing(map: GameMap, x: number, y: number, flags: readonly string[]): Ent[] {
  const out: Ent[] = [];
  for (const d of map.ents) {
    if (!isDrone(d) || resting(map, d, flags) || sees(d, x, y) || (d.x === d.ox && d.y === d.oy)) continue;
    d.x = d.ox;
    d.y = d.oy;
    out.push(d);
  }
  return out;
}
