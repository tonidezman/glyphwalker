import { describe, expect, it } from 'vitest';
import { hasRune } from '../src/world/content';
import { DIALOGS } from '../src/world/dialogs';
import { explore, freshMaps, type ExploreOptions, type Progress } from '../src/world/explore';
import { parseMap, resolveMotion, searchMotion, wordAt } from '../src/world/logic';
import { MAPS } from '../src/world/maps';
import { ACT2_MAPS } from '../src/world/maps-act2';
import { SHRINE_HOLES } from '../src/golf/holes';

/** Act II's gates, region by region: each holds without its rune (with every other rune in hand) and opens with it. */

const EVERY = ['w', 'b', 'e', 'x', '0', '$', 'gg', 'G', 'f', 't', '%', '}', 'm', '/', 'q'];
const KEYS = ['{', '}', 'm', "'", '`', '/', '?', 'n', 'N', '*', '#', 'q', '@'];
const family = (rune: string) => KEYS.filter((k) => hasRune([rune], k));
const talks = (): Progress => ({ bugs: [], chests: [], flags: Object.keys(DIALOGS).map((d) => `talk:${d}`) });

/** Explore one land alone with every rune but `without`'s family. */
function land(mid: string, without: string | null, extra: ExploreOptions = {}) {
  const maps = freshMaps();
  const sp = maps[mid].spawns.a ?? maps[mid].spawns.b;
  return explore([mid, sp.x, sp.y], { runes: EVERY, ban: without ? family(without) : [], collect: false, travel: false, progress: talks(), ...extra }, maps);
}
const stood = (run: { cells: Set<string> }, mid: string, x: number, y: number) => run.cells.has(`${mid}:${x},${y}`);

describe('the road to the Scriptorium', () => {
  it("opens behind Klik's throne only once the king has fallen", () => {
    const peaks = (bugs: string[]) => {
      const maps = freshMaps();
      const sp = maps.peaks.spawns.b;
      return explore(['peaks', sp.x, sp.y], { runes: EVERY, fight: false, progress: { ...talks(), bugs } }, maps);
    };
    const before = peaks(['peaks.O']);
    expect([...before.cells].some((c) => c.startsWith('scriptorium:'))).toBe(false);
    const after = peaks(['peaks.O', 'peaks.K']);
    expect([...after.cells].some((c) => c.startsWith('scriptorium:'))).toBe(true);
  });
});

describe('the Scriptorium: each door opens in its turn', () => {
  it('the Echo Vale lies up a stanza of embers: { only', () => {
    expect(stood(land('scriptorium', '}'), 'scriptorium', 5, 2)).toBe(false);
    expect(stood(land('scriptorium', null), 'scriptorium', 5, 2)).toBe(true);
  });

  it('the Lantern Gate drops too soon to run: a mark brings you back', () => {
    expect(stood(land('scriptorium', 'm'), 'scriptorium', 34, 2)).toBe(false);
    expect(stood(land('scriptorium', null), 'scriptorium', 34, 2)).toBe(true);
  });

  it('the Hive is across the ink, where only a word stands: / only', () => {
    expect(stood(land('scriptorium', '/'), 'scriptorium', 37, 15)).toBe(false);
    expect(stood(land('scriptorium', null), 'scriptorium', 37, 15)).toBe(true);
  });

  it('the Archive needs all four wardens beaten', () => {
    const wardens = ['tally.Z', 'echo.Z', 'grep.Z', 'hive.Z'];
    for (const spared of wardens) {
      const run = land('scriptorium', null, { progress: { ...talks(), bugs: wardens.filter((w) => w !== spared) } });
      expect(stood(run, 'scriptorium', 20, 1), `Archive open while ${spared} stands`).toBe(false);
    }
    expect(stood(land('scriptorium', null, { progress: { ...talks(), bugs: wardens } }), 'scriptorium', 20, 1)).toBe(true);
  });
});

describe('the wings', () => {
  const gates: [string, string, string, string][] = [
    ['tally', 'tally.Z', '}', 'the Grand Tally waits up a stanza'],
    ['echo', 'echo.c', '}', 'the Waymarks wait up a stanza'],
    ['echo', 'echo.Z', 'm', 'the Chorus sings behind a gate whose lever is lost in the maze'],
    ['grep', 'grep.c', 'm', 'the Searchlight is in the lighthouse, its lever at the end of the pier'],
    ['grep', 'grep.Z', '/', 'Deep Grep lies on an island only a name reaches'],
    ['hive', 'hive.Z', '}', 'the Queen holds court up a stanza of hot wax'],
    ['hive', 'hive.Z', 'm', '...and behind a gate whose lever is lost in the comb'],
    ['hive', 'hive.Z', 'q', '...and up a stair only a dancing drone unwaxes'],
    ['archive', 'archive.Z', '/', 'the Archivist reads behind a moat crossed by naming the catalog'],
    ['archive', 'archive.Z', '}', '...up a stanza'],
    ['archive', 'archive.Z', 'm', '...and through a gate whose lever is back on the catalog'],
  ];
  for (const [mid, target, rune, what] of gates) {
    it(`${mid}: ${what} (${rune})`, () => {
      expect(land(mid, rune).met.has(target), `${target} without ${rune}`).toBe(false);
      expect(land(mid, null).met.has(target), `${target} with every rune`).toBe(true);
    });
  }
});

describe('shrines', () => {
  it("Act II's shrines play the holes written for its wings, one each", () => {
    const holes = Object.values(ACT2_MAPS).flatMap((def) => Object.values(def.marks).flatMap((m) => (m.t === 'shrine' ? [m.hole] : [])));
    expect([...holes].sort()).toEqual([...SHRINE_HOLES].sort());
  });
});

describe('puzzles keep their promises', () => {
  it('the Tally Shore: the lagoon is crossed by a count, and only by a count', () => {
    const m = parseMap(MAPS.tally);
    // only the first and last tally marks are cool
    expect(resolveMotion(m, 28, 10, 'b')).toMatchObject({ ok: true, x: 27 });
    for (let n = 1; n <= 5; n++) expect(resolveMotion(m, 27, 10, 'b', '', n), `${n}b`).toMatchObject({ ok: false, why: 'ember' });
    expect(resolveMotion(m, 27, 10, 'b', '', 6)).toMatchObject({ ok: true, x: 15 });
    expect(resolveMotion(m, 28, 10, 'F', '|', 7)).toMatchObject({ ok: true, x: 15 });
    expect(resolveMotion(m, 14, 10, 'w')).toMatchObject({ ok: true, x: 15 });
    expect(resolveMotion(m, 15, 10, 'w', '', 6)).toMatchObject({ ok: true, x: 27 });
    // no count, no crossing
    const maps = freshMaps();
    const run = explore(['tally', 42, 9], { runes: EVERY.filter((r) => r !== '}' && r !== 'm' && r !== '/'), collect: false, travel: false, progress: talks() }, maps);
    expect(stood(run, 'tally', 14, 10)).toBe(true);
  });

  it('Lantern Lake: the d of deep burns, so name the cool part; * on the shore moon finds its twin', () => {
    const m = parseMap(MAPS.grep);
    expect(searchMotion(m, 22, 19, 'deep', false)).toMatchObject({ ok: false, why: 'ember' });
    expect(searchMotion(m, 22, 19, 'eep', false)).toMatchObject({ ok: true, x: 21, y: 2 });
    expect(searchMotion(m, 22, 19, 'deep', false, 1, { end: false, off: 1 })).toMatchObject({ ok: true, x: 21, y: 2 });
    expect(wordAt(m, 8, 16)).toBe('moon');
    expect(searchMotion(m, 8, 16, '\\<moon\\>', false)).toMatchObject({ ok: true, x: 8, y: 3 });
    expect(searchMotion(m, 8, 3, '\\<moon\\>', false)).toMatchObject({ ok: true, x: 8, y: 16 });
  });

  it('the Scriptorium: /hive lands on the word in the ink', () => {
    const m = parseMap(MAPS.scriptorium);
    expect(searchMotion(m, 20, 22, 'hive', false)).toMatchObject({ ok: true, x: 32, y: 15 });
  });

  it('every land of Act II has a word on dry ground, so a knight who named his way out can name his way back', () => {
    for (const mid of ['scriptorium', 'tally', 'echo', 'grep', 'hive', 'archive']) {
      const run = land(mid, '/');
      const m = parseMap(MAPS[mid]);
      const home = m.cells.some((row, y) => row.some((c, x) => !!c.glyph && !c.hot && stood(run, mid, x, y)));
      expect(home, mid).toBe(true);
    }
  });
});
