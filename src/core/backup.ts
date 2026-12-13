/**
 * Save backups: every entry Glyphwalker keeps in the browser's localStorage (all of them under `glyphwalker.`),
 * written out as a dated JSON file and read back in. Nothing here touches the page or the network: the storage is
 * passed in (tests use a Map), and src/ui/savedata.ts does the browser's part (the download link, the file picker).
 *
 * The prefix is a boundary as much as a name: a GitHub Pages site shares its origin, and so its localStorage, with
 * every other project page of the same account, so a backup never reads, writes or erases a key outside it.
 */
import { DIFFICULTY_INFO, type Difficulty } from '../rules';

export const STORAGE_PREFIX = 'glyphwalker.';
/** What a backup file says it is, and the shape this game writes (a later shape bumps the version). */
export const BACKUP_FORMAT = 'glyphwalker-save';
export const BACKUP_VERSION = 1;
/** Far more than any profile holds (a long-played one is a few hundred KB): a bigger file is not a save. */
export const MAX_BACKUP_CHARS = 6_000_000;
const MAX_ENTRIES = 2000;
const MAX_KEY_CHARS = 200;

/** The part of the Web Storage interface a backup needs. */
export interface KeyStore {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  /** When the file was made (an ISO 8601 time). */
  exported: string;
  /** Every `glyphwalker.` entry, exactly as stored. */
  entries: Record<string, string>;
}

export type Parsed = { ok: true; backup: Backup } | { ok: false; why: string };

/** Is `key` one of the game's own entries? */
export const isGameKey = (key: string): boolean => key.startsWith(STORAGE_PREFIX) && key.length > STORAGE_PREFIX.length;

/** The game's keys in `store`, sorted. */
export function gameKeys(store: KeyStore): string[] {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k !== null && isGameKey(k)) keys.push(k);
  }
  return keys.sort();
}

/** Every entry the game keeps in `store`. */
export function collectEntries(store: KeyStore): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of gameKeys(store)) {
    const v = store.getItem(k);
    if (v !== null) out[k] = v;
  }
  return out;
}

export function makeBackup(store: KeyStore, now: Date = new Date()): Backup {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exported: now.toISOString(), entries: collectEntries(store) };
}

/** The file's text: indented, so a curious player can read it. */
export const backupText = (b: Backup): string => `${JSON.stringify(b, null, 2)}\n`;

const pad = (n: number) => String(n).padStart(2, '0');

/** `glyphwalker-save-2026-12-13.json`, dated by the player's own calendar. */
export function backupFileName(now: Date = new Date()): string {
  return `glyphwalker-save-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Does a stored value that is meant to be JSON (it opens with { or [) still read as JSON? */
function readsBack(value: string): boolean {
  const t = value.trimStart();
  if (t[0] !== '{' && t[0] !== '[') return true;
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}

const NOT_A_SAVE = 'That file is not a Glyphwalker save. Choose a .json file made by Export save.';
const damaged = (what: string) => `That save file is damaged (${what}), so nothing was restored.`;

/**
 * Read a backup file's text. Anything that is not a save this game can restore whole is refused with a sentence
 * for the player: a different file, a damaged or hand-edited one, one from a newer version, an empty one.
 */
export function parseBackup(text: string): Parsed {
  if (text.length > MAX_BACKUP_CHARS) return { ok: false, why: 'That file is far too big to be a Glyphwalker save.' };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, why: text.includes(BACKUP_FORMAT) ? damaged('it is cut short or mangled') : NOT_A_SAVE };
  }
  if (!isRecord(data) || data.format !== BACKUP_FORMAT) return { ok: false, why: NOT_A_SAVE };
  const { version, exported, entries } = data;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return { ok: false, why: damaged('its version is missing') };
  if (version > BACKUP_VERSION) return { ok: false, why: 'That save comes from a newer Glyphwalker. Update the game, then import it again.' };
  if (!isRecord(entries)) return { ok: false, why: damaged('its entries are missing') };
  const keys = Object.keys(entries);
  if (keys.length === 0) return { ok: false, why: 'That save is empty: there is nothing in it to restore.' };
  if (keys.length > MAX_ENTRIES) return { ok: false, why: damaged('it holds far too many entries') };
  const out: Record<string, string> = {};
  for (const k of keys.sort()) {
    const v = entries[k];
    if (!isGameKey(k) || k.length > MAX_KEY_CHARS) return { ok: false, why: damaged(`it holds an entry that is not Glyphwalker's`) };
    if (typeof v !== 'string') return { ok: false, why: damaged(`${k} is not text`) };
    if (!readsBack(v)) return { ok: false, why: damaged(`${k} does not read`) };
    out[k] = v;
  }
  // the adventure is what a player would miss most: it must be one the game can load
  const save = out['glyphwalker.save.v2'];
  if (save !== undefined && !isAdventure(save)) return { ok: false, why: damaged('its adventure does not read') };
  return { ok: true, backup: { format: BACKUP_FORMAT, version, exported: typeof exported === 'string' ? exported : '', entries: out } };
}

function isAdventure(raw: string): boolean {
  try {
    const s: unknown = JSON.parse(raw);
    return isRecord(s) && s.version === 2 && typeof s.map === 'string';
  } catch {
    return false;
  }
}

/** Remove every game key from `store` (never another's). Returns how many went. */
export function eraseGameData(store: KeyStore): number {
  const keys = gameKeys(store);
  for (const k of keys) store.removeItem(k);
  return keys.length;
}

/**
 * Replace everything the game keeps in `store` with the backup's entries. If storage refuses a write part way
 * (it is full, or blocked), what was there before is put back and the result says so: a restore is all or nothing.
 */
export function restoreBackup(store: KeyStore, b: Backup): { ok: true; written: number } | { ok: false; why: string } {
  const before = collectEntries(store);
  try {
    eraseGameData(store);
    for (const [k, v] of Object.entries(b.entries)) if (isGameKey(k)) store.setItem(k, v);
    return { ok: true, written: Object.keys(b.entries).filter(isGameKey).length };
  } catch {
    try {
      eraseGameData(store);
      for (const [k, v] of Object.entries(before)) store.setItem(k, v);
    } catch {
      /* the browser refuses even the old entries: nothing more can be done from here */
    }
    return { ok: false, why: 'This browser would not store the save (its storage may be full or blocked). Nothing was changed.' };
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Minutes as the Profile writes time played: '7m', '1h 5m'. */
const playTime = (mins: number) => (mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`);

function json(b: Backup, key: string): unknown {
  const raw = b.entries[key];
  if (raw === undefined) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

/**
 * A few facts about what a backup holds, for the card that asks before restoring it: when it was made, its
 * adventure (`nameOf` names a map), its achievements and time played.
 */
export function describeBackup(b: Backup, nameOf: (map: string) => string | undefined = () => undefined): string[] {
  const facts: string[] = [];
  const t = new Date(b.exported);
  if (b.exported && !Number.isNaN(t.getTime())) facts.push(`Exported ${t.getDate()} ${MONTHS[t.getMonth()]} ${t.getFullYear()}`);
  const save = json(b, 'glyphwalker.save.v2');
  if (isRecord(save) && typeof save.map === 'string') {
    const flags = Array.isArray(save.flags) ? save.flags : [];
    const act = flags.includes('act3:done') ? 'every act cleared' : flags.includes('act2:done') ? 'Act III' : flags.includes('act2') ? 'Act II' : 'Act I';
    const mode = DIFFICULTY_INFO[save.difficulty as Difficulty]?.name;
    facts.push(`An adventure in ${nameOf(save.map) ?? 'progress'}, ${act}${mode ? `, on ${mode}` : ''}`);
  } else facts.push('No adventure in progress');
  const earned = json(b, 'glyphwalker.achievements.v1');
  const n = isRecord(earned) && isRecord(earned.earned) ? Object.keys(earned.earned).length : 0;
  const clock = json(b, 'glyphwalker.playtime.v1');
  const mins = isRecord(clock) && typeof clock.minutes === 'number' && clock.minutes > 0 ? Math.floor(clock.minutes) : 0;
  const more = [n ? `${n} ${n === 1 ? 'achievement' : 'achievements'}` : '', mins ? `${playTime(mins)} played` : ''].filter(Boolean);
  if (more.length) facts.push(more.join(' · '));
  return facts;
}
