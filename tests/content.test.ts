import { describe, expect, it } from 'vitest';
import { challengeDeck, EDITS, KEYS_ALL, KEYS_BASIC, makeReach, REACH_TEXTS, shortestKeys } from '../src/battle/challenges';
import { rng } from '../src/core/util';
import { problems } from '../src/forge/forge';
import { lcsMask } from '../src/ui/editor';
import { Vim } from '../src/vim';
import { BUG_KINDS } from '../src/world/logic';

// golf holes (replays, ids, shrine holes, medals) are covered by tests/golf.test.ts

describe('battle edits', () => {
  for (const [tier, list] of Object.entries(EDITS)) {
    for (const c of list) {
      it(`${tier}: ${c.prompt} (${c.solution}${c.best ? ` / best ${c.best}` : ''})`, () => {
        const v = new Vim({ text: c.text, cursor: c.cursor });
        v.feedKeys(c.solution);
        expect(v.getText()).toBe(c.target);
        expect(v.mode).toBe('normal');
        // best replays too and is strictly shorter; id and skills are present
        expect(problems(c)).toEqual([]);
        expect(c.id!.startsWith(`${tier}.`)).toBe(true);
      });
    }
  }
  it('bank ids are unique and stable in shape', () => {
    const ids = Object.values(EDITS).flatMap((list) => list.map((c) => c.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^(beetle|wraith|golem)\.[a-z0-9-]+$/);
  });
  it('the shorter routes the par audit verified are recorded as best', () => {
    const best = Object.values(EDITS).flat().filter((c) => c.best);
    expect(best.length).toBeGreaterThanOrEqual(11);
  });
});

describe('reach challenges', () => {
  it('finds shortest routes', () => {
    const text = 'one two three\nfour five six';
    expect(shortestKeys(text, { row: 0, col: 0 }, { row: 0, col: 4 }, KEYS_BASIC)).toBe('w');
    expect(shortestKeys(text, { row: 0, col: 0 }, { row: 1, col: 5 }, KEYS_BASIC)).toHaveLength(2);
    expect(shortestKeys(text, { row: 0, col: 0 }, { row: 0, col: 12 }, KEYS_ALL)).toBe('$');
  });
  it('generated challenges are solvable by their own solution', () => {
    const r = rng(42);
    for (let i = 0; i < 25; i++) {
      const c = makeReach(i % 2 ? KEYS_ALL : KEYS_BASIC, r);
      const v = new Vim({ text: c.text, cursor: c.cursor, readonly: true });
      v.feedKeys(c.solution);
      expect(v.cursor).toEqual(c.goal);
      expect(v.getText()).toBe(c.text);
    }
  });
  it('reach texts are plentiful and clean', () => {
    expect(REACH_TEXTS.length).toBeGreaterThanOrEqual(28);
    expect(new Set(REACH_TEXTS).size).toBe(REACH_TEXTS.length);
    for (const t of REACH_TEXTS) for (const l of t.split('\n')) expect(l, t).toMatch(/^[\x20-\x7e]{0,30}$/);
  });
  it('every enemy can deal challenges forever', () => {
    for (const kind of BUG_KINDS)
      for (const warden of [false, true]) {
        const next = challengeDeck(kind, warden, rng(7));
        for (let i = 0; i < 40; i++) {
          const c = next();
          expect(c.solution.length, kind).toBeGreaterThan(0);
          if (c.kind === 'edit') expect(problems(c), `${kind} ${c.id}`).toEqual([]);
        }
      }
  });
});

describe('diff mask', () => {
  it('marks what differs', () => {
    const m = lcsMask('brrown', 'brown');
    expect(m.a.filter((k) => !k)).toHaveLength(1);
    expect(m.b.every(Boolean)).toBe(true);
  });
});
