import { describe, expect, it } from 'vitest';
import type { Challenge } from '../src/battle/challenges';
import { COURSES } from '../src/golf/holes';
import { rng as coreRng } from '../src/core/util';
import { fitItem, itemChallenge, itemPuzzle } from '../src/modes/pools/items';
import type { PoolItem } from '../src/modes/pools/types';
import { isoDay, monthOf, monthSpan, monthTitle, utcDay, weekdayShort, weekOf, weekStart } from '../src/modes/shared/day';
import { fmtTime, fromChallenge, fromHole, isSolved, parOf, pressesDenied, solves, startVim, verdictOf } from '../src/modes/shared/puzzle';
import { fingerprint, mix, pick, rng, salt, shuffle } from '../src/modes/shared/seed';
import { parseKeys } from '../src/vim';

const edit: Challenge = {
  kind: 'edit',
  prompt: 'A letter got doubled. Delete it.',
  text: 'The quick brrown fox',
  target: 'The quick brown fox',
  cursor: { row: 0, col: 0 },
  solution: 'wwlx',
  best: 'frx',
  skills: ['x', 'w', 'l'],
  id: 'beetle.brrown',
};
const reach: Challenge = { kind: 'reach', prompt: 'Strike!', text: 'one two three\nfour five', cursor: { row: 0, col: 0 }, goal: { row: 1, col: 5 }, solution: 'jw' };

describe('puzzles', () => {
  it('every golf hole of the courses the pools bake from becomes a puzzle its par solution (and best) solves', () => {
    // the first seven courses; holes in progress elsewhere are the golf suite's to check
    for (const h of COURSES.slice(0, 7).flatMap((c) => c.holes)) {
      const p = fromHole(h);
      expect(p.source).toBe('golf');
      expect(p.title).toBe(h.name);
      expect(solves(p, p.solution), h.id).toBe(true);
      if (p.best) expect(solves(p, p.best), `${h.id} best`).toBe(true);
      expect(parOf(p)).toBe(parseKeys(h.solution).length);
    }
  });

  it('keep a challenge whole, and say what a reach asks', () => {
    const p = fromChallenge(edit, 'First Light');
    expect(p).toMatchObject({ id: 'beetle.brrown', kind: 'edit', title: 'First Light', source: 'bank', best: 'frx', target: edit.target });
    expect(solves(p, 'wwlx')).toBe(true);
    expect(solves(p, 'frx')).toBe(true);
    expect(solves(p, 'wwx')).toBe(false);
    const r = fromChallenge(reach, 'Mark');
    expect(r.source).toBe('reach');
    expect(r.prompt).toMatch(/marked cell/);
    expect(solves(r, 'jw')).toBe(true);
    expect(fromChallenge({ ...edit, id: 'forge:extra-word:42' }, 't').source).toBe('forge');
    expect(fromChallenge({ ...edit, id: 'forge@2:extra-word:42' }, 't').source).toBe('forge');
  });

  it('count as solved only back in Normal mode, with nothing pending', () => {
    const p = fromChallenge({ ...edit, text: 'ab', target: 'abc', solution: 'Ac<Esc>' }, 't');
    const v = startVim(p);
    v.feedKeys('Ac');
    expect(v.getText()).toBe('abc');
    expect(isSolved(p, v)).toBe(false);
    v.feedKeys('<Esc>');
    expect(isSolved(p, v)).toBe(true);
    const r = fromChallenge(reach, 'Mark');
    const rv = startVim(r);
    rv.feedKeys('jw');
    expect(isSolved(r, rv)).toBe(true);
    expect(startVim(r).feedKeys('x').bell).toBe(true); // reach buffers are read-only
  });

  it('know when a solution leans on a denied key', () => {
    expect(pressesDenied(edit, 'wwlx', ['l'])).toBe(true);
    expect(pressesDenied(edit, 'wwlx', ['x'])).toBe(true);
    expect(pressesDenied(edit, 'frx', ['r'])).toBe(false); // the argument of f is not a command
    expect(pressesDenied(edit, 'frx', ['f'])).toBe(true);
    expect(pressesDenied(edit, 'ihello<Esc>', ['h', 'l'])).toBe(false); // typed text is not a command
    expect(pressesDenied(edit, 'wwlx', [])).toBe(false);
  });

  it('judge and time a result', () => {
    expect(verdictOf({ solved: true, keys: 4, par: 5 })).toBe('under');
    expect(verdictOf({ solved: true, keys: 5, par: 5 })).toBe('par');
    expect(verdictOf({ solved: true, keys: 9, par: 5 })).toBe('over');
    expect(verdictOf({ solved: false, keys: 2, par: 5 })).toBe('dnf');
    expect(fmtTime(0)).toBe('0:00');
    expect(fmtTime(72_400)).toBe('1:12');
    expect(fmtTime(3_723_000)).toBe('1:02:03');
  });
});

describe('seeds and days', () => {
  it('mix is deterministic, unsigned and spread out', () => {
    expect(mix(1, 2, 3)).toBe(mix(1, 2, 3));
    const seen = new Set<number>();
    for (let a = 0; a < 50; a++) for (let b = 0; b < 50; b++) seen.add(mix(a, b));
    expect(seen.size).toBe(2500);
    for (const v of seen) expect(v >>> 0).toBe(v);
    expect(mix(1, 2)).not.toBe(mix(2, 1));
    expect(salt('daily')).not.toBe(salt('gauntlet'));
    const r1 = rng(mix(7));
    const r2 = rng(mix(7));
    expect([r1(), r1(), r1()]).toEqual([r2(), r2(), r2()]);
  });

  it('days are UTC days', () => {
    const day = utcDay(new Date('2026-12-12T23:30:00-05:00')); // already the 13th in UTC
    expect(isoDay(day)).toBe('2026-12-13');
    expect(utcDay(new Date(Date.UTC(1970, 0, 2)))).toBe(1);
  });

  it('the generator is our own, and matches the one it was copied from', () => {
    // frozen content is chosen with this generator: a change to core/util must never move it
    const a = rng(12345);
    const b = coreRng(12345);
    for (let i = 0; i < 20; i++) expect(a()).toBe(b());
    const r = rng(9);
    const xs = shuffle([1, 2, 3, 4, 5, 6], r);
    expect([...xs].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(shuffle([1, 2, 3, 4, 5, 6], rng(9))).toEqual(xs);
    expect(['a', 'b', 'c']).toContain(pick(['a', 'b', 'c'], rng(4)));
    expect(fingerprint('')).toBe('811c9dc5');
    expect(fingerprint('glyph')).toMatch(/^[0-9a-f]{8}$/);
    expect(fingerprint('glyph')).not.toBe(fingerprint('glyph '));
  });

  it('weeks run Monday to Sunday, and months know their length', () => {
    const sat = utcDay(new Date(Date.UTC(2026, 11, 12)));
    expect(weekdayShort(sat)).toBe('Sat');
    expect(weekdayShort(weekStart(weekOf(sat)))).toBe('Mon');
    expect(weekStart(weekOf(sat))).toBe(sat - 5);
    expect(weekOf(sat + 1)).toBe(weekOf(sat)); // Sunday ends the week
    expect(weekOf(sat + 2)).toBe(weekOf(sat) + 1);
    expect(monthSpan(2026, 1).days).toBe(28);
    expect(monthSpan(2028, 1).days).toBe(29);
    expect(monthSpan(2026, 11)).toEqual({ first: utcDay(new Date(Date.UTC(2026, 11, 1))), days: 31 });
    expect(monthOf(sat)).toEqual({ year: 2026, month: 11 });
    expect(monthTitle(2026, 12)).toBe('January 2027');
  });
});

describe('pool items', () => {
  const item: PoolItem = { id: 'beetle.brrown', kind: 'edit', prompt: edit.prompt, text: edit.text, target: edit.target, cursor: { row: 0, col: 0 }, solution: 'wwlx', best: 'frx', skills: ['x'], src: 'bank' };
  const hole: PoolItem = { id: 'golf:x', kind: 'edit', prompt: 'A blurb.', text: 'ab', target: 'b', cursor: { row: 0, col: 0 }, solution: 'x', src: 'golf', name: 'First Tee' };

  it('become puzzles and challenges with nothing lost', () => {
    const p = itemPuzzle(item, 'Morning');
    expect(p).toMatchObject({ id: item.id, title: 'Morning', source: 'bank', best: 'frx', skills: ['x'] });
    expect(solves(p, p.solution)).toBe(true);
    expect(itemPuzzle(hole, 'ignored').title).toBe('First Tee'); // a hole keeps its own name
    expect(itemChallenge(item)).toEqual({ ...edit, skills: ['x'] });
    expect(itemPuzzle({ ...item, kind: 'reach', goal: { row: 0, col: 3 } }, 't').prompt).toMatch(/marked cell/);
  });

  it('fit denied keys: a par that needs one does not fit, a best that needs one is dropped', () => {
    expect(fitItem(item, [])).toBe(item);
    expect(fitItem(item, ['l'])).toBeNull();
    const noF = fitItem(item, ['f']);
    expect(noF?.best).toBeUndefined();
    expect(noF?.solution).toBe('wwlx');
  });
});
