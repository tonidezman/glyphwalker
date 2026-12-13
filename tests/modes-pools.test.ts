/**
 * The frozen pools: every file this build names exists, and everything in it replays through the engine.
 *
 * To bake a new pool version: add it (DAILY_POOLS in src/modes/daily/kata.ts, CURRENT_POOL in
 * src/modes/gauntlet/code.ts), then run `VITE_WRITE_POOLS=1 npx vitest run tests/modes-pools.test.ts --reporter=verbose` and pin the
 * fingerprint it prints in src/modes/pools/prints.ts. Files that exist are never rewritten: a frozen pool changes
 * only by becoming a new version.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { DAILY_POOLS } from '../src/modes/daily/kata';
import { BOONS, SAFE_KEYS } from '../src/modes/gauntlet/boons';
import { CURRENT_POOL, OLDEST_POOL } from '../src/modes/gauntlet/code';
import { decodeAct, encodeAct, mapProblems, QUIRES, type RunMap } from '../src/modes/gauntlet/map';
import { policyById, POLICIES } from '../src/modes/gauntlet/trials';
import { dailyVersions, loadDailyPool, loadRunPool, runVersions, type DailyPool, type RunPool } from '../src/modes/pools';
import { DAILY_DAYS, generateDailyPool, generateRunPool, itemSound, LAYOUTS, poolJson, SAFE_ITEMS } from '../src/modes/pools/generate';
import { parOf, pressesDenied } from '../src/modes/shared/puzzle';
import { fitItem, itemPuzzle } from '../src/modes/pools/items';
import { dailyPrint, PRINTS, runPrint } from '../src/modes/pools/prints';
import { BLOTS } from '../src/modes/gauntlet/boons';

const WRITE = import.meta.env.VITE_WRITE_POOLS === '1';

interface Fs {
  existsSync(p: URL): boolean;
  writeFileSync(p: URL, data: string): void;
}

describe.runIf(WRITE)('the pool generator', () => {
  it('writes the pool files this build names but does not carry yet', async () => {
    const NODE_FS = 'node:fs';
    const fs = (await import(/* @vite-ignore */ NODE_FS)) as Fs;
    const file = (name: string) => new URL(`../src/modes/pools/${name}`, import.meta.url);
    for (const { version, from } of DAILY_POOLS) {
      const url = file(`daily-v${version}.json`);
      if (fs.existsSync(url)) continue;
      const pool = generateDailyPool(version, from, DAILY_DAYS);
      fs.writeFileSync(url, poolJson(pool));
      console.log(`daily-v${version}: pin '${dailyPrint(pool)}' in src/modes/pools/prints.ts`);
    }
    const url = file(`run-v${CURRENT_POOL}.json`);
    if (fs.existsSync(url)) return;
    // the print is taken from the pool as the file reads it back, as the tests will
    const pool = JSON.parse(poolJson(generateRunPool(CURRENT_POOL))) as RunPool;
    fs.writeFileSync(url, poolJson(pool));
    console.log(`run-v${CURRENT_POOL}: pin '${runPrint(pool)}' in src/modes/pools/prints.ts`);
  }, 600_000);
});

const DENIABLE = [...new Set(BLOTS.flatMap((b) => b.mods.deny ?? []))];

describe.skipIf(WRITE)('the frozen pools', () => {
  const daily = new Map<number, DailyPool>();
  const runs = new Map<number, RunPool>();
  beforeAll(async () => {
    for (const v of dailyVersions()) daily.set(v, await loadDailyPool(v));
    for (const v of runVersions()) runs.set(v, await loadRunPool(v));
  });

  it('are all in the build, and old versions stay', () => {
    for (const { version } of DAILY_POOLS) expect(dailyVersions()).toContain(version);
    expect(runVersions()).toContain(CURRENT_POOL);
    // every version from the oldest kept to the current is here to replay its codes (pool 1 was retired before release)
    for (let v = OLDEST_POOL; v <= CURRENT_POOL; v++) expect(runVersions()).toContain(v);
    expect(Math.min(...runVersions())).toBe(OLDEST_POOL);
    expect([...DAILY_POOLS].map((p) => p.from)).toEqual([...DAILY_POOLS].map((p) => p.from).sort((a, b) => a - b));
  });

  it('deal exactly what was pinned when they were baked', () => {
    for (const [v, pool] of daily) expect(dailyPrint(pool), `daily-v${v}`).toBe(PRINTS[`daily-v${v}`]);
    for (const [v, pool] of runs) expect(runPrint(pool), `run-v${v}`).toBe(PRINTS[`run-v${v}`]);
  });

  it('daily: a year of trios, every kata replaying its par (and best)', () => {
    for (const [v, pool] of daily) {
      expect(pool.version).toBe(v);
      expect(pool.days.length).toBeGreaterThanOrEqual(365);
      for (const it of pool.items) expect(itemSound(it), `${it.id} ${it.solution}`).toBe(true);
      for (const d of pool.days) {
        const [w, m, s] = [pool.items[d.w], pool.items[d.m], pool.items[d.s]];
        expect(w.kind).toBe('edit');
        expect(m.kind).toBe('edit');
        expect(s.src).toBe('golf');
        expect(d.lv[0]).toBeLessThan(d.lv[1]);
        expect(new Set([w.id, m.id, s.id]).size).toBe(3);
        expect(d.t.every((t) => t.length > 2)).toBe(true);
      }
      const warmShort = pool.days.filter((d) => parOf(itemPuzzle(pool.items[d.w], '')) <= 8).length;
      expect(warmShort / pool.days.length).toBeGreaterThan(0.9);
    }
  });

  it('run: layouts make sound maps, and every item replays', () => {
    for (const pool of runs.values()) {
      expect(pool.quires).toHaveLength(QUIRES.length);
      for (const it of pool.items) expect(itemSound(it), `${it.id} ${it.solution}`).toBe(true);
      pool.quires.forEach((q, act) => {
        expect(q.layouts.length).toBe(LAYOUTS);
        expect(new Set(q.layouts).size).toBe(q.layouts.length);
        for (const line of q.layouts) {
          const a = decodeAct(line, act);
          expect(encodeAct(a)).toBe(line);
          const map: RunMap = { seed: 0, acts: QUIRES.map((_, i) => (i === act ? a : decodeAct(pool.quires[i].layouts[0], i))) };
          expect(mapProblems(map), line).toEqual([]);
        }
      });
    }
  });

  it('run: every enemy a quire can field has a deck, and puzzle nodes have enough to deal', () => {
    for (const pool of runs.values())
      pool.quires.forEach((q, act) => {
        for (const kind of new Set([...QUIRES[act].fights, ...QUIRES[act].elites])) expect(q.decks[kind]?.length ?? 0, `${act} ${kind}`).toBeGreaterThanOrEqual(12);
        expect(q.edits.length).toBeGreaterThanOrEqual(20);
        expect(q.spare.length).toBeGreaterThanOrEqual(8);
        expect(q.reaches.length).toBeGreaterThanOrEqual(8);
        if (act > 0) expect(q.holes.length).toBeGreaterThanOrEqual(20);
        for (const i of [...q.edits, ...q.spare, ...q.holes]) expect(pool.items[i].kind).toBe('edit');
        for (const i of q.reaches) expect(pool.items[i].kind).toBe('reach');
      });
  });

  it('run: every trial obeys its policy, and every policy has trials in every quire', () => {
    for (const pool of runs.values())
      pool.quires.forEach((q, act) => {
        for (const p of POLICIES) expect(q.trials.filter((t) => t.policy === p.id).length, `${act} ${p.id}`).toBeGreaterThanOrEqual(3);
        for (const t of q.trials) {
          const policy = policyById(t.policy)!;
          const it = pool.items[t.item];
          expect(pressesDenied(it, it.solution, policy.deny), `${it.id} under ${t.policy}`).toBe(false);
        }
      });
  });

  it('run: nothing is dealt under a blot that the runner would refuse, :normal and keys that stand for a denied one included', () => {
    for (const pool of runs.values()) {
      const g63 = pool.items.find((it) => it.solution === ':%norm xp<CR>');
      if (!g63) continue;
      // its par line types x and p through :normal: fine under most blots, not under Stone Thumbs or Empty Hands
      expect(fitItem(g63, BOONS.get('lame-step')!.mods.deny!)).not.toBeNull();
      expect(fitItem(g63, BOONS.get('stone-thumbs')!.mods.deny!)).toBeNull();
      expect(fitItem(g63, BOONS.get('empty-hands')!.mods.deny!)).toBeNull();
    }
    const walk = { kind: 'reach' as const, text: 'alpha beta\ngamma delta', cursor: { row: 0, col: 0 } };
    expect(pressesDenied(walk, ' ', ['h', 'l'])).toBe(true);
    expect(pressesDenied(walk, 'gj', ['j'])).toBe(true);
    expect(pressesDenied(walk, 'fl', ['h', 'l'])).toBe(false);
  });

  it('run: the safe fallbacks survive any blot, and the offer lists name real boons', () => {
    expect(DENIABLE.some((k) => SAFE_KEYS.includes(k))).toBe(false);
    for (const pool of runs.values()) {
      expect(pool.safe.length).toBe(SAFE_ITEMS.length);
      for (const i of pool.safe) expect(pressesDenied(pool.items[i], pool.items[i].solution, DENIABLE), pool.items[i].id).toBe(false);
      for (const id of pool.glosses) expect(BOONS.get(id)?.kind, id).toBe('gloss');
      for (const id of pool.blots) expect(BOONS.get(id)?.kind, id).toBe('blot');
      expect(pool.titles.length).toBeGreaterThan(4);
    }
  });
});
