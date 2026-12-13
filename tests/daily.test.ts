import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DAILY_POOLS, dailyKata, FIRST_DAY, isoDay, kataNeeds, kataNumber, learnerTrio, loadKata, poolVersionOn, utcDay } from '../src/modes/daily/kata';
import {
  calendarState,
  cellState,
  clearBegun,
  counts,
  decodeDay,
  decodeResult,
  emptyDay,
  encodeDay,
  KEEP_DAYS,
  loadBegun,
  loadBook,
  longestRun,
  markBegun,
  monthGrid,
  nextSlot,
  saveBook,
  settleBegun,
  shareLine,
  streakOn,
  strip,
  totals,
  weekLine,
  weekSummary,
  withResult,
  type DailyBook,
  type KataResult,
} from '../src/modes/daily/record';
import { loadDailyPool, type DailyPool } from '../src/modes/pools';
import { parOf, solves } from '../src/modes/shared/puzzle';
import { parseKeys } from '../src/vim';
import { installLooseDom, looseApp } from './modes-dom';

const DAY = utcDay(new Date(Date.UTC(2026, 11, 12, 15, 30)));
const win = (keys: number, par: number, ms = 30_000): KataResult => ({ keys, par, ms, solved: true });
const lost = (par: number, ms = 60_000): KataResult => ({ keys: par + 9, par, ms, solved: false });

/** A book where each listed day has all three katas solved at par. */
function bookOf(days: number[], extra: Record<number, (KataResult | null)[]> = {}): DailyBook {
  const d: Record<number, (KataResult | null)[]> = {};
  for (const day of days) d[day] = [win(5, 5), win(7, 7), win(10, 10)];
  return { days: { ...d, ...extra }, best: 0 };
}

let pool: DailyPool;
beforeAll(async () => {
  pool = await loadDailyPool(poolVersionOn(DAY));
});

describe('the daily trio', () => {
  it('is byte-identical for the same date, whatever was generated in between', async () => {
    const first = JSON.stringify(dailyKata(DAY, pool));
    for (let d = DAY - 3; d <= DAY + 3; d++) dailyKata(d, pool);
    expect(JSON.stringify(dailyKata(DAY, pool))).toBe(first);
    expect(JSON.stringify(await loadKata(DAY))).toBe(first);
    // any moment of the UTC day gives the same day number
    expect(utcDay(new Date(Date.UTC(2026, 11, 12, 0, 0, 1)))).toBe(DAY);
    expect(utcDay(new Date(Date.UTC(2026, 11, 12, 23, 59, 59)))).toBe(DAY);
  });

  it('numbers the katas from the first day, and names its pool', () => {
    expect(kataNumber(FIRST_DAY)).toBe(1);
    expect(kataNumber(DAY)).toBe(12);
    expect(isoDay(DAY)).toBe('2026-12-12');
    expect(poolVersionOn(DAY)).toBe(1);
    expect(dailyKata(DAY, pool).pool).toBe(1);
    expect(DAILY_POOLS[0].from).toBe(FIRST_DAY);
  });

  it('is a warm-up and a main kata of rising forge level, then a golf hole', () => {
    for (let d = DAY; d < DAY + 30; d++) {
      const k = dailyKata(d, pool);
      expect(k.puzzles).toHaveLength(3);
      const [warm, main, stretch] = k.puzzles;
      expect(k.levels[0]).toBeLessThan(k.levels[1]);
      for (const p of [warm, main]) {
        expect(p.kind).toBe('edit');
        expect(['forge', 'bank']).toContain(p.source);
      }
      expect(stretch.source).toBe('golf');
      expect(new Set(k.puzzles.map((p) => p.id)).size).toBe(3);
    }
  });

  it('keeps the warm-up short and gives the main kata some meat, nearly every day', () => {
    let warm = 0;
    let main = 0;
    for (let d = DAY; d < DAY + 60; d++) {
      const [w, m] = dailyKata(d, pool).puzzles;
      if (parOf(w) <= 8) warm++;
      if (parOf(m) >= 6) main++;
    }
    expect(warm).toBeGreaterThanOrEqual(54);
    expect(main).toBeGreaterThanOrEqual(54);
  });

  it('every kata of two months replays its par solution (and its best) through the engine', () => {
    for (let d = DAY - 10; d < DAY + 50; d++) {
      for (const p of dailyKata(d, pool).puzzles) {
        expect(solves(p, p.solution), `${d} ${p.id} ${p.solution}`).toBe(true);
        if (p.best) {
          expect(solves(p, p.best), `${d} ${p.id} best ${p.best}`).toBe(true);
          expect(parseKeys(p.best).length).toBeLessThan(parOf(p));
        }
      }
    }
  });

  it('names the keys each kata needs before its one attempt (home-row steps go without saying)', () => {
    expect(kataNeeds({ solution: 'ggJ' }).map((n) => n.keys)).toEqual(['gg', 'J']);
    expect(kataNeeds({ solution: 'ci"hello<Esc>' }).map((n) => n.keys)).toEqual(['ci"']);
    expect(kataNeeds({ solution: 'jjll' })).toEqual([]);
    for (let d = DAY - 10; d < DAY + 20; d++) for (const p of dailyKata(d, pool).puzzles) expect(kataNeeds(p).length, p.id).toBeLessThanOrEqual(5);
  });

  it("from pool 2 (1 January 2027) the main kata reaches every forge level, and weekends the Undertext's", async () => {
    const DAY_MS = 86_400_000;
    expect(poolVersionOn(Date.UTC(2026, 11, 31) / DAY_MS)).toBe(1);
    expect(poolVersionOn(Date.UTC(2027, 0, 1) / DAY_MS)).toBe(2);
    const v2 = await loadDailyPool(2);
    const mains = v2.days.map((d) => d.lv[1]);
    expect(Math.min(...mains)).toBe(3);
    expect(Math.max(...mains)).toBe(15);
    v2.days.forEach((d, i) => {
      const weekday = new Date((v2.from + i) * DAY_MS).getUTCDay();
      if (weekday === 0 || weekday === 6) expect(d.lv[1], String(i)).toBeGreaterThanOrEqual(11);
      expect(d.lv[0]).toBeLessThanOrEqual(2);
    });
    // pool 1 keeps its days as they were dealt
    expect(Math.max(...pool.days.map((d) => d.lv[1]))).toBe(7);
  });

  it("builds the chips from the par line's own commands, never a skill's stand-in example (#13's stretch needs :g :t)", () => {
    const stretch = dailyKata(FIRST_DAY + 12, pool).puzzles[2];
    expect(stretch.solution).toBe(':g/buy/t$<CR>');
    const needs = kataNeeds(stretch);
    expect(needs.map((n) => n.keys)).toEqual([':g', ':t']);
    expect(needs[0].ids).toEqual(expect.arrayContaining(['ex.global', 'ex.global-cmd']));
    expect(needs[0].ids).not.toContain('ex.move-copy');
    expect(needs[1].ids).toEqual(['ex.move-copy']);
    // counts dropped, typed text and find targets left out, duplicates once, ex commands by name
    expect(kataNeeds({ solution: '3Ere' }).map((n) => n.keys)).toEqual(['E', 'r']);
    expect(kataNeeds({ solution: 'c3wnew<Esc>j.' }).map((n) => n.keys)).toEqual(['cw', '.']);
    expect(kataNeeds({ solution: 'fMd/END /e<CR>;.;.' }).map((n) => n.keys)).toEqual(['f', 'd/', ';', '.']);
    expect(kataNeeds({ solution: ':sor!n<CR>' }).map((n) => n.keys)).toEqual([':sor']);
    expect(kataNeeds({ solution: ':%s/a/b/g|t.<CR>' }).map((n) => n.keys)).toEqual([':s', ':t']);
    expect(kataNeeds({ solution: '3jx' }).map((n) => n.keys)).toEqual(['3j', 'x']);
    // every chip on a month of cards is typed in its own par line
    for (let d = DAY - 10; d < DAY + 20; d++)
      for (const p of dailyKata(d, pool).puzzles)
        for (const n of kataNeeds(p)) {
          if (n.keys.startsWith(':')) expect(p.solution, `${p.id} ${n.keys}`).toMatch(new RegExp(`:.*${n.keys.slice(1).replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')}`));
          else expect(p.solution, `${p.id} ${n.keys}`).toContain(n.keys[0]);
        }
  });

  it("offers a learner's trio from the day's pool that needs only skills already met", () => {
    const met = new Set(['mo.word', 'ct.motion', 'op.x', 'mo.line-edge', 'in.insert', 'in.line-ends', 'op.delete-line', 'mo.file-edge', 'op.replace']);
    const trio = learnerTrio(DAY, pool, (id) => met.has(id));
    expect(trio).not.toBeNull();
    expect(trio).toHaveLength(3);
    for (const p of trio!) {
      for (const n of kataNeeds(p)) for (const id of n.ids) expect(met.has(id), `${p.id} needs ${id}`).toBe(true);
      expect(solves(p, p.solution)).toBe(true);
    }
    // easiest first, the same for the same day
    expect(parOf(trio![0])).toBeLessThanOrEqual(parOf(trio![2]));
    expect(JSON.stringify(learnerTrio(DAY, pool, (id) => met.has(id)))).toBe(JSON.stringify(trio));
    // knowing nothing at all leaves too little to choose from
    expect(learnerTrio(DAY, pool, () => false)).toBeNull();
  });

  it("never deals the learner one of the day's own katas: that would rehearse the one attempt that counts", () => {
    const basic = new Set(['mo.word', 'ct.motion', 'op.x', 'mo.line-edge', 'in.insert', 'in.line-ends', 'op.delete-line', 'mo.file-edge', 'op.replace']);
    const learners: ((id: string) => boolean)[] = [(id) => basic.has(id), (id) => !id.startsWith('ex.') && !id.startsWith('rg.'), () => true];
    for (let d = pool.from; d < pool.from + pool.days.length; d++) {
      const own = dailyKata(d, pool).puzzles;
      for (const knows of learners) {
        for (const p of learnerTrio(d, pool, knows) ?? []) {
          const same = own.find((o) => o.id === p.id || (o.text === p.text && o.target === p.target && o.solution === p.solution));
          expect(same, `kata #${kataNumber(d)}: the trio holds ${p.id}`).toBeUndefined();
        }
      }
    }
  });

  it('sets a different trio every day of the pool, and comes round again after it', () => {
    const ids = new Set<string>();
    for (let d = pool.from; d < pool.from + pool.days.length; d++) ids.add(dailyKata(d, pool).puzzles[1].id);
    expect(ids.size).toBe(pool.days.length);
    const n = pool.days.length;
    expect(JSON.stringify(dailyKata(pool.from + n + 3, pool).puzzles)).toBe(JSON.stringify(dailyKata(pool.from + 3, pool).puzzles));
    expect(dailyKata(pool.from + n + 3, pool).no).toBe(n + 4);
  });
});

describe('daily records', () => {
  it('encode compactly and decode back', () => {
    const rec = [win(17, 15, 72_300), lost(8, 31_000), null];
    const s = encodeDay(rec);
    expect(s).toBe('17.15.723|17.8.310!|');
    expect(decodeDay(s)).toEqual([win(17, 15, 72_300), lost(8, 31_000), null]);
    expect(decodeResult('junk')).toBeNull();
    expect(decodeDay('')).toEqual(emptyDay());
  });

  it('keep only the first attempt', () => {
    let b: DailyBook = { days: {}, best: 0 };
    b = withResult(b, DAY, 0, win(9, 7));
    b = withResult(b, DAY, 0, win(5, 7));
    expect(b.days[DAY][0]).toEqual(win(9, 7));
    expect(nextSlot(b.days[DAY])).toBe(1);
    b = withResult(b, DAY, 1, lost(6));
    b = withResult(b, DAY, 2, win(4, 4));
    expect(nextSlot(b.days[DAY])).toBe(-1);
  });

  it('drop days older than 400 and never shorten the best streak', () => {
    const old = Array.from({ length: 30 }, (_, i) => DAY - 500 + i);
    let b = bookOf(old);
    b = { ...b, best: longestRun(b) };
    expect(b.best).toBe(30);
    b = withResult(b, DAY, 0, win(3, 3));
    expect(Object.keys(b.days).map(Number)).toEqual([DAY]);
    expect(b.best).toBe(30);
    const edge = withResult(bookOf([DAY - KEEP_DAYS, DAY - KEEP_DAYS + 1]), DAY, 0, win(3, 3));
    expect(Object.keys(edge.days).map(Number).sort()).toEqual([DAY - KEEP_DAYS + 1, DAY]);
  });

  it('round-trip through localStorage', () => {
    const b = withResult(withResult({ days: {}, best: 4 }, DAY, 0, win(9, 7, 12_000)), DAY - 1, 2, lost(5));
    saveBook(b);
    expect(loadBook()).toEqual(b);
  });
});

describe('a kata left mid-way', () => {
  it('counts as given up: closing the page is not a second first attempt', () => {
    markBegun({ day: DAY, slot: 1, par: 7 });
    expect(loadBegun()).toEqual({ day: DAY, slot: 1, par: 7 });
    const b = bookOf([], { [DAY]: [win(5, 5), null, null] });
    const { book, settled } = settleBegun(b, loadBegun());
    expect(settled).toEqual({ day: DAY, slot: 1, par: 7 });
    expect(book.days[DAY]).toEqual([win(5, 5), { keys: 0, par: 7, ms: 0, solved: false }, null]);
    expect(nextSlot(book.days[DAY])).toBe(2);
    clearBegun();
    expect(loadBegun()).toBeNull();
  });

  it('leaves a kata that already has its result alone', () => {
    const b = bookOf([], { [DAY]: [win(5, 5), win(8, 7), null] });
    expect(settleBegun(b, { day: DAY, slot: 1, par: 7 })).toEqual({ book: b, settled: null });
    expect(settleBegun(b, null).settled).toBeNull();
    expect(settleBegun(b, { day: DAY, slot: 9, par: 7 }).settled).toBeNull();
  });
});

describe('the streak', () => {
  it('counts days in a row with all three played and one solved', () => {
    expect(streakOn(bookOf([DAY, DAY - 1, DAY - 2]), DAY)).toBe(3);
    expect(streakOn(bookOf([DAY, DAY - 1, DAY - 3]), DAY)).toBe(2);
  });

  it('stays alive through today while today is still open', () => {
    expect(streakOn(bookOf([DAY - 1, DAY - 2]), DAY)).toBe(2);
    expect(streakOn(bookOf([DAY - 2, DAY - 3]), DAY)).toBe(0);
    const partial = bookOf([DAY - 1], { [DAY]: [win(3, 3), null, null] });
    expect(streakOn(partial, DAY)).toBe(1);
  });

  it('does not count a day given up entirely, or left half played', () => {
    expect(counts([lost(3), lost(4), lost(5)])).toBe(false);
    expect(counts([win(3, 3), null, win(5, 5)])).toBe(false);
    expect(counts([lost(3), win(9, 4), lost(5)])).toBe(true);
    const b = bookOf([DAY - 1, DAY - 3], { [DAY - 2]: [lost(3), lost(4), lost(5)] });
    expect(streakOn(b, DAY)).toBe(1);
  });

  it('finds the longest run', () => {
    expect(longestRun(bookOf([1, 2, 3, 7, 8, 9, 10, 20]))).toBe(4);
    expect(longestRun(bookOf([]))).toBe(0);
  });
});

describe('the strip and the share line', () => {
  it('shows the last fourteen days, oldest first, ending today', () => {
    const b = bookOf([DAY - 1], {
      [DAY - 2]: [win(3, 3), win(9, 4), lost(4)],
      [DAY - 3]: [lost(3), lost(4), lost(5)],
      [DAY - 4]: [win(3, 3), null, null],
    });
    const cells = strip(b, DAY);
    expect(cells).toHaveLength(14);
    expect(cells[0].day).toBe(DAY - 13);
    expect(cells.map((c) => c.state).slice(-5)).toEqual(['partial', 'failed', 'done', 'perfect', 'todo']);
    expect(cells[13].today).toBe(true);
    expect(cellState(undefined, false)).toBe('missed');
  });

  it('gives nothing away, and names the pool the katas came from', () => {
    const rec = [win(5, 4, 20_000), win(7, 7, 30_000), win(5, 4, 22_000)];
    expect(shareLine(42, rec, 5, 1)).toBe('Glyphwalker Daily #42 □■□ · 17/15 keys · 1:12 · streak 5 · v1');
    const rough = [win(3, 3, 9_000), lost(6, 40_000), win(9, 9, 11_000)];
    expect(shareLine(7, rough, 1, 2)).toBe('Glyphwalker Daily #7 ■×■ · 2/3 solved · 12/12 keys · 1:00 · streak 1 · v2');
    expect(totals(rough)).toEqual({ played: 3, solved: 2, keys: 12, par: 12, ms: 60_000 });
  });

  it('name the difficulty the day was played on, unless it was Medium, and keep it in the save', () => {
    const on = (r: KataResult, mode: KataResult['mode']): KataResult => ({ ...r, mode });
    const hard = [on(win(5, 4, 20_000), 'hardcore'), on(win(7, 7, 30_000), 'hardcore'), on(win(5, 4, 22_000), 'hardcore')];
    expect(shareLine(13, hard, 1, 1)).toBe('Glyphwalker Daily #13 □■□ · 17/15 keys · 1:12 · streak 1 · Hardcore · v1');
    const medium = hard.map((r) => on(r, 'medium'));
    expect(shareLine(13, medium, 1, 1)).toBe('Glyphwalker Daily #13 □■□ · 17/15 keys · 1:12 · streak 1 · v1');
    // a day that changed difficulty claims the easiest it was played on
    expect(shareLine(13, [hard[0], on(hard[1], 'easy'), hard[2]], 1, 1)).toContain(' · Easy · v1');
    expect(encodeDay(hard)).toBe('5.4.200x|7.7.300x|5.4.220x');
    expect(decodeDay(encodeDay([on(lost(8, 31_000), 'hard'), on(win(3, 3, 9_000), 'easy'), null]))).toEqual([on(lost(8, 31_000), 'hard'), on(win(3, 3, 9_000), 'easy'), null]);
  });
});

describe('the week', () => {
  // Saturday 12 December 2026: the week opened on Monday the 7th
  const MON = DAY - 5;

  it('runs Monday to Sunday and adds up keys against par', () => {
    const b = bookOf([], {
      [MON]: [win(5, 4, 20_000), win(7, 7), win(5, 4)], // 3 solved, +2
      [MON + 1]: [win(3, 3, 10_000), win(6, 6), win(4, 4)], // 3 solved, at par
      [MON + 2]: [lost(3), win(9, 4), null], // 1 solved, +5
      [MON + 7]: [win(1, 1), win(1, 1), win(1, 1)], // next week: not counted
    });
    const w = weekSummary(b, DAY);
    expect(w.start).toBe(MON);
    expect(w.days.map((d) => d.day)).toEqual(Array.from({ length: 7 }, (_, i) => MON + i));
    expect(w.days.map((d) => d.state)).toEqual(['done', 'perfect', 'partial', 'missed', 'missed', 'todo', 'future']);
    expect(w.days.map((d) => d.marks)).toEqual(['□■□', '■■■', '×□·', '···', '···', '···', '···']);
    expect(w).toMatchObject({ daysPlayed: 3, played: 8, solved: 7, keys: 5 + 7 + 5 + 3 + 6 + 4 + 9, par: 4 + 7 + 4 + 3 + 6 + 4 + 4 });
    expect(w.best).toEqual({ day: MON + 1, solved: 3, over: 0 });
    expect(weekLine(w, 1)).toBe('Glyphwalker Daily week of 7 Dec □■□ ■■■ ×□· ··· ··· ··· ··· · 7/8 solved · 39/32 keys · best Tue · v1');
  });

  it('breaks a tie on keys by time, and has no best day before a solve', () => {
    const b = bookOf([], { [MON]: [win(3, 3, 50_000), win(3, 3), win(3, 3)], [MON + 3]: [win(3, 3, 10_000), win(3, 3), win(3, 3)] });
    expect(weekSummary(b, DAY).best?.day).toBe(MON + 3);
    const none = weekSummary(bookOf([], { [MON]: [lost(3), lost(4), lost(5)] }), DAY);
    expect(none.best).toBeNull();
    expect(none.daysPlayed).toBe(1);
  });
});

describe('the month', () => {
  it('lays December 2026 out in Monday-first weeks', () => {
    const b = bookOf([DAY - 1, DAY - 2], { [DAY - 3]: [win(9, 4), win(3, 3), lost(3)] });
    const m = monthGrid(b, 2026, 11, DAY);
    expect(m.title).toBe('December 2026');
    expect(m.weeks).toHaveLength(5);
    expect(m.weeks.every((w) => w.length === 7)).toBe(true);
    expect(m.weeks[0][0]).toBeNull(); // the 1st was a Tuesday
    expect(m.weeks[0][1]?.date).toBe(1);
    const cells = m.weeks.flat().filter((c) => c !== null);
    expect(cells).toHaveLength(31);
    expect(cells[11]).toMatchObject({ date: 12, today: true, state: 'todo' });
    expect(cells[12].state).toBe('future');
    expect(cells[10]).toMatchObject({ state: 'perfect', marks: '■■■' });
    expect(cells[8]).toMatchObject({ state: 'done', marks: '□■×' });
    expect(cells[0].state).toBe('missed');
    expect(m).toMatchObject({ played: 3, perfect: 2, solved: 8 });
  });

  it('rolls over the year, and marks the days before the first kata', () => {
    const jan = monthGrid({ days: {}, best: 0 }, 2026, 12, DAY);
    expect(jan.title).toBe('January 2027');
    expect(jan.weeks.flat().filter(Boolean).every((c) => c!.state === 'future')).toBe(true);
    const nov = monthGrid({ days: {}, best: 0 }, 2026, 10, DAY);
    expect(nov.weeks.flat().filter(Boolean).every((c) => c!.state === 'void')).toBe(true);
    expect(calendarState({ days: {}, best: 0 }, FIRST_DAY, DAY)).toBe('missed');
  });
});

// a Map-backed localStorage for the storage tests (vitest runs in node)
const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
});
afterEach(() => {
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

describe('the hub', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('yanks the share line with y once the day is played, and says so (no mouse needed)', async () => {
    installLooseDom();
    const writes: string[] = [];
    vi.stubGlobal('navigator', { clipboard: { writeText: async (t: string) => void writes.push(t) } });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.UTC(2026, 11, 13, 12));
    await loadDailyPool(1);
    const today = utcDay(new Date());
    const hard = (r: KataResult): KataResult => ({ ...r, mode: 'hard' });
    const rec = [hard(win(5, 4, 20_000)), hard(win(7, 7, 30_000)), hard(win(5, 4, 22_000))];
    saveBook({ days: { [today]: rec }, best: 1 });
    const { DailyScene } = await import('../src/modes/daily/scene');
    const app = looseApp();
    const hub = new DailyScene(app);
    hub.enter();
    const html = (hub as unknown as { root: { innerHTML: string } }).root.innerHTML;
    expect(html).toContain('<kbd>y</kbd> yanks the line to your clipboard. It gives nothing away.');
    expect(html).toContain('<kbd>y</kbd> yank');
    expect(html).not.toContain('Select the line');
    hub.key('y');
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toBe(shareLine(kataNumber(today), rec, 1, 1));
    expect(writes[0]).toContain(' · Hard · v1');
    const toasts = (hub as unknown as { toasts: { el: { children: { innerHTML: string }[] } } }).toasts.el;
    await vi.waitFor(() => expect(toasts.children.map((c) => c.innerHTML).join(' ')).toContain('Yanked to the clipboard.'));
  });
});
