/**
 * Save backups (src/core/backup.ts) and the Save data screen that offers them (src/ui/savedata.ts): an export reads
 * back to exactly what was stored, a restore puts exactly that back (and nothing outside the game's own keys is
 * ever read, written or erased), anything that is not a whole save is refused with a reason, and the screen
 * replaces or erases nothing until the player presses y.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  backupFileName,
  backupText,
  collectEntries,
  describeBackup,
  eraseGameData,
  gameKeys,
  makeBackup,
  MAX_BACKUP_CHARS,
  parseBackup,
  restoreBackup,
  type Backup,
  type KeyStore,
} from '../src/core/backup';
import { newSave } from '../src/core/save';
import { DATA_ACTIONS, SaveDataScreen, type SaveDataDeps } from '../src/ui/savedata';
import { installDom, MemoryStorage } from './platform-dom';

/** A storage holding `entries`. */
function storeOf(entries: Record<string, string>): MemoryStorage {
  const s = new MemoryStorage();
  for (const [k, v] of Object.entries(entries)) s.setItem(k, v);
  return s;
}

const all = (s: KeyStore) => {
  const out: Record<string, string> = {};
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i)!;
    out[k] = s.getItem(k)!;
  }
  return out;
};

/** A profile part way through Act II, plus a neighbour's entry (a GitHub Pages origin is shared). */
const PROFILE: Record<string, string> = {
  'glyphwalker.save.v2': JSON.stringify({ ...newSave('hard'), map: 'grep', flags: ['intro', 'act2'] }),
  'glyphwalker.settings': JSON.stringify({ textScale: 125, calm: true }),
  'glyphwalker.achievements.v1': JSON.stringify({ v: 1, earned: { 'first-squash': 1, 'first-crit': 2, 'crits-50': 3 }, seen: 0 }),
  'glyphwalker.playtime.v1': JSON.stringify({ v: 1, minutes: 192, days: 4, keys: 12345, lastMin: 1, lastDay: 1 }),
  'glyphwalker.freeplay': 'easy',
  'glyphwalker.tip.seal': '1',
  'glyphwalker.arena.v1': '420',
  'another-project.token': 'not ours',
};

const NOW = new Date(2026, 11, 13, 14, 5);

describe('a backup', () => {
  it('holds every glyphwalker. entry as stored, and nothing else', () => {
    const store = storeOf(PROFILE);
    const b = makeBackup(store, NOW);
    expect(b).toMatchObject({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exported: NOW.toISOString() });
    expect(Object.keys(b.entries)).toEqual(Object.keys(PROFILE).filter((k) => k.startsWith('glyphwalker.')).sort());
    for (const [k, v] of Object.entries(b.entries)) expect(v).toBe(PROFILE[k]);
    expect(gameKeys(store)).not.toContain('another-project.token');
    // a bare prefix is no game key
    expect(collectEntries(storeOf({ 'glyphwalker.': 'x' }))).toEqual({});
  });

  it('is named for the day it was made, by the player\'s own calendar', () => {
    expect(backupFileName(NOW)).toBe('glyphwalker-save-2026-12-13.json');
    expect(backupFileName(new Date(2027, 0, 5, 0, 1))).toBe('glyphwalker-save-2027-01-05.json');
  });

  it('round trip: exported, read back and restored into another browser, it is the same profile', () => {
    const text = backupText(makeBackup(storeOf(PROFILE), NOW));
    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    // the other browser has a different game in progress, an entry the backup lacks, and a neighbour of its own
    const other = storeOf({ 'glyphwalker.save.v2': JSON.stringify(newSave('easy')), 'glyphwalker.golf.v1': '{"h1":4}', 'someone.else': 'keep' });
    expect(restoreBackup(other, parsed.backup)).toEqual({ ok: true, written: 7 });
    const after = all(other);
    for (const [k, v] of Object.entries(PROFILE)) if (k.startsWith('glyphwalker.')) expect(after[k]).toBe(v);
    expect(after['glyphwalker.golf.v1']).toBeUndefined();
    expect(after['someone.else']).toBe('keep');
    expect(after['another-project.token']).toBeUndefined();
    // and exported again, it is the very same file
    expect(backupText(makeBackup(other, NOW))).toBe(text);
  });

  it('erasing removes every game key and only those', () => {
    const store = storeOf(PROFILE);
    expect(eraseGameData(store)).toBe(7);
    expect(all(store)).toEqual({ 'another-project.token': 'not ours' });
  });

  it('a restore the browser refuses part way puts back what was there: all or nothing', () => {
    const store = storeOf({ 'glyphwalker.save.v2': JSON.stringify(newSave('easy')), 'glyphwalker.freeplay': 'easy' });
    const before = all(store);
    const parsed = parseBackup(backupText(makeBackup(storeOf(PROFILE), NOW)));
    if (!parsed.ok) throw new Error(parsed.why);
    // a quota with room for what is there now, and not for the bigger profile coming in
    const size = (s: Record<string, string>) => Object.entries(s).reduce((n, [k, v]) => n + k.length + v.length, 0);
    const quota = size(before) + 100;
    const real = store.setItem;
    store.setItem = (k: string, v: string) => {
      const next = { ...all(store), [k]: v };
      if (size(next) > quota) throw new DOMException('full', 'QuotaExceededError');
      real(k, v);
    };
    expect(size(parsed.backup.entries)).toBeGreaterThan(quota);
    const r = restoreBackup(store, parsed.backup);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.why).toMatch(/Nothing was changed/);
    expect(all(store)).toEqual(before);
  });
});

describe('reading a file that may not be a save', () => {
  const good = (): Backup => makeBackup(storeOf(PROFILE), NOW);
  const textWith = (patch: Record<string, unknown>) => JSON.stringify({ ...good(), ...patch });
  const why = (text: string) => {
    const p = parseBackup(text);
    return p.ok ? 'accepted' : p.why;
  };

  it('refuses files that are not saves at all', () => {
    expect(why('hello')).toMatch(/not a Glyphwalker save/);
    expect(why('')).toMatch(/not a Glyphwalker save/);
    expect(why('[1, 2, 3]')).toMatch(/not a Glyphwalker save/);
    expect(why('{"name": "some other app", "entries": {}}')).toMatch(/not a Glyphwalker save/);
    expect(why(JSON.stringify({ ...good(), format: 'vimgolf' }))).toMatch(/not a Glyphwalker save/);
    expect(why('x'.repeat(MAX_BACKUP_CHARS + 1))).toMatch(/too big/);
  });

  it('refuses a save that is cut short, damaged or edited by hand, saying so', () => {
    const text = backupText(good());
    expect(why(text.slice(0, text.length / 2))).toMatch(/damaged \(it is cut short or mangled\)/);
    expect(why(textWith({ version: undefined }))).toMatch(/damaged \(its version is missing\)/);
    expect(why(textWith({ version: 'one' }))).toMatch(/damaged/);
    expect(why(textWith({ entries: undefined }))).toMatch(/damaged \(its entries are missing\)/);
    expect(why(textWith({ entries: ['a'] }))).toMatch(/damaged \(its entries are missing\)/);
    expect(why(textWith({ entries: { ...good().entries, 'evil.key': 'x' } }))).toMatch(/not Glyphwalker's/);
    // a key JSON.parse keeps as its own (never the object's prototype) is still no game key
    expect(why(backupText(good()).replace('"entries": {', '"entries": {\n    "__proto__": "x",'))).toMatch(/not Glyphwalker's/);
    expect(why(textWith({ entries: { ...good().entries, 'glyphwalker.audio': 7 } }))).toMatch(/glyphwalker\.audio is not text/);
    expect(why(textWith({ entries: { ...good().entries, 'glyphwalker.golf.v1': '{"h1":' } }))).toMatch(/glyphwalker\.golf\.v1 does not read/);
    expect(why(textWith({ entries: { ...good().entries, 'glyphwalker.save.v2': '{"version":3,"map":"hamlet"}' } }))).toMatch(/its adventure does not read/);
    expect(why(textWith({ entries: { ...good().entries, 'glyphwalker.save.v2': 'hamlet' } }))).toMatch(/its adventure does not read/);
  });

  it('refuses an empty save and one from a newer game', () => {
    expect(why(textWith({ entries: {} }))).toMatch(/empty/);
    expect(why(textWith({ version: BACKUP_VERSION + 1 }))).toMatch(/newer Glyphwalker/);
  });

  it('takes plain values as they are (a mode name, a 1, a number) and keeps a backup without an adventure', () => {
    const p = parseBackup(textWith({ entries: { 'glyphwalker.freeplay': 'hard', 'glyphwalker.howto': '1', 'glyphwalker.arena.v1': '99' } }));
    expect(p.ok).toBe(true);
  });
});

describe('what the restore card says about a backup', () => {
  it('when it was made, its adventure, its achievements and time played', () => {
    const b = makeBackup(storeOf(PROFILE), NOW);
    expect(describeBackup(b, (m) => (m === 'grep' ? 'Lantern Lake' : undefined))).toEqual([
      'Exported 13 Dec 2026',
      'An adventure in Lantern Lake, Act II, on Hard',
      '3 achievements · 3h 12m played',
    ]);
  });

  it('a backup with no adventure says so, and a finished one says every act is cleared', () => {
    expect(describeBackup({ ...makeBackup(storeOf({ 'glyphwalker.freeplay': 'easy' }), NOW) })).toEqual(['Exported 13 Dec 2026', 'No adventure in progress']);
    const done = makeBackup(storeOf({ 'glyphwalker.save.v2': JSON.stringify({ ...newSave('easy'), flags: ['act2', 'act2:done', 'act3:done'] }) }), NOW);
    expect(describeBackup(done)[1]).toBe('An adventure in progress, every act cleared, on Easy');
  });
});

/* ---------- the screen ---------- */

function screen(entries: Record<string, string> | null = PROFILE) {
  const store = entries ? storeOf(entries) : null;
  const calls = { downloads: [] as { name: string; text: string }[], picks: 0, restarts: 0, sounds: [] as string[], changed: 0 };
  let onText: ((t: string) => void) | null = null;
  let onError: ((why: string) => void) | null = null;
  const deps: SaveDataDeps = {
    store: () => store,
    download: (name, text) => (calls.downloads.push({ name, text }), true),
    pick: (t, e) => {
      calls.picks++;
      onText = t;
      onError = e;
      return true;
    },
    restart: () => void calls.restarts++,
    now: () => NOW,
    nameOf: (m) => (m === 'grep' ? 'Lantern Lake' : undefined),
    sfx: (n) => void calls.sounds.push(n),
    changed: () => void calls.changed++,
  };
  const s = new SaveDataScreen(deps);
  const keys = (...ks: string[]) => ks.map((k) => s.key(k));
  /** The player picks a file with this text. */
  const choose = (text: string) => onText!(text);
  const unreadable = (why: string) => onError!(why);
  return { s, store, calls, keys, choose, unreadable };
}

const goodFile = () => backupText(makeBackup(storeOf({ ...PROFILE, 'glyphwalker.freeplay': 'hardcore' }), NOW));

describe('the Save data screen', () => {
  it('offers export, import and erase, with what each does', () => {
    const { s } = screen();
    expect(DATA_ACTIONS.map((a) => a.label)).toEqual(['Export save', 'Import save', 'Erase all data']);
    const html = s.html();
    for (const a of DATA_ACTIONS) expect(html).toContain(a.label);
    expect(html).toContain(DATA_ACTIONS[0].help);
    expect(html).toMatch(/Safari/);
  });

  it('Export save downloads the dated file of everything stored, and says where it went', () => {
    const { s, calls, keys } = screen();
    keys('<CR>');
    expect(calls.downloads).toHaveLength(1);
    expect(calls.downloads[0].name).toBe('glyphwalker-save-2026-12-13.json');
    const p = parseBackup(calls.downloads[0].text);
    expect(p.ok && p.backup.entries['glyphwalker.settings']).toBe(PROFILE['glyphwalker.settings']);
    expect(s.html()).toContain('Saved glyphwalker-save-2026-12-13.json to your downloads');
  });

  it('Import save refuses a file that is not a save, with its reason, and changes nothing', () => {
    const { s, store, calls, keys, choose, unreadable } = screen();
    keys('j', '<CR>');
    expect(calls.picks).toBe(1);
    choose('{"not": "a save"}');
    expect(s.step.kind).toBe('list');
    expect(s.html()).toContain('not a Glyphwalker save');
    expect(s.html()).toContain('o-help err');
    expect(calls.sounds.at(-1)).toBe('locked');
    keys('<CR>');
    unreadable('That file could not be read.');
    expect(s.html()).toContain('could not be read');
    expect(all(store!)).toEqual(PROFILE);
    expect(calls.restarts).toBe(0);
  });

  it('Import save describes a good file and replaces nothing until y; n keeps what is here', () => {
    const { s, store, calls, keys, choose } = screen();
    keys('j', '<CR>');
    choose(goodFile());
    expect(s.step.kind).toBe('import');
    expect(calls.changed).toBe(1);
    const card = s.html();
    expect(card).toContain('Restore this save?');
    expect(card).toContain('Exported 13 Dec 2026');
    expect(card).toContain('An adventure in Lantern Lake, Act II, on Hard');
    expect(card).toMatch(/<kbd>y<\/kbd>.*<kbd>n<\/kbd>/s);
    // keys that are not y change nothing
    keys('<CR>', 'j', 'l', ' ');
    expect(all(store!)).toEqual(PROFILE);
    keys('n');
    expect(s.step.kind).toBe('list');
    expect(s.html()).toContain('Nothing was changed.');
    expect(all(store!)).toEqual(PROFILE);
    expect(calls.restarts).toBe(0);
  });

  it('y restores the file whole and starts the game again from it', () => {
    const { s, store, calls, keys, choose } = screen();
    keys('j', '<CR>');
    choose(goodFile());
    keys('y');
    expect(store!.getItem('glyphwalker.freeplay')).toBe('hardcore');
    expect(store!.getItem('another-project.token')).toBe('not ours');
    expect(calls.restarts).toBe(1);
    expect(s.html()).toContain('Save restored');
    // while it restarts, keys do nothing
    expect(keys('q', 'y', '<CR>')).toEqual(['stay', 'stay', 'stay']);
    expect(calls.restarts).toBe(1);
  });

  it('Erase all data asks first: n erases nothing, y erases every game key and starts again', () => {
    const { s, store, calls, keys } = screen();
    keys('k', '<CR>');
    expect(s.step.kind).toBe('erase');
    expect(s.html()).toContain('Erase all data?');
    keys('<CR>', 'x');
    expect(all(store!)).toEqual(PROFILE);
    keys('n');
    expect(s.html()).toContain('Nothing was erased.');
    expect(all(store!)).toEqual(PROFILE);
    keys('<CR>', 'y');
    expect(all(store!)).toEqual({ 'another-project.token': 'not ours' });
    expect(calls.restarts).toBe(1);
    expect(s.html()).toContain('Everything is erased');
  });

  it('Esc, q and h leave it; a file picked after it was left is dropped', () => {
    for (const k of ['q', '<Esc>', 'h']) expect(screen().keys(k)).toEqual(['back']);
    const { s, keys, choose, calls } = screen();
    keys('j', '<CR>');
    s.close();
    choose(goodFile());
    expect(s.step.kind).toBe('list');
    expect(calls.changed).toBe(0);
  });

  it('without storage (a locked-down private window) it says so instead of failing', () => {
    const { s, calls, keys } = screen(null);
    keys('<CR>');
    expect(calls.downloads).toEqual([]);
    expect(s.html()).toMatch(/no storage here/);
  });
});

describe('the play clock after a restore or an erase', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('writes nothing more once halted, so the page\'s last write cannot bring old numbers back', async () => {
    const { window: win, storage } = installDom();
    vi.resetModules();
    const clock = await import('../src/achievements/clock');
    clock.startPlayClock();
    for (let i = 0; i < 5; i++) win.dispatch('keydown', { key: 'j', repeat: false, metaKey: false });
    clock.haltPlayClock();
    storage.removeItem(clock.CLOCK_KEY);
    win.dispatch('pagehide');
    win.dispatch('keydown', { key: 'j', repeat: false, metaKey: false });
    win.dispatch('pagehide');
    expect(storage.getItem(clock.CLOCK_KEY)).toBeNull();
  });
});
