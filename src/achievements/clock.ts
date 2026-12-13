/**
 * Play time, counted the way a keyboard-only game can measure it: a minute in which at least one key was
 * pressed is a minute played. Also counts the days played and every key pressed. A passive listener started
 * once (startPlayClock); it never stops a key or changes what the game does with it.
 */
import { isRecord, readJson, writeJson } from './storage';

export const CLOCK_KEY = 'glyphwalker.playtime.v1';
/** Keys pressed between writes; the minute changing writes too. */
const WRITE_EVERY = 20;

export interface PlayClock {
  minutes: number;
  days: number;
  keys: number;
}

interface Live extends PlayClock {
  /** The minute and the local day of the last key (0: none yet). */
  lastMin: number;
  lastDay: number;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const MINUTE = 60_000;

/** The local calendar day, as a day count (a player's day ends at their midnight). */
export function localDay(ms: number): number {
  const d = new Date(ms);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/** One key pressed at `nowMs` (pure). */
export function press(c: Live, nowMs: number): Live {
  const min = Math.floor(nowMs / MINUTE);
  const day = localDay(nowMs);
  return {
    keys: c.keys + 1,
    minutes: c.minutes + (min !== c.lastMin ? 1 : 0),
    days: c.days + (day !== c.lastDay ? 1 : 0),
    lastMin: min,
    lastDay: day,
  };
}

function load(): Live {
  const o = readJson(CLOCK_KEY);
  if (!isRecord(o) || o.v !== 1) return { minutes: 0, days: 0, keys: 0, lastMin: 0, lastDay: 0 };
  return { minutes: num(o.minutes), days: num(o.days), keys: num(o.keys), lastMin: num(o.lastMin), lastDay: num(o.lastDay) };
}

/**
 * The stored clock with this tab's own presses since its last write (`own`) added (pure). Another tab may have
 * written in between: its progress stays, and a minute (or a day) both tabs played counts once. `live` is this
 * tab's clock, for the minute and day of its last key.
 */
export function mergeClock(stored: Live, live: Live, own: PlayClock): Live {
  const sameMin = own.minutes > 0 && stored.lastMin === live.lastMin ? 1 : 0;
  const sameDay = own.days > 0 && stored.lastDay === live.lastDay ? 1 : 0;
  return {
    keys: stored.keys + own.keys,
    minutes: stored.minutes + own.minutes - sameMin,
    days: stored.days + own.days - sameDay,
    lastMin: Math.max(stored.lastMin, live.lastMin),
    lastDay: Math.max(stored.lastDay, live.lastDay),
  };
}

let live: Live | null = null;
/** What this tab has counted since its last write that storage kept. */
let own: PlayClock = { minutes: 0, days: 0, keys: 0 };
let unsaved = 0;

/** The clock as it stands (including presses not yet written, and whatever other tabs have written). */
export function loadClock(): PlayClock {
  const c = live ? mergeClock(load(), live, own) : load();
  return { minutes: c.minutes, days: c.days, keys: c.keys };
}

/** Set once the page is about to reload over replaced or erased data (see haltPlayClock): nothing more is counted. */
let halted = false;

function flush() {
  if (halted || !live || !unsaved) return;
  unsaved = 0;
  // re-read what is stored first: a second tab's minutes and keys are added to, never written over
  const merged = mergeClock(load(), live, own);
  if (!writeJson(CLOCK_KEY, { v: 1, ...merged })) return; // kept in `own` for the next write
  live = merged;
  own = { minutes: 0, days: 0, keys: 0 };
}

function onKey(e: KeyboardEvent) {
  if (halted || e.repeat || e.metaKey) return;
  const before = live ?? load();
  live = press(before, Date.now());
  own = { keys: own.keys + 1, minutes: own.minutes + live.minutes - before.minutes, days: own.days + live.days - before.days };
  unsaved++;
  if (live.lastMin !== before.lastMin || unsaved >= WRITE_EVERY) flush();
}

let started = false;

/** Start counting (once; a no-op outside the browser). */
export function startPlayClock(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('keydown', onKey, { capture: true, passive: true });
  window.addEventListener('pagehide', flush);
}

/**
 * Stop counting for the rest of this page's life, dropping whatever was counted but not yet written. The save data
 * screen calls it when a backup replaces everything, or everything is erased, just before the page reloads: the
 * page's last write (on pagehide) must not bring the old numbers back.
 */
export function haltPlayClock(): void {
  halted = true;
  live = null;
  own = { minutes: 0, days: 0, keys: 0 };
  unsaved = 0;
}
