import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dueSkills, recordRound, skillStage, type RoundRecord } from '../src/learn';
import { applyRound, blankEntry, DAY, decodeLedger, encodeLedger, LEDGER_KEY, type Ledger } from '../src/learn/ledger';
import { dueFrom, frontier, minutesToNext, reviewPlan } from '../src/learn/schedule';
import { SKILLS } from '../src/learn/skills';
import { parseKeys } from '../src/vim';

/** Stands in for the browser's localStorage. */
class MemoryStorage {
  m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
}

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 12, 9, 0);
const at = (minutes: number) => T0 + minutes * MIN;

/** A round where the player typed `keys` for an item whose teaching solution is `solution`. */
function round(keys: string, solution = keys, more: Partial<RoundRecord> = {}): RoundRecord {
  return { source: 'practice', keys: parseKeys(keys), solution, solved: true, assisted: false, ...more };
}

const fresh = (): Ledger => ({ skills: {} });
const stage = (led: Ledger, id: string) => led.skills[id]?.stage ?? 0;

describe('the ledger', () => {
  it('introduces the skills a clean solve used and schedules the first review', () => {
    const led = fresh();
    const changes = applyRound(led, round('ciwfoo<Esc>'), at(0));
    expect(changes).toEqual([{ id: 'to.word', from: 0, to: 1 }]);
    const e = led.skills['to.word'];
    expect(e).toMatchObject({ stage: 1, seen: 1, used: 1, clean: 1, box: 1, due: Math.floor(at(30) / MIN) });
  });

  it('counts a solve over par as use, but not as clean', () => {
    const led = fresh();
    applyRound(led, round('xxxx', 'dw'), at(0));
    expect(led.skills['op.x']).toMatchObject({ stage: 1, used: 1, clean: 0, histN: 1, hist: 0 });
    // the item needed dw; the player solved it another way, so op.delete is seen but not met
    expect(led.skills['op.delete']).toMatchObject({ stage: 0, seen: 1, used: 0 });
  });

  it('introduces a skill the item named even when the player solved it another way', () => {
    const led = fresh();
    applyRound(led, round('xxxx', 'dw', { skills: ['dw'] }), at(0));
    expect(stage(led, 'op.delete')).toBe(1);
  });

  it('never promotes from an assisted round', () => {
    const led = fresh();
    applyRound(led, round('dw', 'dw', { assisted: true }), at(0));
    expect(stage(led, 'op.delete')).toBe(0);
    expect(led.skills['op.delete'].seen).toBe(1);
    for (let i = 0; i < 6; i++) applyRound(led, round('dw', 'dw', { assisted: true }), at(i * 60));
    expect(stage(led, 'op.delete')).toBe(0);
  });

  it('practised needs three clean solves at least ten minutes apart', () => {
    const led = fresh();
    applyRound(led, round('dw'), at(0));
    applyRound(led, round('dw'), at(2));
    applyRound(led, round('dw'), at(4));
    expect(stage(led, 'op.delete')).toBe(1);
    applyRound(led, round('dw'), at(12));
    expect(stage(led, 'op.delete')).toBe(2);
  });

  it('fluent needs five clean solves and four of the last five uses clean', () => {
    const led = fresh();
    const t = [0, 20, 40, 60];
    for (const m of t) applyRound(led, round('dw'), at(m));
    expect(stage(led, 'op.delete')).toBe(2);
    applyRound(led, round('dwdw', 'dw'), at(80)); // over par
    applyRound(led, round('dwdw', 'dw'), at(90)); // over par again: 3 of the last 5 clean
    applyRound(led, round('dw'), at(100));
    expect(stage(led, 'op.delete')).toBe(2);
    applyRound(led, round('dw'), at(110));
    applyRound(led, round('dw'), at(120));
    expect(stage(led, 'op.delete')).toBe(2); // the two misses are still among the last five
    applyRound(led, round('dw'), at(130));
    expect(stage(led, 'op.delete')).toBe(3);
  });

  it('moves at most one stage per round', () => {
    const led = fresh();
    led.skills['op.delete'] = { ...blankEntry(), stage: 1, clean: 9, first: 1, hist: 31, histN: 5, free: 9, sources: 3, recall: 3 };
    const changes = applyRound(led, round('dw'), at(0));
    expect(changes).toEqual([{ id: 'op.delete', from: 1, to: 2 }]);
  });

  it('transferred needs clean uses the item did not ask for, in two modes', () => {
    const led = fresh();
    for (let i = 0; i < 6; i++) applyRound(led, round('dw', 'dw', { skills: ['dw'] }), at(i * 20));
    expect(stage(led, 'op.delete')).toBe(3);
    // drills that name the skill do not count as transfer
    for (let i = 6; i < 10; i++) applyRound(led, round('dw', 'dw', { skills: ['dw'] }), at(i * 20));
    expect(stage(led, 'op.delete')).toBe(3);
    // unprompted, but all in one mode
    for (let i = 10; i < 13; i++) applyRound(led, round('dw', 'xdw', { source: 'practice' }), at(i * 20));
    expect(stage(led, 'op.delete')).toBe(3);
    applyRound(led, round('dw', 'xdw', { source: 'golf' }), at(300));
    expect(stage(led, 'op.delete')).toBe(4);
  });

  it('automatic needs clean recalls after gaps of a week and of three weeks', () => {
    const led = fresh();
    led.skills['op.delete'] = { ...blankEntry(), stage: 4, clean: 20, first: 1, hist: 31, histN: 5, free: 9, sources: 3, last: Math.floor(at(0) / MIN) };
    applyRound(led, round('dw'), at(8 * DAY));
    expect(stage(led, 'op.delete')).toBe(4);
    applyRound(led, round('dw'), at(30 * DAY));
    expect(stage(led, 'op.delete')).toBe(5);
  });

  it('two failures in a row drop a fluent skill one stage, never below practised', () => {
    const led = fresh();
    led.skills['op.delete'] = { ...blankEntry(), stage: 3, clean: 9, first: 1, hist: 31, histN: 5, box: 4 };
    const lost = round('xx', 'dw', { solved: false });
    applyRound(led, lost, at(0));
    expect(stage(led, 'op.delete')).toBe(3);
    expect(led.skills['op.delete']).toMatchObject({ fails: 1, box: 2, due: Math.floor(at(0) / MIN) });
    applyRound(led, lost, at(1));
    expect(stage(led, 'op.delete')).toBe(2);
    applyRound(led, lost, at(2));
    applyRound(led, lost, at(3));
    expect(stage(led, 'op.delete')).toBe(2);
  });

  it('counts an assisted round as a failure for what the item needed', () => {
    const led = fresh();
    applyRound(led, round('dw'), at(0));
    applyRound(led, round('dw', 'dw', { assisted: true }), at(60));
    expect(led.skills['op.delete']).toMatchObject({ stage: 1, fails: 1, box: 0 });
  });

  it('leaves walking out of what a repair needed', () => {
    const led = fresh();
    applyRound(led, round('ll', 'wwdw', { solved: false }), at(0));
    expect(Object.keys(led.skills).sort()).toEqual(['mo.hjkl', 'op.delete']);
    // tags name the walking too, but a lost round is held against the repair only
    led.skills['mo.word'] = { ...blankEntry(), stage: 2 };
    led.skills['op.x'] = { ...blankEntry(), stage: 2 };
    applyRound(led, round('', 'wwlx', { skills: ['x', 'w', 'l'], solved: false }), at(5));
    expect(led.skills['op.x'].fails).toBe(1);
    expect(led.skills['mo.word'].fails).toBe(0);
  });
});

describe('ledger storage', () => {
  it('round-trips through a compact versioned string', () => {
    const led = fresh();
    applyRound(led, round('ciwfoo<Esc>jdd'), at(0));
    const raw = encodeLedger(led);
    expect(JSON.parse(raw).v).toBe(1);
    expect(decodeLedger(raw)).toEqual(led);
  });

  it('fits every skill in a few kilobytes', () => {
    const led = fresh();
    for (const s of SKILLS) led.skills[s.id] = { ...blankEntry(), stage: 5, seen: 9999, used: 9999, clean: 9999, last: 29_000_000, due: 29_100_000, box: 7, hist: 31, histN: 5, first: 29_000_000 };
    expect(encodeLedger(led).length).toBeLessThan(12_000);
  });

  it('drops other versions, junk and unknown skills', () => {
    expect(decodeLedger(null)).toEqual(fresh());
    expect(decodeLedger('{nope')).toEqual(fresh());
    expect(decodeLedger(JSON.stringify({ v: 0, s: { 'op.x': [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] } }))).toEqual(fresh());
    const led = decodeLedger(JSON.stringify({ v: 1, s: { 'op.x': [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 'zz.top': [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 'op.delete': [1, 2] } }));
    expect(Object.keys(led.skills)).toEqual(['op.x']);
  });
});

describe('the contract functions', () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.useFakeTimers();
    vi.setSystemTime(T0);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('record rounds in localStorage and read stages back', () => {
    expect(skillStage('to.word')).toBe(0);
    recordRound(round('ciwfoo<Esc>'));
    expect(storage.m.has(LEDGER_KEY)).toBe(true);
    expect(skillStage('to.word')).toBe(1);
    // a Challenge tag reads the stage of the skills it names
    expect(skillStage('ciw')).toBe(1);
    expect(skillStage('dw')).toBe(0);
  });

  it('deal due skills on the real clock', () => {
    recordRound(round('dw'));
    expect(dueSkills()).toEqual([]);
    vi.setSystemTime(at(31));
    expect(dueSkills()).toEqual(['op.delete']);
  });

  it('keep working without storage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(() => recordRound(round('dw'))).not.toThrow();
    expect(skillStage('op.delete')).toBe(0);
    expect(dueSkills()).toEqual([]);
  });
});

describe('the review scheduler', () => {
  it('only deals skills the player has met', () => {
    const led = fresh();
    applyRound(led, round('xxxx', 'dw'), at(0)); // op.delete seen, never met
    expect(dueFrom(led, at(10 * DAY), 9)).toEqual(['op.x']);
  });

  it('spaces clean reviews out: 30 minutes, then 1, 3, 7 and 16 days', () => {
    const led = fresh();
    applyRound(led, round('dw'), at(0));
    let t = 0;
    for (const gap of [30, DAY, 3 * DAY, 7 * DAY, 16 * DAY]) {
      expect(dueFrom(led, at(t + gap - 1), 9)).toEqual([]);
      expect(dueFrom(led, at(t + gap), 9)).toEqual(['op.delete']);
      t += gap;
      applyRound(led, round('dw'), at(t));
    }
    expect(led.skills['op.delete'].box).toBe(6);
  });

  it('does not reward a review done early', () => {
    const led = fresh();
    applyRound(led, round('dw'), at(0));
    applyRound(led, round('dw'), at(10));
    expect(led.skills['op.delete']).toMatchObject({ box: 1, due: Math.floor(at(30) / MIN) });
  });

  it('puts weak skills first, then the most overdue', () => {
    const led = fresh();
    applyRound(led, round('dw'), at(0));
    applyRound(led, round('x'), at(0));
    applyRound(led, round('J'), at(-60));
    expect(dueFrom(led, at(60), 9)).toEqual(['jn.join', 'op.delete', 'op.x']);
    // a failure makes op.x the weakest
    applyRound(led, round('l', 'x', { solved: false }), at(60));
    expect(dueFrom(led, at(61), 9)[0]).toBe('op.x');
    expect(dueFrom(led, at(61), 1)).toEqual(['op.x']);
  });

  it('says how long until the next review', () => {
    const led = fresh();
    expect(minutesToNext(led, at(0))).toBeNull();
    applyRound(led, round('dw'), at(0));
    expect(minutesToNext(led, at(10))).toBe(20);
    expect(minutesToNext(led, at(40))).toBe(0);
  });

  it('opens the White belt to a newcomer, then whatever the met skills unlock', () => {
    expect(frontier(fresh())).toEqual(SKILLS.filter((s) => s.belt === 1).map((s) => s.id));
    const led = fresh();
    for (const s of SKILLS.filter((s) => s.belt === 1)) led.skills[s.id] = { ...blankEntry(), stage: 1 };
    const next = frontier(led);
    expect(next).toContain('op.delete'); // needs op.x and mo.word
    expect(next).not.toContain('op.change'); // needs op.delete too
  });

  it('plans a review from due, new and weak skills without repeating one', () => {
    const led = fresh();
    applyRound(led, round('dw'), at(0));
    applyRound(led, round('x'), at(0));
    applyRound(led, round('xx', 'x'), at(0)); // op.x: one use over par, so it is weak
    const plan = reviewPlan(led, at(60), 8);
    expect(plan.length).toBe(8);
    expect(new Set(plan).size).toBe(8);
    expect(plan.slice(0, 2).sort()).toEqual(['op.delete', 'op.x']);
    expect(reviewPlan(led, at(60), 8, (id) => id !== 'op.x')).not.toContain('op.x');
  });
});
