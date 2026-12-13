import { describe, expect, it } from 'vitest';
import { applyProgress, jumpTo, keywordAt, parseMap, parseSearch, resolveMotion, searchHits, searchMotion, wordAt, type MapDef } from '../src/world/logic';
import { cellKey, explore } from '../src/world/explore';
import { LiftedGates } from '../src/world/gates';
import { deleteMarks, getMark, isMarkName, lastOffset, listMarks, markList, setMark, wrapped, type MarkBook } from '../src/world/jumps';
import { MAPS } from '../src/world/maps';
import { Walker } from '../src/world/walker';

/** A one-off map for a rule: rows plus marks, spawn `s`. */
const map = (rows: string[], marks: MapDef['marks'] = {}) => parseMap({ id: 't', name: 'Test', theme: 'meadow', rows, marks: { s: { t: 'spawn' }, ...marks } });

describe('paragraph leaps: { and } (findpar on its side)', () => {
  // column 2 reads, top to bottom: gap, stone, stone, gap, gap, stone, gap
  const col = map(['.....', '..p..', '..q..', '.....', '.....', '..r..', '.....'], {
    p: { t: 'glyphs', text: 'p' },
    q: { t: 'glyphs', text: 'q' },
    r: { t: 'glyphs', text: 'r' },
  });

  it('} from a gap skips the gaps, then the run of stones, and lands on the first gap past it', () => {
    expect(resolveMotion(col, 2, 0, '}')).toMatchObject({ ok: true, x: 2, y: 3, kind: 'leap' });
  });

  it('} from inside a run (even its last stone) lands just past the run, as Vim does from a paragraph', () => {
    expect(resolveMotion(col, 2, 1, '}')).toMatchObject({ ok: true, y: 3 });
    expect(resolveMotion(col, 2, 2, '}')).toMatchObject({ ok: true, y: 3 });
  });

  it('a count crosses several runs; { goes up', () => {
    expect(resolveMotion(col, 2, 0, '}', '', 2)).toMatchObject({ ok: true, y: 6 });
    expect(resolveMotion(col, 2, 6, '{')).toMatchObject({ ok: true, y: 4 });
    expect(resolveMotion(col, 2, 6, '{', '', 2)).toMatchObject({ ok: true, y: 0 });
  });

  it('no run that way, or a run that runs off the land, is no leap at all', () => {
    expect(resolveMotion(col, 2, 6, '}')).toMatchObject({ ok: false, why: 'none' });
    expect(resolveMotion(col, 0, 3, '}')).toMatchObject({ ok: false, why: 'none' });
    const edge = map(['..s..', '..a..'], { a: { t: 'glyphs', text: 'a' } });
    expect(resolveMotion(edge, 2, 0, '}')).toMatchObject({ ok: false, why: 'none' });
  });

  it('it vaults embers and water but not walls, and needs somewhere to land', () => {
    const lava = map(['.....', '..h..', '..~..', '.....'], { h: { t: 'glyphs', text: 'h', hot: '!' } });
    // the run is the ember; the water below it is the first gap, so the leap ends in the water
    expect(resolveMotion(lava, 2, 0, '}')).toMatchObject({ ok: false, why: 'liquid', y: 2 });
    const hot = map(['.....', '..h..', '..i..', '.....'], { h: { t: 'glyphs', text: 'h', hot: '!' }, i: { t: 'glyphs', text: 'i', hot: '!' } });
    expect(resolveMotion(hot, 2, 0, '}')).toMatchObject({ ok: true, y: 3 });
    const wall = map(['.....', '..#..', '..a..', '.....'], { a: { t: 'glyphs', text: 'a' } });
    expect(resolveMotion(wall, 2, 0, '}')).toMatchObject({ ok: false, why: 'tall' });
  });
});

describe('search: / ? n N * #', () => {
  // rows of text: "go", "ego ago" (the e burns) and "gone" (its g burns), with water between
  const lake = map(['g......', '~~~~~~~', 'x..~a..', '~~~~~~~', 'n......'], {
    g: { t: 'glyphs', text: 'go' },
    x: { t: 'glyphs', text: 'ego', hot: '!..' },
    a: { t: 'glyphs', text: 'ago', hot: '...' },
    n: { t: 'glyphs', text: 'gone', hot: '!...' },
  });

  it('finds every match on the stones, in reading order, overlapping ones too', () => {
    expect(searchHits(lake, 'go').map((h) => [h.x, h.y])).toEqual([[0, 0], [1, 2], [5, 2], [0, 4]]);
    expect(searchHits(lake, 'o').length).toBe(4);
    const twins = map(['a..'], { a: { t: 'glyphs', text: 'aaa' } });
    expect(searchHits(twins, 'aa').map((h) => h.x)).toEqual([0, 1]);
    // the Searchlight shows only stones: a match may not start on open ground
    expect(searchHits(lake, 'o a').length).toBe(1);
    expect(searchHits(lake, ' a').length).toBe(0);
  });

  it('accepts Vim patterns', () => {
    expect(searchHits(lake, '\\<go\\>').map((h) => [h.x, h.y])).toEqual([[0, 0]]);
    expect(searchHits(lake, 'g.').length).toBe(4);
  });

  it('/ blinks to the next match after the hero and wraps around; ? and N go back', () => {
    expect(searchMotion(lake, 0, 0, 'go', false)).toMatchObject({ ok: true, x: 1, y: 2, kind: 'warp' });
    expect(searchMotion(lake, 1, 2, 'go', false)).toMatchObject({ ok: true, x: 5, y: 2 });
    // past the last match it continues at the top, as with 'wrapscan'
    expect(searchMotion(lake, 6, 4, 'go', false)).toMatchObject({ ok: true, x: 0, y: 0 });
    expect(searchMotion(lake, 5, 2, 'go', true)).toMatchObject({ ok: true, x: 1, y: 2 });
    expect(searchMotion(lake, 0, 0, 'go', true)).toMatchObject({ ok: false, why: 'ember', x: 0, y: 4 });
  });

  it('a count skips matches; an ember at the start of a match still burns', () => {
    expect(searchMotion(lake, 0, 0, 'go', false, 2)).toMatchObject({ ok: true, x: 5, y: 2 });
    expect(searchMotion(lake, 0, 0, 'go', false, 3)).toMatchObject({ ok: false, why: 'ember', x: 0, y: 4 });
    // ...so name the cooler part of the word
    expect(searchMotion(lake, 0, 0, 'one', false)).toMatchObject({ ok: true, x: 1, y: 4 });
  });

  it('offsets: /pat/e lands on the end, s+1 one stone in', () => {
    expect(searchMotion(lake, 0, 0, 'gone', false, 1, { end: true, off: 0 })).toMatchObject({ ok: true, x: 3, y: 4 });
    expect(searchMotion(lake, 0, 0, 'gone', false, 1, { end: false, off: 1 })).toMatchObject({ ok: true, x: 1, y: 4 });
    expect(parseSearch('gone/e', '/')).toEqual({ pattern: 'gone', offset: { end: true, off: 0 } });
    expect(parseSearch('gone/e-1', '/')).toEqual({ pattern: 'gone', offset: { end: true, off: -1 } });
    expect(parseSearch('gone/s+2', '/')).toEqual({ pattern: 'gone', offset: { end: false, off: 2 } });
    expect(parseSearch('a\\/b', '/')).toEqual({ pattern: 'a\\/b', offset: { end: false, off: 0 } });
    expect(parseSearch('gone?b', '?')).toEqual({ pattern: 'gone', offset: { end: false, off: 0 } });
    // a line offset has no meaning out here
    expect(parseSearch('gone/+1', '/')).toBeNull();
  });

  it('no match is E486; the only match under your feet goes nowhere', () => {
    expect(searchMotion(lake, 0, 0, 'zzz', false)).toMatchObject({ ok: false, why: 'nomatch' });
    expect(searchMotion(lake, 0, 0, 'go\\>', false)).toMatchObject({ ok: true });
    const one = map(['a..'], { a: { t: 'glyphs', text: 'ab' } });
    expect(searchMotion(one, 0, 0, 'ab', false)).toMatchObject({ ok: false, why: 'none' });
  });

  it('* and # search for the keyword under the hero, or the next one on his row', () => {
    expect(wordAt(lake, 0, 0)).toBe('go');
    expect(wordAt(lake, 1, 0)).toBe('go');
    expect(wordAt(lake, 3, 2)).toBe('ago');
    expect(wordAt(lake, 3, 0)).toBeNull();
    // ...and where that keyword starts, which is where Vim's search for it starts
    expect(keywordAt(lake, 1, 0)).toEqual({ word: 'go', x: 0 });
    expect(keywordAt(lake, 3, 2)).toEqual({ word: 'ago', x: 4 });
  });

  it('a search can start elsewhere than the hero (from a word\'s first letter, it skips that word)', () => {
    // standing on the `o` of the first `go`, a search from its `g` finds the next one, not this one
    expect(searchMotion(lake, 1, 0, 'go', false, 1, undefined, { x: 0, y: 0 })).toMatchObject({ ok: true, x: 1, y: 2 });
    expect(searchMotion(lake, 6, 2, 'go', true, 1, undefined, { x: 5, y: 2 })).toMatchObject({ ok: true, x: 1, y: 2 });
  });

  it('an offset that points past the stones of its match is its own failure, not "already here"', () => {
    expect(searchMotion(lake, 0, 0, 'gone', false, 1, { end: true, off: 1 })).toMatchObject({ ok: false, why: 'offstone', x: 4, y: 4 });
  });

  it('/<CR> with nothing typed keeps the last offset; //<CR> and a new pattern bring their own', () => {
    const last = { pattern: 'moon', back: false, offset: { end: true, off: 0 } };
    expect(lastOffset('', last)).toEqual({ end: true, off: 0 });
    expect(lastOffset('/', last)).toBeUndefined();
    expect(lastOffset('sun', last)).toBeUndefined();
    expect(lastOffset('', undefined)).toBeUndefined();
  });
});

describe('marks: jumping back to a tile', () => {
  const m = map(['s....', '.~~~.', '..c..'], { c: { t: 'chest', lesson: 'heart' } });

  it('lands on open ground, whatever lies between', () => {
    expect(jumpTo(m, 0, 0, 4, 2)).toMatchObject({ ok: true, x: 4, y: 2, kind: 'warp' });
  });

  it('refuses water, people and things, the same tile, and tiles off the map', () => {
    expect(jumpTo(m, 0, 0, 2, 1)).toMatchObject({ ok: false, why: 'liquid' });
    expect(jumpTo(m, 0, 0, 2, 2)).toMatchObject({ ok: false, why: 'entity' });
    expect(jumpTo(m, 0, 0, 0, 0)).toMatchObject({ ok: false, why: 'none' });
    expect(jumpTo(m, 0, 0, 9, 9)).toMatchObject({ ok: false, why: 'nomark' });
  });
});

describe('seals and portcullises', () => {
  const m = map(['s.S.B', '.....', '.L.P.'], {
    S: { t: 'seal', bug: 't.B' },
    B: { t: 'bug', kind: 'crab', warden: true },
    L: { t: 'lever', opens: 't.P', moves: 3 },
    P: { t: 'portcullis' },
  });

  it('a seal breaks once its warden is beaten', () => {
    expect(resolveMotion(m, 1, 0, 'l')).toMatchObject({ ok: false, why: 'entity' });
    applyProgress(m, { bugs: ['t.B'], chests: [], flags: [] });
    expect(resolveMotion(m, 1, 0, 'l')).toMatchObject({ ok: true });
  });

  it('a portcullis is always shut when a land is loaded', () => {
    m.ents.find((e) => e.id === 't.P')!.gone = true;
    applyProgress(m, { bugs: [], chests: [], flags: [] });
    expect(resolveMotion(m, 2, 2, 'l')).toMatchObject({ ok: false, why: 'entity' });
  });
});

describe('a lever lifts its portcullis for a few moves', () => {
  /** The lever is a long walk from the gate; the treasure room lies behind it. */
  const def = (moves: number): MapDef => ({
    id: 'lv',
    name: 'Lever test',
    theme: 'meadow',
    rows: [
      '###########',
      '#c#########',
      '#P#########',
      '#s........#',
      '#########.#',
      '#L........#',
      '###########',
    ],
    marks: {
      s: { t: 'spawn' },
      c: { t: 'chest', lesson: 'heart' },
      P: { t: 'portcullis' },
      L: { t: 'lever', opens: 'lv.P', moves },
    },
  });
  const run = (moves: number, runes: string[]) => {
    const maps = { lv: parseMap(def(moves)) };
    return explore(['lv', 1, 3], { runes, collect: false }, maps);
  };

  it('too far to run back in three moves, even with dashes', () => {
    expect(run(3, ['0', '$', 'gg', 'G']).met.has('lv.c')).toBe(false);
  });

  it('a mark at the gate makes it one jump', () => {
    expect(run(3, ['m']).met.has('lv.c')).toBe(true);
  });

  it('given enough moves, legs will do', () => {
    expect(run(17, []).met.has('lv.c')).toBe(false);
    expect(run(18, []).met.has('lv.c')).toBe(true);
    expect(run(18, []).cells.has(cellKey('lv', 1, 2))).toBe(true);
  });
});

describe('the mark book (marks as the save keeps them)', () => {
  it('lowercase marks belong to their land; capitals work from anywhere', () => {
    const book: MarkBook = {};
    setMark(book, 'a', { map: 'tally', x: 3, y: 4 });
    setMark(book, 'B', { map: 'echo', x: 5, y: 6 });
    expect(getMark(book, 'a', 'tally')).toEqual({ map: 'tally', x: 3, y: 4 });
    expect(getMark(book, 'a', 'echo')).toBeNull();
    expect(getMark(book, 'B', 'tally')).toEqual({ map: 'echo', x: 5, y: 6 });
    expect(getMark(book, 'z', 'tally')).toBeNull();
  });

  it("' and the backtick name the same jump-back mark, which a new mark of that name replaces", () => {
    const book: MarkBook = {};
    setMark(book, "'", { map: 'grep', x: 1, y: 1 });
    expect(getMark(book, '`', 'grep')).toEqual({ map: 'grep', x: 1, y: 1 });
    setMark(book, '`', { map: 'grep', x: 2, y: 2 });
    expect(getMark(book, "'", 'grep')).toEqual({ map: 'grep', x: 2, y: 2 });
    setMark(book, 'a', { map: 'grep', x: 1, y: 1 });
    setMark(book, 'a', { map: 'grep', x: 9, y: 9 });
    expect(getMark(book, 'a', 'grep')).toEqual({ map: 'grep', x: 9, y: 9 });
  });

  it(':marks lists the jump-back mark first, then letters, then capitals with their land', () => {
    const book: MarkBook = {};
    setMark(book, 'b', { map: 'hive', x: 0, y: 1 });
    setMark(book, 'a', { map: 'hive', x: 4, y: 2 });
    setMark(book, "'", { map: 'hive', x: 7, y: 7 });
    setMark(book, 'C', { map: 'archive', x: 2, y: 3 });
    expect(listMarks(book, 'hive', (id) => id.toUpperCase())).toEqual(["' 8:8", 'a 3:5', 'b 2:1', 'C 4:3 ARCHIVE']);
  });

  it(':delmarks reads ranges of one case, in order, and ignores spaces', () => {
    expect(markList('a b')).toEqual(['a', 'b']);
    expect(markList('a-c')).toEqual(['a', 'b', 'c']);
    expect(markList('B-D x')).toEqual(['B', 'C', 'D', 'x']);
    expect(markList('c-a')).toBeNull();
    expect(markList('a-C')).toBeNull();
    expect(markList('a-')).toBeNull();
    const book: MarkBook = {};
    for (const ch of 'abcd') setMark(book, ch, { map: 'tally', x: 1, y: 1 });
    expect(deleteMarks(book, 'tally', 'a-c')).toBe(3);
    expect(Object.keys(book.marks!.tally)).toEqual(['d']);
    expect(deleteMarks(book, 'tally', 'c-a')).toBe(0);
  });

  it(':delmarks removes the marks it names, and ! clears every letter of this land', () => {
    const book: MarkBook = {};
    for (const ch of 'abc') setMark(book, ch, { map: 'tally', x: 1, y: 1 });
    setMark(book, 'D', { map: 'tally', x: 1, y: 1 });
    expect(deleteMarks(book, 'tally', 'a D')).toBe(2);
    expect(getMark(book, 'a', 'tally')).toBeNull();
    expect(getMark(book, 'D', 'tally')).toBeNull();
    expect(deleteMarks(book, 'tally', '!')).toBe(2);
    expect(listMarks(book, 'tally', (id) => id)).toEqual([]);
    expect(isMarkName('a') && isMarkName('Z') && !isMarkName("'") && !isMarkName('1')).toBe(true);
  });

  it('a search that ran off the end and came round says so', () => {
    expect(wrapped({ x: 5, y: 5 }, { x: 1, y: 1 }, false)).toBe(true);
    expect(wrapped({ x: 5, y: 5 }, { x: 9, y: 5 }, false)).toBe(false);
    expect(wrapped({ x: 5, y: 5 }, { x: 9, y: 9 }, true)).toBe(true);
    expect(wrapped({ x: 5, y: 5 }, { x: 4, y: 5 }, true)).toBe(false);
  });
});

describe('lifted gates count the hero\'s moves', () => {
  const land = () => map(['s.P..'], { P: { t: 'portcullis' } });

  it('a gate lifted for three moves drops at the end of the third', () => {
    const m = land();
    const gates = new LiftedGates();
    const door = m.ents.find((e) => e.def.t === 'portcullis')!;
    gates.lift(door, 3);
    expect(door.gone).toBe(true);
    expect(gates.tick(m, 1, 0)).toEqual([]);
    expect(gates.movesLeft(door.id)).toBe(2);
    expect(gates.tick(m, 0, 0)).toEqual([]);
    expect(gates.tick(m, 1, 0)).toEqual([door]);
    expect(door.gone).toBe(false);
    expect(gates.movesLeft(door.id)).toBeUndefined();
  });

  it('never drops onto the hero: it waits until he steps off', () => {
    const m = land();
    const gates = new LiftedGates();
    const door = m.ents.find((e) => e.def.t === 'portcullis')!;
    gates.lift(door, 1);
    expect(gates.tick(m, 2, 0)).toEqual([]);
    expect(gates.movesLeft(door.id)).toBe(0);
    expect(gates.tick(m, 3, 0)).toEqual([door]);
  });

  it('leaving a land drops them all', () => {
    const m = land();
    const gates = new LiftedGates();
    const door = m.ents.find((e) => e.def.t === 'portcullis')!;
    gates.lift(door, 5);
    gates.dropAll(m);
    expect(door.gone).toBe(false);
    expect(gates.movesLeft(door.id)).toBeUndefined();
  });
});

describe('the Walker searches as the scene does (Lantern Lake)', () => {
  const lake = () => parseMap(MAPS.grep);
  const SEARCH = ['w', 'b', 'e', '/'];

  it('`*` and `#` skip the word they picked', () => {
    const w = new Walker(lake(), 7, 16, SEARCH).type('*');
    expect([w.x, w.y]).toEqual([8, 3]);
    const v = new Walker(lake(), 10, 16, SEARCH).type('#');
    expect([v.x, v.y]).toEqual([8, 3]);
  });

  it('`/<CR>` keeps the last offset', () => {
    const w = new Walker(lake(), 2, 15, SEARCH).type('/moon/e<CR>');
    expect([w.x, w.y]).toEqual([11, 16]);
    w.type('/<CR>');
    expect([w.x, w.y]).toEqual([11, 3]);
  });
});
