import { describe, expect, it } from 'vitest';
import { DIALOGS } from '../src/world/dialogs';
import { danceText, follow, homing, melt, playback, Recorder, resting, watchers, type DanceBook } from '../src/world/dance';
import { explore, freshMaps } from '../src/world/explore';
import { tokens, WorldKeys, type KeyContext, type WorldCmd } from '../src/world/keys';
import { applyProgress, meltFlag, parseMap, type GameMap } from '../src/world/logic';
import { MAPS } from '../src/world/maps';
import { Walker } from '../src/world/walker';

/** Every rune of both acts, the Waggle Dance included. */
const EVERY = ['w', 'b', 'e', 'x', '0', '$', 'gg', 'G', 'f', 't', '%', '}', 'm', '/', 'q'];
const all: KeyContext = { can: () => true, recording: false };

function parse(script: string, ctx: KeyContext = all): WorldCmd[] {
  const k = new WorldKeys();
  return tokens(script).flatMap((t) => k.feed(t, ctx) ?? []);
}

const hive = (): GameMap => parseMap(MAPS.hive);
const ent = (m: GameMap, id: string) => m.ents.find((e) => e.id === id)!;
const at = (m: GameMap, id: string) => ({ x: ent(m, id).x, y: ent(m, id).y });

describe('world keys (the parser the scene and the walker share)', () => {
  it('splits scripts into the tokens a keyboard sends', () => {
    expect(tokens('qa2j<CR>gg<Esc>')).toEqual(['q', 'a', '2', 'j', '<CR>', 'g', 'g', '<Esc>']);
    expect(tokens('a<b')).toEqual(['a', '<', 'b']);
  });

  it('reads counts, seeks, gg and the keys that wait for another', () => {
    expect(parse('3l')).toEqual([{ t: 'motion', key: 'l', arg: '', count: 3, again: false }]);
    expect(parse('2fx;')).toEqual([
      { t: 'motion', key: 'f', arg: 'x', count: 2, again: false },
      { t: 'motion', key: 'f', arg: 'x', count: 1, again: true },
    ]);
    expect(parse('tx,')[1]).toMatchObject({ key: 'T', arg: 'x', again: true });
    expect(parse('gg')).toEqual([{ t: 'motion', key: 'gg', arg: '', count: 1, again: false }]);
    expect(parse('gx')).toEqual([{ t: 'bell' }]);
    expect(parse('10j')[0]).toMatchObject({ count: 10 });
    expect(parse('0')[0]).toMatchObject({ key: '0' });
    expect(parse("ma'a`a")).toEqual([{ t: 'mark', name: 'a' }, { t: 'jump', name: 'a' }, { t: 'jump', name: 'a' }]);
    expect(parse('3/')).toEqual([{ t: 'search', back: false, count: 3 }]);
  });

  it('reads q and @ as Vim does: a register after each, a count before @, q alone stops a recording', () => {
    expect(parse('qa')).toEqual([{ t: 'record', name: 'a' }]);
    expect(parse('qA')).toEqual([{ t: 'record', name: 'A' }]);
    expect(parse('q1')).toEqual([{ t: 'bell' }]);
    expect(parse('q', { ...all, recording: true })).toEqual([{ t: 'stop' }]);
    expect(parse('@a')).toEqual([{ t: 'play', name: 'a', count: 1 }]);
    expect(parse('12@@')).toEqual([{ t: 'play', name: '@', count: 12 }]);
    // a seek for the glyph q is a seek, even while recording
    expect(parse('fq', { ...all, recording: true })).toEqual([{ t: 'motion', key: 'f', arg: 'q', count: 1, again: false }]);
  });

  // (this test used to expect `?` to open the grimoire before the Searchlight, which taught Act I that `?` means
  // help; in Vim it searches backward, so out here it does nothing until the Searchlight is found)
  it('refuses keys whose rune is missing, and before the Searchlight ? is unbound', () => {
    const none: KeyContext = { can: (k) => 'hjkl'.includes(k), recording: false };
    expect(parse('qa', none)).toEqual([{ t: 'locked', key: 'q' }, { t: 'edit', key: 'a' }]);
    expect(parse('@a', none)[0]).toEqual({ t: 'locked', key: '@' });
    expect(parse('3w', none)).toEqual([{ t: 'locked', key: 'w' }]);
    expect(parse('?', none)).toEqual([{ t: 'nosearch' }]);
    expect(parse('?', all)).toEqual([{ t: 'search', back: true, count: 1 }]);
  });

  it('ZZ writes and quits, ZQ quits without writing, as Vim does', () => {
    const none: KeyContext = { can: (k) => 'hjkl'.includes(k), recording: false };
    expect(parse('ZZ', none)).toEqual([{ t: 'quit', save: true }]);
    expect(parse('ZQ', none)).toEqual([{ t: 'quit', save: false }]);
    expect(parse('Zx', none)).toEqual([{ t: 'bell' }]);
    expect(parse('Z<Esc>j', none)).toEqual([{ t: 'motion', key: 'j', arg: '', count: 1, again: false }]);
  });
});

describe('dances: recording and playing back (the world macro)', () => {
  it('q stops a recording and is not part of it; a capital register adds on', () => {
    const book: DanceBook = {};
    const r = new Recorder();
    r.start('a');
    for (const t of tokens('2j3lq')) r.feed(t);
    expect(r.stop(book)).toBe('a');
    expect(book.dances?.a).toEqual(['2', 'j', '3', 'l']);
    r.start('A');
    for (const t of tokens('kq')) r.feed(t);
    r.stop(book);
    expect(book.dances?.a).toEqual(['2', 'j', '3', 'l', 'k']);
    expect(r.stop(book)).toBe(null);
  });

  it('@a plays a register count times, @@ plays the last one again, and empty registers say so', () => {
    const book: DanceBook = { dances: { a: ['l', 'j'] } };
    expect(playback(book, 'a', 3)).toEqual({ ok: true, reg: 'a', keys: ['l', 'j', 'l', 'j', 'l', 'j'] });
    expect(playback(book, '@', 1)).toEqual({ ok: true, reg: 'a', keys: ['l', 'j'] });
    expect(playback(book, 'A', 1)).toMatchObject({ ok: true, reg: 'a' });
    expect(playback(book, 'b', 1)).toMatchObject({ ok: false });
    expect(playback({}, '@', 1)).toEqual({ ok: false, error: 'E748: No previously used register' });
    expect(danceText(['2', 'j', ' ', '<CR>'])).toBe('2j<Space><CR>');
  });

  it('a playback walks the hero again from where he stands, and stops at the first stumble', () => {
    const w = new Walker(hive(), 8, 16, EVERY);
    w.type('qa2lq');
    expect([w.x, w.y]).toEqual([10, 16]);
    w.type('@a');
    expect([w.x, w.y]).toEqual([12, 16]);
    w.type('3@@');
    expect([w.x, w.y]).toEqual([18, 16]);
    // a dance that runs into a wall stops right there, as a Vim macro does
    const v = new Walker(hive(), 8, 18, EVERY);
    v.type('qajlq').type('9@a');
    expect([v.x, v.y]).toEqual([10, 20]);
    expect(v.stumbles).toEqual(['j: wall']);
  });

  it('keys a playback sends are not recorded; the keys typed are (so @b inside qa stays @b)', () => {
    const w = new Walker(hive(), 8, 16, EVERY);
    w.type('qblqqa@bjq');
    expect(w.book.dances).toEqual({ b: ['l'], a: ['@', 'b', 'j'] });
  });

  it('a dance that calls itself runs until it stumbles, and one that never stumbles is cut off', () => {
    const w = new Walker(hive(), 17, 16, EVERY);
    // `qa l @a q` records "l@a" (the inner @a plays the empty register and stumbles harmlessly)
    w.type('qal@aq').type('@a');
    expect(w.x).toBe(28);
    const loop = new Walker(hive(), 17, 16, EVERY);
    loop.type('qahlq').type('qbhl@bq').type('@b');
    expect([loop.x, loop.y]).toEqual([17, 16]);
    expect(loop.stumbles.at(-1)).toBe('Interrupted');
  });

  it('marks and searches ride along in a dance', () => {
    const w = new Walker(hive(), 8, 16, EVERY);
    w.type("mz5lqa'zq").type('3l@a');
    expect([w.x, w.y]).toEqual([8, 16]);
  });
});

describe('drones copy a dance, never a walk', () => {
  it('only drones that can see the dancer join in, and they copy each move from where they hover', () => {
    const m = hive();
    const near = watchers(m, 8, 16, []).map((d) => d.id);
    expect(near).toEqual(['hive.d']);
    expect(watchers(m, 46, 9, []).map((d) => d.id).sort()).toEqual(['hive.i', 'hive.k']);
    expect(watchers(m, 37, 26, []).map((d) => d.id)).toEqual(['hive.b']);
    expect(watchers(m, 2, 15, [])).toEqual([]);
    const d = ent(m, 'hive.d');
    // a drone that bumps just waits: its pen goes down first
    expect(follow(m, [d], 'l')).toEqual([]);
    expect(follow(m, [d], 'j')).toEqual([d]);
    expect([d.x, d.y]).toEqual([11, 12]);
    expect(follow(m, [d], 'G')).toEqual([d]);
    expect([d.x, d.y]).toEqual([11, 13]);
  });

  it('a drone that loses sight of the hero flies home; one resting in melted wax stays', () => {
    const m = hive();
    const d = ent(m, 'hive.d');
    d.y = 13;
    expect(homing(m, 12, 16, [])).toEqual([]);
    expect(homing(m, 40, 12, [])).toEqual([d]);
    expect([d.x, d.y]).toEqual([11, 11]);
    const flags = [meltFlag('hive.M')];
    applyProgress(m, { bugs: [], chests: [], flags });
    expect(at(m, 'hive.d')).toEqual(at(m, 'hive.e'));
    expect(resting(m, d, flags)).toBe(true);
    expect(homing(m, 40, 12, flags)).toEqual([]);
    expect(ent(m, 'hive.M').gone).toBe(true);
  });

  it('wax melts only when every one of its cradles holds a drone', () => {
    const m = hive();
    const flags: string[] = [];
    Object.assign(ent(m, 'hive.i'), at(m, 'hive.j'));
    expect(melt(m, flags)).toEqual([]);
    Object.assign(ent(m, 'hive.k'), at(m, 'hive.l'));
    expect(melt(m, flags).map((w) => w.id)).toEqual(['hive.O']);
    expect(flags).toEqual([meltFlag('hive.O')]);
  });
});

/**
 * The Hive's three dance puzzles, each solved by a script played through the walker (the scene's
 * parser and rules, minus the animation), and each refusing the same moves made as a plain walk.
 */
describe('the Hive: dance puzzles are solvable, and only by dancing', () => {
  it('the Waggle Floor: record the drone\'s road, play it back, and the stair unwaxes', () => {
    const walk = new Walker(hive(), 8, 16, EVERY).type('2j3l2j3l');
    expect(walk.flags).toEqual([]);
    expect(at(walk.map, 'hive.d')).toEqual({ x: 11, y: 11 });

    const w = new Walker(hive(), 8, 16, EVERY).type('qa2j3lq@a');
    expect(w.flags).toEqual([meltFlag('hive.M')]);
    expect(at(w.map, 'hive.d')).toEqual(at(w.map, 'hive.e'));
    // the stair is open: up the stanza of hot wax to the gallery hall
    const up = new Walker(w.map, 12, 9, EVERY).type('l{');
    expect([up.x, up.y]).toEqual([13, 5]);
  });

  it('the twin combs: one cell recorded, then a counted playback carries the drone the length of its comb', () => {
    const walk = new Walker(hive(), 36, 26, EVERY).type('l' + 'G$gg$'.repeat(5));
    expect([walk.x, walk.y]).toEqual([57, 26]);
    expect(walk.flags).toEqual([]);

    const w = new Walker(hive(), 36, 26, EVERY).type('lqaG$gg$q4@a');
    expect([w.x, w.y]).toEqual([57, 26]);
    expect(w.flags).toEqual([meltFlag('hive.N')]);
    w.type('ll');
    expect(w.opened).toEqual(['hive.q']);

    // short by one: the drone stops a cell early, and one more playback from the start finishes it
    const short = new Walker(hive(), 36, 26, EVERY).type('lmsqa2j2l2k2lq3@a');
    expect(short.flags).toEqual([]);
    expect(at(short.map, 'hive.b')).toEqual({ x: 53, y: 22 });
    short.type("'s@a");
    expect(short.flags).toEqual([meltFlag('hive.N')]);
  });

  it('two pens, one wax: a single dance brings both drones home, and half a dance melts nothing', () => {
    const half = new Walker(hive(), 46, 7, EVERY).type("msqa2j3lq's@a");
    expect(at(half.map, 'hive.i')).toEqual(at(half.map, 'hive.j'));
    expect(half.flags).toEqual([]);
    half.type("qb2jq's@b");
    expect(half.flags).toEqual([meltFlag('hive.O')]);

    const w = new Walker(hive(), 46, 7, EVERY).type("msqa2j3l2jq's@a");
    expect(w.flags).toEqual([meltFlag('hive.O')]);
    w.type('6kl');
    expect([w.x, w.y]).toEqual([49, 5]);
  });

  it('none of it can be done without the Waggle Dance', () => {
    const w = new Walker(hive(), 8, 16, EVERY.filter((r) => r !== 'q')).type('qa2j3lq@a');
    expect(w.flags).toEqual([]);
    expect(w.book.dances).toBeUndefined();
  });
});

describe('the Hive as a whole', () => {
  const talks = () => ({ bugs: [], chests: [], flags: Object.keys(DIALOGS).map((d) => `talk:${d}`) });
  const explored = (runes: string[]) => {
    const maps = freshMaps();
    return explore(['hive', maps.hive.spawns.a.x, maps.hive.spawns.a.y], { runes, collect: false, travel: false, progress: talks() }, maps);
  };

  it('the Waggle Dance is found in the comb before any wax, and the Queen waits past the Waggle Floor', () => {
    const before = explored(EVERY.filter((r) => r !== 'q'));
    expect(before.met.has('hive.c')).toBe(true);
    expect(before.met.has('hive.Z')).toBe(false);
    const after = explored(EVERY);
    expect(after.met.has('hive.Z')).toBe(true);
    expect(after.progress.flags).toEqual(expect.arrayContaining(['hive.M', 'hive.N', 'hive.O'].map(meltFlag)));
  });

  it('the drones of different puzzles never watch the same floor', () => {
    const m = hive();
    const drones = m.ents.filter((e) => e.def.t === 'drone');
    const reached = explored(EVERY);
    for (const k of reached.cells) {
      if (!k.startsWith('hive:')) continue;
      const [x, y] = k.slice(5).split(',').map(Number);
      const walls = new Set(watchers(m, x, y, []).map((d) => (d.def as { cradle: string }).cradle).map((c) => (ent(m, c).def as { melts: string }).melts));
      expect(walls.size, `${x},${y} is watched by ${[...walls]}`).toBeLessThanOrEqual(1);
    }
    expect(drones.length).toBe(4);
  });
});
