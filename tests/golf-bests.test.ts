import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadGolf } from '../src/core/save';
import { recordBest, teeBests } from '../src/golf/bests';
import { cardHtml, versusHtml } from '../src/golf/card';
import { decodeRun, encodeRun, GHOST_CAP, GHOST_MAX_KEYS, ghostBytes, loadGhost, saveGhost } from '../src/golf/ghost';
import { COURSES, HOLES } from '../src/golf/holes';
import { medalLine } from '../src/golf/medals';
import { courseOpen, holesPlayed, isHoleCleared } from '../src/golf/progress';
import { parseKeys } from '../src/vim';

/** A Map-backed localStorage: vitest runs in node. */
class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}

let storage: MemoryStorage;
beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const LEGACY_KEY = 'glyphwalker.golf.v1';

describe('bests per tee', () => {
  it('each tee keeps its own bests', () => {
    expect(recordBest('Pro', 'h1', 5)).toEqual({ best: 5, improved: true });
    expect(teeBests('Pro')).toEqual({ h1: 5 });
    expect(teeBests('Club')).toEqual({});
    expect(teeBests('Iron')).toEqual({});
    expect(recordBest('Iron', 'h1', 9)).toEqual({ best: 9, improved: true });
    expect(teeBests('Pro').h1).toBe(5);
  });

  it('only a shorter run replaces a best', () => {
    recordBest('Caddie', 'g9', 6);
    expect(recordBest('Caddie', 'g9', 7)).toEqual({ best: 6, improved: false });
    expect(recordBest('Caddie', 'g9', 6)).toEqual({ best: 6, improved: false });
    expect(recordBest('Caddie', 'g9', 3)).toEqual({ best: 3, improved: true });
    expect(teeBests('Caddie')).toEqual({ g9: 3 });
  });

  it('the bests kept before tees count as the Club tee, and only the Club tee', () => {
    storage.setItem(LEGACY_KEY, JSON.stringify({ h1: 4, g9: 3 }));
    expect(teeBests('Club')).toEqual({ h1: 4, g9: 3 });
    expect(teeBests('Pro')).toEqual({});
    // a better Club run wins over the old table, a worse one does not
    expect(recordBest('Club', 'h1', 2, true)).toEqual({ best: 2, improved: true });
    expect(recordBest('Club', 'g9', 5, true)).toEqual({ best: 3, improved: false });
    expect(teeBests('Club')).toEqual({ h1: 2, g9: 3 });
  });

  it('Club runs of plain holes keep the old table in step; other tees and rule rows leave it alone', () => {
    recordBest('Club', 'h2', 7, true);
    recordBest('Club', 'off-home-row/g9', 3, false);
    recordBest('Pro', 'h4', 9, true);
    expect(loadGolf()).toEqual({ h2: 7 });
  });

  it('survives a broken table', () => {
    storage.setItem('glyphwalker.golf.tees.v1', '{not json');
    expect(teeBests('Pro')).toEqual({});
    storage.setItem('glyphwalker.golf.tees.v1', JSON.stringify({ Pro: { h1: 'x', h2: 4 }, Bogus: { h1: 1 } }));
    expect(teeBests('Pro')).toEqual({ h2: 4 });
  });

  it('progress reads the current tee: shrines, played counts and course unlocks', () => {
    const h = HOLES[0];
    recordBest('Pro', h.id, medalLine(h).par);
    // the default difficulty plays from the Club tee
    expect(isHoleCleared(h.id)).toBe(false);
    expect(isHoleCleared(h.id, teeBests('Pro'), 'gold')).toBe(true);
    recordBest('Club', h.id, medalLine(h).par, true);
    expect(isHoleCleared(h.id)).toBe(true);
    recordBest('Club', 'off-home-row/g9', 3);
    expect(holesPlayed(teeBests('Club'))).toBe(1);
    for (const x of COURSES[0].holes) recordBest('Iron', x.id, medalLine(x).par);
    expect(courseOpen(1, teeBests('Iron'), 'gold')).toBe(true);
    expect(courseOpen(1, teeBests('Pro'), 'gold')).toBe(false);
  });
});

describe('ghosts of your best runs', () => {
  it('key notation round-trips, a typed < included', () => {
    const keys = ['i', '<', 'C', '-', 'a', '>', '<Esc>', ':', 's', '/', 'a', '<CR>', '<C-a>', ' ', '"', '<BS>'];
    expect(decodeRun(encodeRun(keys))).toEqual(keys);
    expect(encodeRun(parseKeys('jdd<C-r>0<Esc>'))).toBe('jdd<C-r>0<Esc>');
  });

  it('are kept per hole and tee', () => {
    expect(loadGhost('Club', 'h1')).toBeNull();
    saveGhost('Club', 'h1', ['W', 'x']);
    saveGhost('Pro', 'h1', ['f', 'W', 'x']);
    expect(loadGhost('Club', 'h1')).toEqual(['W', 'x']);
    expect(loadGhost('Pro', 'h1')).toEqual(['f', 'W', 'x']);
    expect(loadGhost('Iron', 'h1')).toBeNull();
    saveGhost('Club', 'h1', ['W', 'd', 'l']);
    expect(loadGhost('Club', 'h1')).toEqual(['W', 'd', 'l']);
  });

  it('skip runs too long to be worth racing', () => {
    saveGhost('Club', 'g10', Array(GHOST_MAX_KEYS + 1).fill('j'));
    expect(loadGhost('Club', 'g10')).toBeNull();
    saveGhost('Club', 'g10', []);
    expect(loadGhost('Club', 'g10')).toBeNull();
  });

  it('stay under the cap, dropping the oldest runs first', () => {
    const run = parseKeys(':%s/\\(\\d\\+\\),\\(\\d\\+\\)/\\2,\\1/g<CR>');
    for (let i = 0; i < 400; i++) saveGhost('Club', `hole-${i}`, run, 5_000);
    expect(ghostBytes()).toBeLessThanOrEqual(5_000);
    expect(loadGhost('Club', 'hole-399')).toEqual(run);
    expect(loadGhost('Club', 'hole-0')).toBeNull();
    // the real cap is about 100 kB, and every hole on every tee fits well under it
    expect(GHOST_CAP).toBe(100_000);
    for (const tee of ['Caddie', 'Club', 'Pro', 'Iron'] as const) for (const h of HOLES) saveGhost(tee, h.id, parseKeys(h.naive));
    expect(ghostBytes()).toBeLessThanOrEqual(GHOST_CAP);
    expect(loadGhost('Iron', HOLES[HOLES.length - 1].id)).toEqual(parseKeys(HOLES[HOLES.length - 1].naive));
  });
});

describe('the result card compares you, your best and par', () => {
  it('draws three bars on one scale', () => {
    const html = versusHtml(9, 7, 6, false);
    expect(html).toContain('<b>9</b>');
    expect(html).toContain('<b>7</b>');
    expect(html).toContain('<b>6</b>');
    expect(html).toContain('width:100%');
    expect(versusHtml(5, undefined, 6, true)).toContain('new best');
    expect(versusHtml(5, undefined, 6, true)).toContain('<b>–</b>');
  });

  it('shows the old best run only when this one did not beat it', () => {
    const h = HOLES[0];
    const base = {
      hole: h,
      line: medalLine(h),
      golf: { tee: 'Club', hints: 'ladder', attempts: null, bellIsStroke: false, showPar: true, clearWith: 'silver' } as const,
      strokes: 4,
      bells: 0,
      medal: 'silver' as const,
      assisted: false,
      best: 2,
      improved: false,
      log: ['f', 'W', 'x', 'x'],
      canRetry: true,
      single: false,
      opened: null,
      streak: null,
      prev: 2,
      ghost: ['W', 'x'],
      rule: 'No hjkl',
    };
    expect(cardHtml(base)).toContain('your best run');
    expect(cardHtml(base)).toContain('No hjkl');
    expect(cardHtml({ ...base, improved: true })).not.toContain('your best run');
  });
});
