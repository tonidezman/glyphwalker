import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { recordRound, type RoundRecord } from '../src/learn';
import { addRound, blankTally, decodeTally, encodeTally, loadTally, SOURCES, totalOf } from '../src/learn/tally';
import { parseKeys } from '../src/vim';

class MemoryStorage {
  m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
}

const round = (keys: string, extra: Partial<RoundRecord> = {}): RoundRecord => ({
  source: 'battle',
  keys: parseKeys(keys),
  solution: 'wwdw',
  best: 'dw',
  solved: true,
  assisted: false,
  ms: 3000,
  ...extra,
});

describe('the lifetime tally', () => {
  it('counts rounds, solves, clean solves and keys per mode', () => {
    let t = blankTally();
    t = addRound(t, round('wwdw'));
    t = addRound(t, round('wwwbdw'));
    t = addRound(t, round('x', { solved: false, source: 'golf' }));
    expect(t.by.battle).toEqual({ rounds: 2, solved: 2, clean: 1, keys: 10 });
    expect(t.by.golf).toEqual({ rounds: 1, solved: 0, clean: 0, keys: 1 });
    expect(totalOf(t)).toEqual({ rounds: 3, solved: 2, clean: 1, keys: 11 });
  });

  it('keeps clean runs, solves matching the best known route and the fastest clean solve', () => {
    let t = blankTally();
    for (const ms of [5000, 1800, 2500]) t = addRound(t, round('wwdw', { ms }));
    expect(t.run).toBe(3);
    t = addRound(t, round('dw', { ms: 900 })); // two keys: too short to set the fastest
    expect(t.sharp).toBe(1);
    expect(t.fastest).toBe(1800);
    t = addRound(t, round('wwdw', { assisted: true }));
    expect(t.run).toBe(0);
    expect(t.bestRun).toBe(4);
  });

  it('survives a round trip, and starts over from anything unreadable', () => {
    let t = blankTally();
    for (const s of SOURCES) t = addRound(t, round('wwdw', { source: s }));
    expect(decodeTally(encodeTally(t))).toEqual(t);
    expect(decodeTally('{"v":9}')).toEqual(blankTally());
    expect(decodeTally('not json')).toEqual(blankTally());
  });

  describe('fed by recordRound', () => {
    beforeEach(() => vi.stubGlobal('localStorage', new MemoryStorage()));
    afterEach(() => vi.unstubAllGlobals());

    it('adds every recorded round', () => {
      recordRound(round('wwdw', { source: 'daily' }));
      recordRound(round('wwdw', { source: 'practice' }));
      const t = loadTally();
      expect(t.by.daily.rounds).toBe(1);
      expect(t.by.practice.clean).toBe(1);
      expect(totalOf(t).keys).toBe(8);
    });
  });
});
