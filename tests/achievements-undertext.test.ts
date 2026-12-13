/**
 * Act III in the achievements and the Profile: the Undertext's regions are told apart from the maps themselves
 * (its families, its shrines, its script rooms), and its badges read only what the game already stores: the
 * save's beaten bugs and flags, golf bests, the skill ledger and the lifetime tally.
 */
import { describe, expect, it } from 'vitest';
import { newlyEarned } from '../src/achievements';
import { factsOf, regionFacts, scriptFacts, shrineFacts, UNDERTEXT_HOLES, type Facts } from '../src/achievements/facts';
import { blankLifetime } from '../src/achievements/lifetime';
import { ACHIEVEMENTS, progressOf } from '../src/achievements/list';
import type { Stores } from '../src/achievements/stores';
import { ENEMIES } from '../src/battle/challenges';
import { newSave, type SaveData } from '../src/core/save';
import { COURSES } from '../src/golf/holes';
import { medalLine } from '../src/golf/medals';
import { blankEntry, type Ledger } from '../src/learn/ledger';
import { addRound, blankTally, decodeTally, encodeTally, undid } from '../src/learn/tally';
import { UNDERTEXT, UNDERTEXT_SKILLS } from '../src/learn/undertext';
import { profileHtml, type Badge } from '../src/modes/profile/view';
import { DIFFICULTIES } from '../src/rules';
import { parseKeys } from '../src/vim';
import { parseMap, type BugKind, type MapDef } from '../src/world/logic';
import { MAPS } from '../src/world/maps';

const NOW = Date.UTC(2026, 11, 13, 9);

function stores(over: Partial<Stores> = {}): Stores {
  return {
    now: NOW,
    save: null,
    lifetime: blankLifetime(),
    clock: { minutes: 0, days: 0, keys: 0 },
    golf: {},
    golfDaily: { streak: 0, longest: 0 },
    arena: {},
    daily: { days: {}, best: 0 },
    runs: [],
    ledger: { skills: {} },
    tally: blankTally(),
    katas: { best: {}, passed: {} },
    placement: null,
    ...over,
  };
}

/** A small region of the Undertext: a bug of the family and its warden (ids `<id>.b` and `<id>.k`). */
const lair = (id: string, kind: BugKind): MapDef => ({
  id,
  name: `Test ${kind}`,
  theme: 'peaks',
  rows: ['#######', '#b.k.@#', '#######'],
  marks: { b: { t: 'bug', kind }, k: { t: 'bug', kind, warden: true }, '@': { t: 'spawn' } },
});

const FAMILIES: readonly BugKind[] = ['spider', 'mole', 'shifter', 'toad', 'automaton'];
/** The game's maps with a test Undertext below: five lairs, a hub known only by its shrine, and the Core. */
const BELOW: Record<string, MapDef> = {
  ...Object.fromEntries(FAMILIES.map((k) => [`t-${k}`, lair(`t-${k}`, k)])),
  't-hub': { id: 't-hub', name: 'Test Hub', theme: 'peaks', rows: ['#####', '#h.@#', '#####'], marks: { h: { t: 'shrine', hole: 'ut-hub' }, '@': { t: 'spawn' } } },
  't-core': { id: 't-core', name: 'Test Core', theme: 'peaks', rows: ['#####', '#O.@#', '#####'], marks: { O: { t: 'bug', kind: 'overwriter', warden: true }, '@': { t: 'spawn' } } },
};
/** The world above (Acts I and II) as the game has it, so the test Undertext is the only one below. */
const ABOVE = Object.fromEntries(Object.entries(MAPS).filter(([id]) => regionFacts(null).find((r) => r.id === id)!.act < 3));
const WORLD: Record<string, MapDef> = { ...ABOVE, ...BELOW };

const adventure = (over: Partial<SaveData> = {}): SaveData => ({ ...newSave('medium'), ...over });
const factsFor = (over: Partial<Stores> = {}): Facts => factsOf(stores(over), WORLD);
const earned = (over: Partial<Stores> = {}) => new Set(newlyEarned(factsFor(over), {}).map((a) => a.id));
const progress = (id: string, f: Facts) => progressOf(ACHIEVEMENTS.find((a) => a.id === id)!, f);

const lairBugs = (k: BugKind) => [`t-${k}.b`, `t-${k}.k`];
const WARDENS = FAMILIES.map((k) => `t-${k}.k`);
const FALLEN = ['act2', 'act2:done'];

describe('the Undertext on the map', () => {
  it('tells its regions apart by their families, their shrines and their script rooms', () => {
    const acts = new Map(regionFacts(null, WORLD).map((r) => [r.id, r.act]));
    for (const k of FAMILIES) expect(acts.get(`t-${k}`), k).toBe(3);
    expect(acts.get('t-hub')).toBe(3);
    expect(acts.get('t-core')).toBe(3);
    expect(acts.get('hamlet')).toBe(1);
    expect(acts.get('scriptorium')).toBe(2);
  });

  it("picks up the game's own Undertext maps once they are in the world: every family, and the Overwriter", () => {
    const below = regionFacts(null).filter((r) => r.act === 3);
    if (!below.length) return; // Act III's maps arrive with the world lane; until then there is nothing below
    const kinds = new Set(below.flatMap((r) => r.foes.map((x) => x.kind)));
    for (const k of [...FAMILIES, 'overwriter' as const]) expect(kinds.has(k), k).toBe(true);
    for (const k of FAMILIES) expect(below.some((r) => r.foes.some((x) => x.kind === k && x.warden)), `${k} warden`).toBe(true);
  });
});

describe('Undertext achievements', () => {
  it('are twenty or more, each with a fitting badge', () => {
    const mine = ACHIEVEMENTS.filter((a) => a.group === 'undertext');
    expect(mine.length).toBeGreaterThanOrEqual(20);
    for (const a of mine) expect([...a.glyph].length, a.id).toBeLessThanOrEqual(4);
    // each warden is named as the battles name it, with "the" in lower case mid-sentence (Defeat the Weaver)
    for (const k of FAMILIES) {
      const d = ACHIEVEMENTS.find((a) => a.id === `warden-${k}`)!.description;
      expect(d, k).toContain(ENEMIES[k].wardenName.replace(/^The /, 'the '));
      expect(d, k).not.toMatch(/\w The /);
    }
  });

  it('nothing is earned before the stairs, and the stairs are earned by going down', () => {
    const top = earned({ save: adventure({ flags: FALLEN }) });
    expect([...top].filter((id) => ACHIEVEMENTS.find((a) => a.id === id)!.group === 'undertext')).toEqual([]);
    expect(earned({ save: adventure({ map: 't-hub' }) }).has('ut-stairs')).toBe(true);
  });

  it('every region of a family, and its warden', () => {
    for (const k of FAMILIES) {
      const all = earned({ save: adventure({ bugs: lairBugs(k) }) });
      expect(all.has(`ut-${k}s`), k).toBe(true);
      expect(all.has(`warden-${k}`), k).toBe(true);
      const warden = earned({ save: adventure({ bugs: [`t-${k}.k`] }) });
      expect(warden.has(`ut-${k}s`), k).toBe(false);
      expect(warden.has(`warden-${k}`), k).toBe(true);
      // another family's warden earns nothing here
      const other = FAMILIES.find((x) => x !== k)!;
      expect(earned({ save: adventure({ bugs: lairBugs(other) }) }).has(`warden-${k}`), k).toBe(false);
    }
  });

  it('all five wardens, and one on Hard', () => {
    expect(earned({ save: adventure({ bugs: WARDENS }) }).has('ut-wardens')).toBe(true);
    const four = factsFor({ save: adventure({ bugs: WARDENS.slice(1) }) });
    expect(progress('ut-wardens', four)).toEqual({ done: false, have: 4, need: 5 });
    expect(earned({ save: adventure({ bugs: WARDENS.slice(0, 1), difficulty: 'hard' }) }).has('ut-warden-hard')).toBe(true);
    expect(earned({ save: adventure({ bugs: WARDENS.slice(0, 1) }) }).has('ut-warden-hard')).toBe(false);
  });

  it('every bug below', () => {
    const all = [...FAMILIES.flatMap(lairBugs), 't-core.O'];
    expect(earned({ save: adventure({ bugs: all }) }).has('ut-sweep')).toBe(true);
    expect(earned({ save: adventure({ bugs: all.slice(1) }) }).has('ut-sweep')).toBe(false);
  });

  it('The Overwriter, by its bug or by the flag the world sets, once on each difficulty', () => {
    for (const d of DIFFICULTIES) {
      const got = earned({ save: adventure({ difficulty: d, flags: FALLEN, bugs: ['t-core.O'] }) });
      expect(got.has('overwriter'), d).toBe(true);
      for (const e of DIFFICULTIES) expect(got.has(`overwriter-${e}`), `${d} ${e}`).toBe(e === d);
    }
    expect(earned({ save: adventure({ flags: [...FALLEN, 'act3:done'] }) }).has('overwriter')).toBe(true);
    expect(earned({ save: adventure({ flags: FALLEN }) }).has('overwriter')).toBe(false);
  });

  it('script rooms: solved, at par, without an undo, and every one at par', () => {
    const flags = ['script:t-a.R', 'script:t-b.R:par', 'script:t-c.R:clean'];
    const got = earned({ save: adventure({ flags }) });
    for (const id of ['ut-script', 'ut-script-par', 'ut-script-clean']) expect(got.has(id), id).toBe(true);
    expect(scriptFacts(adventure({ flags }), WORLD)).toEqual({ solved: 3, par: 1, clean: 1, rooms: 0 });
    expect(earned({ save: adventure({ flags: ['script:t-a.R'] }) }).has('ut-script-par')).toBe(false);
    // the scriptwright solves every room in the world at par
    const f = factsFor({ save: adventure({ flags }) });
    expect(progress('ut-scripts-par', { ...f, scripts: { ...f.scripts, rooms: 3 } })).toEqual({ done: false, have: 1, need: 3 });
    expect(progress('ut-scripts-par', { ...f, scripts: { solved: 3, par: 3, clean: 0, rooms: 3 } }).done).toBe(true);
    expect(progress('ut-scripts-par', { ...f, scripts: { solved: 0, par: 0, clean: 0, rooms: 0 } }).done).toBe(false);
  });

  it("a room whose stones spell its solved text counts as solved, with or without the world's flag", () => {
    const rooms = Object.values(MAPS).flatMap((d) => parseMap(d).rooms);
    if (!rooms.length) return; // the script rooms come with the world lane's maps
    const [room, other] = rooms;
    const solvedSave = { ...adventure(), scripts: { [room.id]: [...room.def.solved] } };
    expect(scriptFacts(solvedSave).solved).toBe(1);
    expect(scriptFacts(solvedSave).rooms).toBe(rooms.length);
    expect(new Set(newlyEarned(factsOf(stores({ save: solvedSave })), {}).map((a) => a.id)).has('ut-script')).toBe(true);
    // a room edited but not yet opened is not solved; a flag counts once, beside its stones
    const halfway = { ...adventure(), scripts: { [room.id]: ['not', 'yet'] } };
    expect(scriptFacts(halfway).solved).toBe(0);
    const both = { ...adventure({ flags: [`script:${room.id}:par`, ...(other ? [`script:${other.id}`] : [])] }), scripts: { [room.id]: [...room.def.solved] } };
    expect(scriptFacts(both)).toMatchObject({ solved: other ? 2 : 1, par: 1 });
    expect(regionFacts(solvedSave).find((r) => r.roomsSolved > 0)?.reached).toBe(true);
  });

  it('the golf hole of every Undertext shrine', () => {
    const all = Object.fromEntries(UNDERTEXT_HOLES.map((id) => [id, 40]));
    expect(earned({ golf: all }).has('ut-shrines')).toBe(true);
    expect(progress('ut-shrines', factsFor({ golf: { 'ut-hub': 9 } }))).toEqual({ done: false, have: 1, need: 6 });
    const holes = COURSES.flatMap((c) => c.holes).filter((h) => UNDERTEXT_HOLES.includes(h.id));
    if (holes.length === UNDERTEXT_HOLES.length) {
      const gold = Object.fromEntries(holes.map((h) => [h.id, medalLine(h).par]));
      expect(shrineFacts(gold)).toEqual({ played: 6, gold: 6 });
      expect(earned({ golf: gold }).has('ut-shrines-gold')).toBe(true);
    } else expect(shrineFacts(all).gold).toBe(0); // the holes come with the golf lane
  });

  it('every skill the Undertext teaches, practised and then fluent', () => {
    const at = (stage: number, ids = UNDERTEXT_SKILLS): Ledger => ({ skills: Object.fromEntries(ids.map((id) => [id, { ...blankEntry(), stage }])) });
    expect(earned({ ledger: at(2) }).has('ut-scholar')).toBe(true);
    expect(earned({ ledger: at(2) }).has('ut-fluent')).toBe(false);
    expect(earned({ ledger: at(3) }).has('ut-fluent')).toBe(true);
    expect(earned({ ledger: at(3, UNDERTEXT_SKILLS.slice(1)) }).has('ut-scholar')).toBe(false);
    expect(UNDERTEXT.length).toBe(5);
  });
});

describe('solves without an undo', () => {
  it('know an undo from a u typed as text or an argument', () => {
    for (const k of ['xu', 'xU', 'xu<C-r>', 'x:u<CR>', 'x:redo<CR>', 'xg-', '3u']) expect(undid(parseKeys(k)), k).toBe(true);
    for (const k of ['iu<Esc>', 'fu', 'ru', 'vU', 'gUw', ':s/u/v/<CR>', 'dw']) expect(undid(parseKeys(k)), k).toBe(false);
  });

  it('are tallied, kept, and earn the steady badges', () => {
    const round = (keys: string, solved = true, assisted = false) => ({ source: 'battle' as const, keys: parseKeys(keys), solution: 'dw', solved, assisted });
    let t = blankTally();
    t = addRound(t, round('dw'));
    t = addRound(t, round('xudw'));
    t = addRound(t, round('dw', false));
    t = addRound(t, round('dw', true, true));
    expect(t.steady).toBe(1);
    expect(decodeTally(encodeTally(t)).steady).toBe(1);
    expect(decodeTally(JSON.stringify({ v: 1, by: {} })).steady).toBe(0);
    expect(earned({ tally: { ...blankTally(), steady: 50 } }).has('steady-50')).toBe(true);
    expect(earned({ tally: { ...blankTally(), steady: 49 } }).has('steady-50')).toBe(false);
  });
});

describe('the Profile below', () => {
  const badges: Badge[] = ACHIEVEMENTS.map((a) => ({ id: a.id, name: a.name, description: a.description, glyph: a.glyph, tier: a.tier, group: a.group, earned: null, have: 0, need: 1, fresh: false }));
  const page = (save: SaveData) => profileHtml({ facts: factsFor({ save }), badges, tab: 'adventure', sel: 0 });

  it('lists the Undertext in a column of its own, named once its stairs are open', () => {
    const shut = page(adventure({ flags: ['act2'] }));
    expect(shut).toContain('pf-acts');
    expect(shut).toContain('<td>III</td>');
    expect(shut).not.toContain('Test spider');
    expect(shut).not.toContain('Script rooms');
    const open = page(adventure({ flags: FALLEN }));
    expect(open).toContain('Test spider');
    expect(open).toContain('Act III');
    expect(open).toContain('The Overwriter <i class="dim">waiting</i>');
    // a region below that the hero stands in is named, whatever the story says
    expect(page(adventure({ map: 't-hub' }))).toContain('Test Hub');
  });

  it('counts script rooms and says when every act is cleared', () => {
    const done = page(adventure({ flags: [...FALLEN, 'script:t-a.R:par'], bugs: ['t-core.O'] }));
    expect(done).toContain('Every act cleared');
    expect(done).toContain('Script rooms <b>1</b>, <b>1</b> at par');
    expect(done).toContain('The Overwriter <span class="full">fallen</span>');
  });
});
