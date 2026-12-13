import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { blankEntry, decodeLedger, encodeLedger, LEDGER_KEY, loadLedger, PLACEMENT_CAP, placeSkills, type Ledger } from '../src/learn/ledger';
import {
  beltFamilies,
  beltResults,
  currentBelt,
  decodePlacement,
  familyOf,
  finishPlacement,
  loadPlacement,
  nextProbe,
  placedSkills,
  tryLimit,
  tryPassed,
  type Attempt,
} from '../src/learn/placement';
import { BELTS, SKILLS } from '../src/learn/skills';
import { drillable } from '../src/modes/practice/deck';

class MemoryStorage {
  m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
}

const can = drillable;
const NOW = Date.UTC(2026, 11, 12, 9);

/** Play the trial with a player who passes exactly the belts in `knows`, to the end. */
function playThrough(knows: (belt: number) => boolean): Attempt[] {
  const attempts: Attempt[] = [];
  for (let seed = 1; seed < 200; seed++) {
    const p = nextProbe(attempts, can, seed);
    if (!p) break;
    attempts.push({ ...p, passed: knows(p.belt) });
  }
  return attempts;
}

describe('the placement trial', () => {
  it('tests each belt from families of that belt, biggest first', () => {
    for (const b of BELTS) {
      const fams = beltFamilies(b.n, can);
      expect(fams.length, b.name).toBeGreaterThan(0);
      for (const f of fams) expect(SKILLS.some((s) => s.belt === b.n && familyOf(s.id) === f)).toBe(true);
    }
    const p = nextProbe([], can, 1)!;
    expect(p.belt).toBe(1);
    expect(SKILLS.find((s) => s.id === p.skill)!.belt).toBe(1);
    expect(familyOf(p.skill)).toBe(p.family);
  });

  it('moves on after two passes and tries three families at most per belt', () => {
    const a: Attempt[] = [];
    const first = nextProbe(a, can, 3)!;
    a.push({ ...first, passed: true });
    const second = nextProbe(a, can, 4)!;
    expect(second.belt).toBe(1);
    expect(second.family).not.toBe(first.family);
    a.push({ ...second, passed: true });
    expect(beltResults(a)[0].verdict).toBe('passed');
    expect(currentBelt(a, can)).toBe(2);
    // a split belt takes a third challenge to decide
    const b: Attempt[] = [];
    b.push({ ...nextProbe(b, can, 1)!, passed: true });
    b.push({ ...nextProbe(b, can, 2)!, passed: false });
    expect(beltResults(b)[0].verdict).toBe('partial');
    expect(nextProbe(b, can, 3)!.belt).toBe(1);
    b.push({ ...nextProbe(b, can, 3)!, passed: false });
    expect(beltResults(b)[0].verdict).toBe('failed');
    expect(new Set(b.map((x) => x.family)).size).toBe(3);
  });

  it('climbs every belt for an expert in about twenty challenges', () => {
    const a = playThrough(() => true);
    expect(beltResults(a).every((r) => r.verdict === 'passed')).toBe(true);
    expect(a.length).toBe(BELTS.length * 2);
    expect(placedSkills(a).length).toBe(SKILLS.length);
  });

  it('stops after two failed belts in a row', () => {
    const a = playThrough((belt) => belt <= 3);
    const v = beltResults(a).map((r) => r.verdict);
    expect(v.slice(0, 3)).toEqual(['passed', 'passed', 'passed']);
    expect(v.slice(3, 5)).toEqual(['failed', 'failed']);
    expect(v.slice(5).every((x) => x === 'untested')).toBe(true);
    expect(nextProbe(a, can, 999)).toBeNull();
  });

  it('keeps going past one failed belt', () => {
    const a = playThrough((belt) => belt !== 2);
    const v = beltResults(a).map((r) => r.verdict);
    expect(v[1]).toBe('failed');
    expect(v[2]).toBe('passed');
  });

  it('places whole passed belts and only the passed families of the rest', () => {
    const a: Attempt[] = [
      { belt: 1, family: 'mo', skill: 'mo.word', passed: true },
      { belt: 1, family: 'in', skill: 'in.insert', passed: true },
      { belt: 2, family: 'op', skill: 'op.delete', passed: true },
      { belt: 2, family: 'mo', skill: 'mo.word-end', passed: false },
      { belt: 2, family: 'dot', skill: 'dot.repeat', passed: false },
    ];
    const placed = new Set(placedSkills(a));
    for (const s of SKILLS.filter((x) => x.belt === 1)) expect(placed.has(s.id), s.id).toBe(true);
    for (const s of SKILLS.filter((x) => x.belt === 2)) expect(placed.has(s.id), s.id).toBe(familyOf(s.id) === 'op');
    expect(SKILLS.filter((x) => x.belt > 2).some((s) => placed.has(s.id))).toBe(false);
  });

  it('judges a challenge on help, par and time', () => {
    const ok = { solved: true, assisted: false, keys: 6, par: 6, ms: 10_000 };
    expect(tryPassed(ok)).toBe(true);
    expect(tryPassed({ ...ok, solved: false })).toBe(false);
    expect(tryPassed({ ...ok, assisted: true })).toBe(false);
    expect(tryPassed({ ...ok, keys: 7 })).toBe(false);
    expect(tryPassed({ ...ok, ms: tryLimit(6) + 1 })).toBe(false);
    expect(tryLimit(10)).toBeGreaterThan(tryLimit(2));
  });
});

describe('placing skills in the ledger', () => {
  it('never lowers a stage and never places above practised', () => {
    const led: Ledger = { skills: {} };
    led.skills['op.x'] = { ...blankEntry(), stage: 4, clean: 20, box: 5, due: 99_999_999 };
    led.skills['op.replace'] = { ...blankEntry(), stage: 3, clean: 7 };
    led.skills['mo.word'] = { ...blankEntry(), stage: 1, clean: 1, hist: 0b10, histN: 2 };
    const before = JSON.parse(JSON.stringify(led)) as Ledger;
    const changes = placeSkills(led, ['op.x', 'op.replace', 'mo.word', 'mo.hjkl', 'no.such'], 5, NOW);
    expect(PLACEMENT_CAP).toBe(2);
    expect(led.skills['op.x']).toEqual(before.skills['op.x']);
    expect(led.skills['op.replace']).toEqual(before.skills['op.replace']);
    expect(led.skills['mo.word'].stage).toBe(2);
    expect(led.skills['mo.word'].hist).toBe(0b10); // a history of its own is kept
    expect(led.skills['mo.hjkl'].stage).toBe(2);
    expect(led.skills['mo.hjkl'].clean).toBe(3);
    expect(led.skills['no.such']).toBeUndefined();
    expect(changes).toEqual([
      { id: 'mo.word', from: 1, to: 2 },
      { id: 'mo.hjkl', from: 0, to: 2 },
    ]);
    // placing again changes nothing
    expect(placeSkills(led, ['mo.word', 'mo.hjkl'], 2, NOW)).toEqual([]);
  });

  it('a lower placement leaves a higher stage alone', () => {
    const led: Ledger = { skills: { 'op.x': { ...blankEntry(), stage: 2, clean: 4 } } };
    expect(placeSkills(led, ['op.x'], 1, NOW)).toEqual([]);
    expect(led.skills['op.x'].stage).toBe(2);
  });

  it('spreads the first reviews of placed skills over the next days', () => {
    const led: Ledger = { skills: {} };
    placeSkills(led, ['mo.hjkl', 'mo.word', 'mo.line-edge'], 2, NOW);
    const dues = new Set(Object.values(led.skills).map((e) => e.due));
    expect(dues.size).toBe(3);
    for (const e of Object.values(led.skills)) expect(e.due).toBeGreaterThan(Math.floor(NOW / 60000));
  });

  it('survive a round trip through storage', () => {
    const led: Ledger = { skills: {} };
    placeSkills(led, ['to.word'], 2, NOW);
    expect(decodeLedger(encodeLedger(led)).skills['to.word'].stage).toBe(2);
  });
});

describe('a finished placement', () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('raises the placed skills, keeps a record and never lowers what was already there', () => {
    const led: Ledger = { skills: { 'mo.word': { ...blankEntry(), stage: 5, clean: 30 } } };
    storage.setItem(LEDGER_KEY, encodeLedger(led));
    const attempts = playThrough((belt) => belt === 1);
    const { record, changes } = finishPlacement(attempts, NOW);
    const after = loadLedger();
    expect(after.skills['mo.word'].stage).toBe(5);
    for (const s of SKILLS.filter((x) => x.belt === 1 && x.id !== 'mo.word')) expect(after.skills[s.id]?.stage, s.id).toBe(2);
    expect(changes.length).toBe(SKILLS.filter((x) => x.belt === 1).length - 1);
    expect(record.raised).toBe(changes.length);
    expect(record.belts[0]).toBe('passed');
    expect(loadPlacement()).toEqual(record);
  });

  it('reads back only a well-formed record', () => {
    expect(decodePlacement(null)).toBeNull();
    expect(decodePlacement('{"v":2}')).toBeNull();
    expect(decodePlacement('nonsense')).toBeNull();
    const r = decodePlacement(JSON.stringify({ v: 1, at: 5, belts: ['passed', 'bogus'], raised: 3 }))!;
    expect(r.belts.length).toBe(BELTS.length);
    expect(r.belts[1]).toBe('untested');
  });
});
