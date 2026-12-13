/**
 * The seams between Phase 3's lanes: the Archivist's theme, the family cries and macro sounds, and a Gauntlet
 * deck that stays frozen under a key-denying blot. (The Act II shrines are pinned in world-act2.test.ts.)
 * And Act III's: the Overwriter's theme, the Undertext's region tracks and the Act III cries. (Its shrines are
 * pinned in world-act3.test.ts.)
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ENEMIES, type Challenge } from '../src/battle/challenges';
import { Encounter, memoryMet } from '../src/battle/encounters';
import { rules } from '../src/rules';
import { EditSession } from '../src/ui/session';
import { parseKeys } from '../src/vim';

// vi.mock calls are hoisted above the imports, so what they share must be too
const { played, forged } = vi.hoisted(() => ({ played: [] as string[], forged: { n: 0 } }));

vi.mock('../src/audio', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/audio')>();
  return { ...real, audio: { ...real.audio, sfx: (name: string) => void played.push(name), music: () => {} } };
});
vi.mock('../src/forge', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/forge')>();
  return {
    ...real,
    forgeChallenge: (...args: Parameters<typeof real.forgeChallenge>) => {
      forged.n++;
      return real.forgeChallenge(...args);
    },
  };
});

const { SFX } = await import('../src/audio/sfx');
const { ACT3_MUSIC, loadTrack, TRACKS } = await import('../src/audio/tracks');
const { THEMES } = await import('../src/gfx/tiles');
const { ACT3_MAPS } = await import('../src/world/maps-act3');

beforeEach(() => {
  played.length = 0;
  forged.n = 0;
});

describe('music and sounds', () => {
  it('the Archivist fights to its own theme, and keeps the boss sky', () => {
    expect(ENEMIES.owl.wardenMusic).toBe('archivist');
    expect(TRACKS.archivist).toBeDefined();
    expect(ENEMIES.owl.music).toBe('boss');
    // no other warden brings a theme of its own, but the Overwriter (Act III's end)
    for (const e of Object.values(ENEMIES)) if (e.kind !== 'owl' && e.kind !== 'overwriter') expect(e.wardenMusic, e.kind).toBeUndefined();
  });

  it('the Overwriter fights to its own theme, loaded with Act III, and keeps the boss sky', async () => {
    expect(ENEMIES.overwriter.wardenMusic).toBe('overwriter');
    expect(ENEMIES.overwriter.music).toBe('boss');
    // Act III's tracks are not in the eager table: they come in their own chunk
    expect((TRACKS as Record<string, unknown>).overwriter).toBeUndefined();
    expect(await loadTrack('overwriter')).toBeDefined();
  });

  it("the Undertext's lands play Act III's tracks: the hub's, one per hall, and the hub's again in the Core", () => {
    const want: Record<string, string> = { undertext: 'undertext', lattice: 'select', burrows: 'range', masks: 'substitute', marsh: 'global', foundry: 'normal', core: 'undertext' };
    for (const def of Object.values(ACT3_MAPS)) expect(THEMES[def.theme].music, def.id).toBe(want[def.id]);
    for (const name of Object.values(want)) expect(ACT3_MUSIC, name).toContain(name);
  });

  it('every Act II family has a cry', () => {
    for (const kind of ['crab', 'cricket', 'eel', 'wasp', 'owl'] as const) {
      expect(ENEMIES[kind], kind).toBeDefined();
      expect(SFX[kind], kind).toBeDefined();
    }
  });

  it('every Act III family has a cry, the Overwriter too', () => {
    for (const kind of ['spider', 'mole', 'shifter', 'toad', 'automaton', 'overwriter'] as const) {
      expect(ENEMIES[kind], kind).toBeDefined();
      expect(SFX[kind], kind).toBeDefined();
    }
  });

  it('the battle and golf editor sounds a recording starting and a macro running', () => {
    const s = new EditSession('abc\nabc\nabc\nabc\nabc', { row: 0, col: 0 });
    const feed = (keys: string) => {
      played.length = 0;
      for (const k of parseKeys(keys)) s.feed(k);
      return [...played];
    };
    expect(feed('qa')).toEqual(['type', 'record']);
    expect(feed('xjq')).toEqual(['type', 'type', 'type']);
    expect(feed('2@a')).toEqual(['type', 'type', 'replay']);
    expect(feed('@@')).toEqual(['type', 'replay']);
    // a macro that fails rings the bell instead
    expect(feed('@z')).toEqual(['type', 'bell']);
  });
});

describe('a Gauntlet deck under a blot', () => {
  it('deals from the frozen deck and never asks the forge', () => {
    const card: Challenge = { kind: 'edit', prompt: 'Delete the stray letter.', text: 'catt', cursor: { row: 0, col: 0 }, target: 'cat', solution: '$x' };
    const deck = vi.fn(() => card);
    const e = new Encounter({
      kind: 'crab',
      warden: false,
      rules: rules('medium').battle,
      met: memoryMet(),
      r: () => 0.5,
      deck,
      ban: { id: 'mods', name: 'Blot', keys: ['d'] },
      lessons: false,
    });
    for (let i = 0; i < 6; i++) expect(e.next().ch.text).toBe('catt');
    expect(deck).toHaveBeenCalled();
    expect(forged.n).toBe(0);
  });

  it('without a deck, a ban still asks the forge first (the adventure is unchanged)', () => {
    const e = new Encounter({ kind: 'crab', warden: false, rules: rules('medium').battle, met: memoryMet(), r: () => 0.5, ban: { id: 'mods', name: 'Blot', keys: ['d'] }, lessons: false });
    for (let i = 0; i < 3; i++) e.next();
    expect(forged.n).toBeGreaterThan(0);
  });
});
