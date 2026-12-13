import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeKatas, judgeKata, KATA_KEY, KATA_REPS, loadKatas, repClean, repTarget, secondsText, settleKata, type Rep } from '../src/learn/kata';
import { blankEntry, encodeLedger, kataPromote, LEDGER_KEY, loadLedger, type Ledger } from '../src/learn/ledger';

class MemoryStorage {
  m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
}

/** A rep of `par` keys solved cleanly in `ms`. */
const rep = (par: number, ms: number, extra: Partial<Rep> = {}): Rep => ({ par, keys: par, ms, solved: true, assisted: false, ...extra });
const fast = (n = KATA_REPS) => Array.from({ length: n }, (_, i) => rep(3 + i, repTarget(3 + i) - 500));

describe('judging a speed kata', () => {
  it('passes five clean reps that beat the target in total', () => {
    const v = judgeKata(fast());
    expect(v.passed).toBe(true);
    expect(v.clean).toBe(KATA_REPS);
    expect(v.ms).toBeLessThan(v.target);
  });

  it('weighs the time over all five reps, not each one', () => {
    const reps = fast();
    reps[0] = rep(3, repTarget(3) + 1500); // one slow rep made up by the others
    expect(judgeKata(reps).passed).toBe(true);
    const slow = fast().map((r) => ({ ...r, ms: repTarget(r.par) + 100 }));
    expect(judgeKata(slow).passed).toBe(false);
  });

  it('fails with a rep that was not clean, or with fewer than five', () => {
    for (const bad of [{ solved: false }, { assisted: true }, { keys: 99 }]) {
      const reps = fast();
      reps[2] = { ...reps[2], ...bad };
      expect(repClean(reps[2])).toBe(false);
      expect(judgeKata(reps).passed).toBe(false);
    }
    expect(judgeKata(fast(KATA_REPS - 1)).passed).toBe(false);
  });

  it('gives longer solutions more time', () => {
    expect(repTarget(10)).toBeGreaterThan(repTarget(2));
    expect(repTarget(0)).toBe(repTarget(1));
  });

  it('reads times in seconds', () => {
    expect(secondsText(4321)).toBe('4.3\u00a0s');
    expect(secondsText(62_000)).toBe('1:02');
  });
});

describe('kata promotion', () => {
  let storage: MemoryStorage;
  const NOW = Date.UTC(2026, 11, 12, 9);
  const withStage = (id: string, stage: number) => {
    const led: Ledger = { skills: { [id]: { ...blankEntry(), stage, clean: 12 } } };
    storage.setItem(LEDGER_KEY, encodeLedger(led));
  };
  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('makes a transferred skill automatic when the kata passes', () => {
    withStage('to.word', 4);
    const out = settleKata('to.word', fast(), NOW);
    expect(out.verdict.passed).toBe(true);
    expect(out.promoted).toEqual({ id: 'to.word', from: 4, to: 5 });
    expect(loadLedger().skills['to.word'].stage).toBe(5);
    expect(loadKatas().passed['to.word']).toBe(NOW);
  });

  it('promotes nothing when the kata misses', () => {
    withStage('to.word', 4);
    const reps = fast();
    reps[4] = { ...reps[4], assisted: true };
    const out = settleKata('to.word', reps, NOW);
    expect(out.promoted).toBeNull();
    expect(loadLedger().skills['to.word'].stage).toBe(4);
    expect(storage.getItem(KATA_KEY)).toBeNull();
  });

  it('only ever moves stage 4 to 5', () => {
    for (const stage of [0, 1, 2, 3, 5]) {
      const led: Ledger = { skills: { 'op.x': { ...blankEntry(), stage } } };
      expect(kataPromote(led, 'op.x')).toBeNull();
      expect(led.skills['op.x'].stage).toBe(stage);
    }
    expect(kataPromote({ skills: {} }, 'op.x')).toBeNull();
    withStage('op.x', 3);
    expect(settleKata('op.x', fast(), NOW).promoted).toBeNull();
    expect(loadLedger().skills['op.x'].stage).toBe(3);
  });

  it('keeps the best passing time', () => {
    withStage('to.word', 5);
    const first = settleKata('to.word', fast(), NOW);
    expect(first.improved).toBe(true);
    const slower = settleKata('to.word', fast().map((r) => ({ ...r, ms: r.ms + 100 })), NOW + 1);
    expect(slower.improved).toBe(false);
    expect(slower.best).toBe(first.best);
    const quicker = settleKata('to.word', fast().map((r) => ({ ...r, ms: r.ms - 300 })), NOW + 2);
    expect(quicker.improved).toBe(true);
    expect(quicker.best).toBeLessThan(first.best!);
    expect(loadKatas().passed['to.word']).toBe(NOW);
  });

  it('reads back only a well-formed book', () => {
    expect(decodeKatas(null)).toEqual({ best: {}, passed: {} });
    expect(decodeKatas('{"v":1,"best":{"a":-3,"b":"x","c":1200}}')).toEqual({ best: { c: 1200 }, passed: {} });
  });
});
