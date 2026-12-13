/**
 * The run pool was re-baked as pool 2 when the Gauntlet's blots began refusing exactly what a fight's seal
 * refuses; pool 1 was retired before release. New runs deal from pool 2, and a code, a saved run or a replay
 * from pool 1 is turned away with a message instead of being dealt under the wrong rule.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CURRENT_POOL, OLDEST_POOL, runCode } from '../src/modes/gauntlet/code';
import { loadRun, saveRun } from '../src/modes/gauntlet/history';
import { newRun } from '../src/modes/gauntlet/run';
import { GauntletScene } from '../src/modes/gauntlet/scene';
import { loadRunPool, runPool, runVersions } from '../src/modes/pools';
import { buildMap } from '../src/modes/gauntlet/map';
import { rules } from '../src/rules';
import { parseKeys } from '../src/vim';
import { installLooseDom, looseApp, type MemoryStorage } from './modes-dom';

let storage: MemoryStorage;
beforeAll(async () => {
  await loadRunPool(CURRENT_POOL);
});
beforeEach(() => {
  storage = installLooseDom();
});
afterEach(() => vi.unstubAllGlobals());

const html = (g: GauntletScene) => (g as unknown as { root: { innerHTML: string } }).root.innerHTML;
const type = (g: GauntletScene, keys: string) => {
  for (const k of parseKeys(keys)) g.key(k, false);
};

describe('the run pool', () => {
  it('is pool 2, the only one this build carries', () => {
    expect(CURRENT_POOL).toBe(2);
    expect(OLDEST_POOL).toBe(2);
    expect(runVersions()).toEqual([2]);
  });

  it('turns away a code from the retired pool', () => {
    const g = new GauntletScene(looseApp());
    g.enter();
    // the lobby: new run, today, the week, then "Play a code"
    type(g, 'jjj<CR>');
    type(g, `${runCode(12345, 1)}<CR>`);
    expect(html(g)).toContain('E475');
    expect(html(g)).toContain('pool v1');
  });

  it('turns away a replay from the retired pool, and lists it all the same', () => {
    storage.setItem('glyphwalker.gauntlet.history.v1', JSON.stringify([{ seed: 7, pool: 1, difficulty: 'medium', day: 20800, outcome: 'lost', act: 1, score: 120 }]));
    const g = new GauntletScene(looseApp());
    g.enter();
    type(g, 'jjjj<CR>');
    expect(html(g)).toContain('E475');
    expect(html(g)).not.toContain('Fetching');
  });

  it('drops a saved run from the retired pool rather than deal it under the new rule', () => {
    saveRun(newRun(7, rules('medium'), 1));
    expect(loadRun()?.pool).toBe(1);
    const g = new GauntletScene(looseApp());
    g.enter();
    expect(html(g)).not.toContain('Continue run');
    expect(loadRun()).toBeNull();
  });
});

describe('the scene, on the balance pass', () => {
  const SIX = ['free-dot', 'long-fuse', 'long-fuse', 'heavy-quill', 'word-wings', 'lantern'];

  it('a full margin turns a gloss into a swap: choose the gloss, then the held one it replaces (Esc backs out)', () => {
    const base = newRun(7, rules('medium'), CURRENT_POOL);
    saveRun({ ...base, boons: SIX, reward: { glosses: ['sharp-nib', 'clear-eye', 'paperweight'], blot: null, swap: true } });
    const g = new GauntletScene(looseApp());
    g.enter();
    type(g, '<CR>'); // Continue run
    expect(html(g)).toContain('Swap a gloss, or pass');
    expect(html(g)).toContain('Your margins are full (6 glosses)');
    type(g, '<CR>'); // Sharp Nib
    expect(html(g)).toContain('Make room for Sharp Nib');
    type(g, '<Esc>');
    expect(html(g)).toContain('Swap a gloss, or pass');
    type(g, '<CR>');
    type(g, 'l<CR>'); // give up the second held gloss: Long Fuse
    const after = loadRun()!;
    expect(after.reward).toBeNull();
    expect(after.boons).toContain('sharp-nib');
    expect(after.boons.filter((id) => id === 'long-fuse')).toHaveLength(1);
    expect(after.boons).toHaveLength(6);
  });

  it('a rest that heals nothing starts on Study', () => {
    const r = rules('hardcore');
    const base = newRun(7, r, CURRENT_POOL);
    const pool = runPool(CURRENT_POOL)!;
    const map = buildMap(7, pool);
    const rest = map.acts.flatMap((a) => a.rows.flat()).find((n) => n.kind === 'rest')!;
    saveRun({ ...base, act: rest.act, path: [rest.id], open: rest.id, hp: 3 });
    const g = new GauntletScene(looseApp());
    g.enter();
    type(g, '<CR>');
    expect(html(g)).toContain('grants no healing');
    expect(html(g)).toMatch(/gx-card study[^"]* sel/);
    expect(html(g)).not.toMatch(/gx-card rest[^"]* sel/);
  });
});
