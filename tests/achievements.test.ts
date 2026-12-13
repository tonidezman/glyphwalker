import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACHIEVEMENTS_KEY, checkAchievements, listAchievements, loadEarned, markSeen, newlyEarned, toastText } from '../src/achievements';
import { badgeHtml } from '../src/achievements/badge';
import { localDay, mergeClock, press } from '../src/achievements/clock';
import { factsOf, regionFacts } from '../src/achievements/facts';
import { blankLifetime, lifetimeTotals, LIFETIME_KEY, loadLifetime, observe } from '../src/achievements/lifetime';
import { ACHIEVEMENTS, GROUPS, progressOf } from '../src/achievements/list';
import { bestAcrossTees, type Stores } from '../src/achievements/stores';
import { newSave, type SaveData } from '../src/core/save';
import { COURSES } from '../src/golf/holes';
import { medalLine } from '../src/golf/medals';
import { blankEntry, encodeLedger, LEDGER_KEY, type Ledger } from '../src/learn/ledger';
import { SKILLS } from '../src/learn/skills';
import { blankTally } from '../src/learn/tally';
import type { DailyBook, DayRecord } from '../src/modes/daily/record';
import type { RunRecord } from '../src/modes/gauntlet/history';
import { utcDay } from '../src/modes/shared/day';
import { parseMap } from '../src/world/logic';
import { MAPS } from '../src/world/maps';

class MemoryStorage {
  m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
}

const NOW = Date.UTC(2026, 11, 12, 9);
const TODAY = utcDay(new Date(NOW));

/** A snapshot of an empty profile, with some stores replaced. */
function stores(over: Partial<Stores> = {}): Stores {
  return {
    now: NOW,
    save: null,
    lifetime: blankLifetime(),
    clock: { minutes: 0, days: 0, keys: 0 },
    golf: {},
    golfDaily: { streak: 0, longest: 0 },
    arena: {},
    daily: { days: {}, best: 0 },
    runs: [],
    ledger: { skills: {} },
    tally: blankTally(),
    katas: { best: {}, passed: {} },
    placement: null,
    ...over,
  };
}

const earned = (s: Stores) => new Set(newlyEarned(factsOf(s), {}).map((a) => a.id));

function adventure(over: Partial<SaveData> = {}): SaveData {
  return { ...newSave('medium'), ...over };
}

/** Entity ids of a map's entities that pass a test. */
const entsOf = (map: string, test: (d: ReturnType<typeof parseMap>['ents'][number]['def']) => boolean) =>
  parseMap(MAPS[map]).ents.filter((e) => test(e.def)).map((e) => e.id);
const wardenOf = (map: string) => entsOf(map, (d) => d.t === 'bug' && !!d.warden)[0];

const solvedDay = (keys = 10, par = 12): DayRecord => [
  { keys, par, ms: 30_000, solved: true },
  { keys, par, ms: 30_000, solved: true },
  { keys, par, ms: 30_000, solved: true },
];
function streak(n: number, rec: () => DayRecord = solvedDay): DailyBook {
  const days: Record<number, DayRecord> = {};
  for (let d = TODAY - n + 1; d <= TODAY; d++) days[d] = rec();
  return { days, best: 0 };
}

const run = (over: Partial<RunRecord>): RunRecord => ({ seed: 1, pool: 1, difficulty: 'medium', day: TODAY, outcome: 'lost', act: 0, score: 100, ...over });

describe('the achievement list', () => {
  it('has forty or more, with unique ids, names, descriptions and badges', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(new Set(ACHIEVEMENTS.map((a) => a.name)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) {
      expect(a.description.length, a.id).toBeGreaterThan(10);
      expect(a.glyph.length, a.id).toBeGreaterThan(0);
      expect([...a.glyph].length, a.id).toBeLessThanOrEqual(4);
      // toasts format *stars* and `backticks`, so names must not hold them
      expect(a.name, a.id).not.toMatch(/[*`]/);
    }
    for (const g of GROUPS) expect(ACHIEVEMENTS.some((a) => a.group === g.id), g.id).toBe(true);
  });

  it('earns nothing on a fresh profile', () => {
    expect([...earned(stores())]).toEqual([]);
  });

  it('draws a badge with its glyph, its tier and whether it is earned', () => {
    const html = badgeHtml({ glyph: '<x>', tier: 3 }, true);
    expect(html).toContain('t3');
    expect(html).toContain(' on');
    expect(html).toContain('&lt;x&gt;');
    expect(badgeHtml({ glyph: 'x', tier: 1, color: '#fff' }, false)).toContain('--own:#fff');
  });
});

describe('derived from the adventure', () => {
  it('a first win, a warden, and a warden on Hard', () => {
    const hamlet = wardenOf('hamlet');
    const medium = earned(stores({ save: adventure({ bugs: [hamlet] }) }));
    expect(medium.has('first-squash')).toBe(true);
    expect(medium.has('warden')).toBe(true);
    expect(medium.has('warden-hard')).toBe(false);
    for (const d of ['hard', 'hardcore'] as const) expect(earned(stores({ save: adventure({ difficulty: d, bugs: [hamlet] }) })).has('warden-hard')).toBe(true);
    expect(earned(stores({ save: adventure({ difficulty: 'hard' }) })).has('warden-hard')).toBe(false);
  });

  it('a first critical, from every adventure added up', () => {
    const life = observe(blankLifetime(), { stats: { keys: 10, battles: 1, crits: 1, steps: 5, startedAt: 1000 } });
    expect(earned(stores({ lifetime: life })).has('first-crit')).toBe(true);
    expect(earned(stores()).has('first-crit')).toBe(false);
  });

  it('every hidden chest of one region', () => {
    const secrets = entsOf('hamlet', (d) => d.t === 'chest' && !!d.secret);
    expect(secrets.length).toBeGreaterThan(0);
    const all = earned(stores({ save: adventure({ chests: secrets }) }));
    expect(all.has('secret')).toBe(true);
    expect(all.has('region-secrets')).toBe(true);
    const some = earned(stores({ save: adventure({ chests: secrets.slice(1) }) }));
    expect(some.has('region-secrets')).toBe(false);
    const r = regionFacts(adventure({ chests: secrets })).find((x) => x.id === 'hamlet')!;
    expect(r.secretsFound).toBe(r.secrets);
    expect(r.reached).toBe(true);
  });

  it('the two kings of the story, and every warden', () => {
    expect(earned(stores({ save: adventure({ flags: ['act2'] }) })).has('king')).toBe(true);
    expect(earned(stores({ save: adventure({ flags: ['act2'], difficulty: 'hardcore' }) })).has('king-hardcore')).toBe(true);
    expect(earned(stores({ save: adventure({ flags: ['act2', 'act2:done'] }) })).has('archivist')).toBe(true);
    const wardens = Object.keys(MAPS).flatMap((m) => entsOf(m, (d) => d.t === 'bug' && !!d.warden));
    expect(earned(stores({ save: adventure({ bugs: wardens }) })).has('all-wardens')).toBe(true);
    expect(earned(stores({ save: adventure({ bugs: wardens.slice(1) }) })).has('all-wardens')).toBe(false);
  });
});

describe('derived from the other modes', () => {
  it('a ten-day Daily Kata streak', () => {
    const ten = earned(stores({ daily: streak(10) }));
    expect(ten.has('daily-first')).toBe(true);
    expect(ten.has('daily-3')).toBe(true);
    expect(ten.has('daily-10')).toBe(true);
    expect(ten.has('daily-perfect')).toBe(true);
    expect(earned(stores({ daily: streak(9) })).has('daily-10')).toBe(false);
    // a day with every kata over par counts toward the streak but is not flawless
    expect(earned(stores({ daily: streak(3, () => solvedDay(20, 12)) })).has('daily-perfect')).toBe(false);
  });

  it('gold on a whole course', () => {
    const course = COURSES[0];
    const gold: Record<string, number> = {};
    for (const h of course.holes) gold[h.id] = medalLine(h).par;
    const got = earned(stores({ golf: gold }));
    expect(got.has('golf-first')).toBe(true);
    expect(got.has('golf-gold-course')).toBe(true);
    const silver = { ...gold, [course.holes[0].id]: medalLine(course.holes[0]).par + 1 };
    expect(earned(stores({ golf: silver })).has('golf-gold-course')).toBe(false);
  });

  it('golf bests count on any tee', () => {
    expect(bestAcrossTees([{ a: 5, b: 9 }, { a: 7, c: 3 }])).toEqual({ a: 5, b: 9, c: 3 });
  });

  it('a Gauntlet cleared with three blots', () => {
    expect(earned(stores({ runs: [run({ outcome: 'won', act: 2, blots: 3 })] })).has('gauntlet-blots')).toBe(true);
    expect(earned(stores({ runs: [run({ outcome: 'won', act: 2, blots: 2 })] })).has('gauntlet-blots')).toBe(false);
    expect(earned(stores({ runs: [run({ outcome: 'lost', act: 2, blots: 3 })] })).has('gauntlet-blots')).toBe(false);
    // a record from before blots were kept reads as none
    expect(earned(stores({ runs: [run({ outcome: 'won', act: 2 })] })).has('gauntlet-blots')).toBe(false);
    const won = earned(stores({ runs: [run({ outcome: 'won', act: 2, difficulty: 'hardcore' })] }));
    expect(won.has('gauntlet-win')).toBe(true);
    expect(won.has('gauntlet-quire')).toBe(true);
    expect(won.has('gauntlet-hardcore')).toBe(true);
  });

  it('Arena scores on each difficulty', () => {
    const got = earned(stores({ arena: { easy: 300, medium: 5200, hard: 40, hardcore: 1000 } }));
    expect(got.has('arena-1k')).toBe(true);
    expect(got.has('arena-5k')).toBe(true);
    expect(got.has('arena-hardcore')).toBe(true);
    expect(got.has('arena-all')).toBe(true);
  });
});

describe('derived from mastery', () => {
  const ledgerAt = (stage: number, ids = SKILLS.map((s) => s.id)): Ledger => ({
    skills: Object.fromEntries(ids.map((id) => [id, { ...blankEntry(), stage }])),
  });

  it('every belt fluent', () => {
    const got = earned(stores({ ledger: ledgerAt(3) }));
    expect(got.has('fluent-all')).toBe(true);
    expect(got.has('belt-black')).toBe(true);
    expect(got.has('belt-white')).toBe(true);
    expect(got.has('families')).toBe(true);
    const short = ledgerAt(3);
    short.skills[SKILLS[SKILLS.length - 1].id].stage = 2;
    expect(earned(stores({ ledger: short })).has('fluent-all')).toBe(false);
  });

  it('a belt is earned when all its skills are practised', () => {
    const white = SKILLS.filter((s) => s.belt === 1).map((s) => s.id);
    expect(earned(stores({ ledger: ledgerAt(2, white) })).has('belt-white')).toBe(true);
    expect(earned(stores({ ledger: ledgerAt(2, white.slice(1)) })).has('belt-white')).toBe(false);
  });

  it('transferred and automatic skills, a speed kata and a placement', () => {
    const got = earned(
      stores({
        ledger: { skills: { 'op.x': { ...blankEntry(), stage: 5, recall: 3 } } },
        katas: { best: { 'op.x': 9000 }, passed: { 'op.x': NOW } },
        placement: { at: NOW, belts: [], raised: 3 },
      }),
    );
    for (const id of ['transferred', 'automatic', 'speed-kata', 'placement', 'long-memory']) expect(got.has(id), id).toBe(true);
  });

  it('reports progress toward counted ones', () => {
    const f = factsOf(stores({ clock: { minutes: 0, days: 0, keys: 400 } }));
    const warm = ACHIEVEMENTS.find((a) => a.id === 'keys-1k')!;
    expect(progressOf(warm, f)).toEqual({ done: false, have: 400, need: 1000 });
    const yesNo = ACHIEVEMENTS.find((a) => a.id === 'golf-first')!;
    expect(progressOf(yesNo, f)).toEqual({ done: false, have: 0, need: 1 });
  });
});

describe('lifetime stats across adventures', () => {
  it('bank the last stats seen of an adventure when a new one starts', () => {
    const a = (battles: number, startedAt: number) => ({ stats: { keys: battles * 10, battles, crits: battles, steps: 1, startedAt } });
    let l = observe(blankLifetime(), a(3, 1000));
    l = observe(l, a(5, 1000));
    l = observe(l, a(4, 1000)); // never goes down within an adventure
    expect(lifetimeTotals(l).battles).toBe(5);
    l = observe(l, a(2, 2000));
    expect(lifetimeTotals(l).battles).toBe(7);
    expect(l.adventures).toBe(2);
    expect(observe(l, null)).toBe(l);
  });
});

describe('the play clock', () => {
  it('counts minutes and days with a key pressed', () => {
    const t0 = Date.UTC(2026, 11, 12, 9, 0, 5);
    let c = { minutes: 0, days: 0, keys: 0, lastMin: 0, lastDay: 0 };
    c = press(c, t0);
    c = press(c, t0 + 20_000);
    c = press(c, t0 + 65_000);
    expect(c).toMatchObject({ keys: 3, minutes: 2, days: 1 });
    c = press(c, t0 + 86_400_000);
    expect(c).toMatchObject({ minutes: 3, days: 2 });
    expect(localDay(t0 + 86_400_000) - localDay(t0)).toBe(1);
  });

  it("a second tab's minutes and keys are added to, never written over", () => {
    const t0 = Date.UTC(2026, 11, 12, 9, 0, 5);
    const start = press({ minutes: 0, days: 0, keys: 0, lastMin: 0, lastDay: 0 }, t0);
    // tab A writes 3 keys in this minute and the next; tab B, loaded at the start, presses 2 keys in the next minute
    let a = start;
    for (const dt of [1_000, 61_000, 62_000]) a = press(a, t0 + dt);
    let b = start;
    for (const dt of [61_500, 63_000]) b = press(b, t0 + dt);
    const mineB = { keys: b.keys - start.keys, minutes: b.minutes - start.minutes, days: b.days - start.days };
    const merged = mergeClock(a, b, mineB);
    expect(merged.keys).toBe(start.keys + 3 + 2);
    // the second minute was played in both tabs: it counts once
    expect(merged.minutes).toBe(2);
    expect(merged.days).toBe(1);
    // one tab alone: what it writes is what it counted
    expect(mergeClock(start, a, { keys: 3, minutes: 1, days: 0 })).toEqual(a);
  });
});

describe('checking achievements', () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('returns the newly earned ones once, and stores them with the date', () => {
    expect(checkAchievements()).toEqual([]);
    const white = SKILLS.filter((s) => s.belt === 1).map((s) => s.id);
    const led: Ledger = { skills: Object.fromEntries(white.map((id) => [id, { ...blankEntry(), stage: 2 }])) };
    storage.setItem(LEDGER_KEY, encodeLedger(led));
    const fresh = checkAchievements();
    expect(fresh.map((a) => a.id)).toContain('belt-white');
    for (const a of fresh) expect(a.earned).toBe(NOW);
    expect(checkAchievements()).toEqual([]);
    expect(loadEarned().earned['belt-white']).toBe(NOW);
    const listed = listAchievements();
    expect(listed.length).toBe(ACHIEVEMENTS.length);
    expect(listed.find((a) => a.id === 'belt-white')!.earned).toBe(NOW);
    expect(listed.find((a) => a.id === 'golf-first')!.earned).toBeNull();
    expect(toastText(fresh[0])).toContain(`*${fresh[0].name}*`);
  });

  it('keeps what was earned even when the store that earned it is gone', () => {
    storage.setItem(ACHIEVEMENTS_KEY, JSON.stringify({ v: 1, earned: { 'golf-first': 5 }, seen: 0 }));
    expect(checkAchievements()).toEqual([]);
    expect(loadEarned().earned['golf-first']).toBe(5);
  });

  it('banks the adventure it sees', () => {
    storage.setItem('glyphwalker.save.v2', JSON.stringify({ ...newSave('medium'), stats: { keys: 5, battles: 2, crits: 1, steps: 9, startedAt: 77 } }));
    checkAchievements();
    expect(loadLifetime().at).toBe(77);
    expect(lifetimeTotals(loadLifetime()).battles).toBe(2);
    expect(storage.getItem(LIFETIME_KEY)).not.toBeNull();
  });

  it('remembers when the Profile last showed them', () => {
    markSeen(1234);
    expect(loadEarned().seen).toBe(1234);
    markSeen(1000);
    expect(loadEarned().seen).toBe(1234);
  });
});
