/**
 * The same seed and pool version deal the same content even if the forge changes: here the forge, the battle
 * decks, reach generation and the golf holes are all made unusable, and every pool still deals exactly what its
 * pinned fingerprint says.
 */
import { describe, expect, it, vi } from 'vitest';
import { challengeDeck } from '../src/battle/challenges';
import { familyDeck } from '../src/battle/encounters';
import { forgeChallenge } from '../src/forge';
import { HOLES } from '../src/golf/holes';
import { dailyKata } from '../src/modes/daily/kata';
import { CURRENT_POOL } from '../src/modes/gauntlet/code';
import { dailyVersions, loadDailyPool, loadRunPool, runVersions } from '../src/modes/pools';
import { dailyPrint, PRINTS, runPrint } from '../src/modes/pools/prints';

// vi.mock calls are hoisted above the imports, so their helper must be too
const { asked } = vi.hoisted(() => ({
  asked: (what: string) => () => {
    throw new Error(`${what} was asked for content`);
  },
}));

vi.mock('../src/forge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/forge')>()),
  forgeChallenge: asked('the forge'),
  reforge: asked('the forge'),
}));
vi.mock('../src/battle/challenges', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/battle/challenges')>()),
  challengeDeck: asked('a battle deck'),
  makeReach: asked('the reach maker'),
  EDITS: { beetle: [], wraith: [], golem: [] },
}));
vi.mock('../src/battle/encounters/decks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/battle/encounters/decks')>()),
  familyDeck: asked('an Act II deck'),
}));
vi.mock('../src/golf/holes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/golf/holes')>()),
  HOLES: [],
  COURSES: [],
}));

describe('frozen content', () => {
  it('runs with every live source of content out of reach', () => {
    expect(() => forgeChallenge({ seed: 1 })).toThrow(/forge/);
    expect(() => challengeDeck('beetle', false)).toThrow(/deck/);
    expect(() => familyDeck('crab', false, Math.random)).toThrow(/deck/);
    expect(HOLES).toEqual([]);
  });

  it('every pool in the build has a pinned fingerprint', () => {
    for (const v of dailyVersions()) expect(PRINTS[`daily-v${v}`], `daily-v${v}`).toMatch(/^[0-9a-f]{8}$/);
    for (const v of runVersions()) expect(PRINTS[`run-v${v}`], `run-v${v}`).toMatch(/^[0-9a-f]{8}$/);
  });

  it('the Daily deals every day of every pool as pinned, without the forge or the golf holes', async () => {
    for (const v of dailyVersions()) {
      const pool = await loadDailyPool(v);
      expect(dailyPrint(pool), `daily-v${v}`).toBe(PRINTS[`daily-v${v}`]);
      expect(dailyKata(pool.from, pool).puzzles).toHaveLength(3);
    }
  });

  it('the Gauntlet deals maps, decks, katas, trials and offers as pinned, without the forge or the decks', async () => {
    for (const v of runVersions()) expect(runPrint(await loadRunPool(v)), `run-v${v}`).toBe(PRINTS[`run-v${v}`]);
    expect(runVersions()).toContain(CURRENT_POOL);
  });
});
