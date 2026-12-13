import { describe, expect, it } from 'vitest';
import { parseKeys } from '../src/vim/keys';
import { hasRune, scrollById } from '../src/world/content';
import { DIALOGS } from '../src/world/dialogs';
import { explore, freshMaps, groundBeyond, roomOpen, searchTargets, successors, type ExploreOptions, type Progress, type Reckoning } from '../src/world/explore';
import { Lectern, type LecternOutcome } from '../src/world/lectern';
import { applyProgress, entAt, paintRoom, parseMap, resolveMotion, roomAt, standable, type Ent, type GameMap, type MapDef, type Room } from '../src/world/logic';
import { MAPS } from '../src/world/maps';
import { ACT3_MAPS } from '../src/world/maps-act3';
import { burns, judgeKey, readEx, roomCells, roomNeeds, type RoomDef } from '../src/world/script';
import { COURSES, UNDERTEXT_SHRINE_HOLES } from '../src/golf/holes';

/** Act III: the Undertext. Script rooms through the real engine, the doors in order, every secret, no softlocks. */

const ACT3 = Object.keys(ACT3_MAPS);
/** The runes of Acts I and II, which every hero has by the time the stairs open. */
const EVERY = ['w', 'b', 'e', 'x', '0', '$', 'gg', 'G', 'f', 't', '%', '}', 'm', '/', 'q'];
/** Act III's runes, in the order the halls hand them out. */
const EDIT = ['v', ':m', ':s', ':g', ':norm'];
const ALL = [...EVERY, ...EDIT];
/** Every key a rune can bring, so banning a rune bans its whole family. */
const KEYS = ['w', 'b', 'e', 'W', 'B', 'E', 'x', '0', '$', 'gg', 'G', 'f', 'F', 't', 'T', ';', ',', '%', '{', '}', 'm', "'", '`', '/', '?', 'n', 'N', '*', '#', 'q', '@', 'v', 'V', '<C-v>', ':m', ':t', ':d', ':s', '&', 'g&', ':g', ':v', ':norm'];
const family = (rune: string) => KEYS.filter((k) => hasRune([rune], k));
const talks = (): Progress => ({ bugs: [], chests: [], flags: Object.keys(DIALOGS).map((d) => `talk:${d}`) });

/** Every script room of Act III, with the map it lies on. */
const ROOMS: { map: string; room: Room }[] = ACT3.flatMap((id) => parseMap(MAPS[id]).rooms.map((room) => ({ map: id, room })));
const roomDef = (map: string, name: string) => ROOMS.find((r) => r.map === map && r.room.def.name === name)!.room.def;
const solvedAll = (except?: string): Record<string, string[]> =>
  Object.fromEntries(ROOMS.filter(({ room }) => room.id !== except).map(({ room }) => [room.id, room.def.solved]));

/** Explore one land alone, from its entry. */
function land(mid: string, opts: ExploreOptions = {}) {
  const maps = freshMaps();
  const sp = maps[mid].spawns.a;
  return explore([mid, sp.x, sp.y], { runes: ALL, collect: false, travel: false, progress: talks(), ...opts }, maps);
}
const stood = (run: { cells: Set<string> }, mid: string, x: number, y: number) => run.cells.has(`${mid}:${x},${y}`);
const entOf = (id: string): Ent => {
  const mid = id.slice(0, id.indexOf('.'));
  return parseMap(MAPS[mid]).ents.find((e) => e.id === id)!;
};

/** Type a key script at a fresh lectern; `can` says which runes the hero holds. */
function play(def: RoomDef, keys: string, can: (rune: string) => boolean, lines: readonly string[] = def.text) {
  const lectern = new Lectern(def, lines, can);
  const outs: LecternOutcome[] = [];
  for (const k of parseKeys(keys)) outs.push(lectern.key(k));
  return { lectern, outs, lines: lectern.lines };
}

describe('script rooms: the text is the terrain', () => {
  const at = (cells: ReturnType<typeof roomCells>, x: number, y: number) => cells[y][x];

  it('capitals are walls, lower case is floor, and a space shows the ground', () => {
    const c = roomCells({ w: 5, h: 2, gap: '~' }, ['aB c']);
    expect(at(c, 0, 0)).toMatchObject({ glyph: 'a', wall: false, t: '~', hot: false });
    expect(at(c, 1, 0)).toMatchObject({ glyph: 'B', wall: true, t: '#', ground: '~' });
    expect(at(c, 2, 0)).toMatchObject({ glyph: null, t: '~' });
    expect(at(c, 3, 0)).toMatchObject({ glyph: 'c', wall: false });
    // past the end of a line, and below the last line: the ground
    expect(at(c, 4, 0)).toMatchObject({ glyph: null, t: '~' });
    expect(c[1].every((cell) => cell.glyph === null && cell.t === '~')).toBe(true);
  });

  it('a door reads SHUT until it reads OPEN, and only a whole word is a door', () => {
    const c = roomCells({ w: 16, h: 2, gap: '_' }, ['SHUT OPEN', 'OPENED SHUTTERS']);
    for (let x = 0; x < 4; x++) expect(at(c, x, 0)).toMatchObject({ wall: true, door: 'shut' });
    for (let x = 5; x < 9; x++) expect(at(c, x, 0)).toMatchObject({ wall: false, door: 'open', t: '_' });
    for (let x = 0; x < 15; x++) if (x !== 6) expect(at(c, x, 1)).toMatchObject({ wall: true, door: undefined });
  });

  it('a line with an ember in it burns; its walls stay walls', () => {
    expect(burns('ash ember')).toBe(true);
    expect(burns('remember')).toBe(true);
    expect(burns('EMBER')).toBe(false);
    const c = roomCells({ w: 6, h: 2, gap: '_' }, ['emBer', 'ashes']);
    expect(at(c, 0, 0)).toMatchObject({ hot: false }); // "emBer" has no "ember" in it
    const d = roomCells({ w: 6, h: 1, gap: '_' }, ['emberX']);
    expect(d[0].slice(0, 5).every((cell) => cell.hot && !cell.wall)).toBe(true);
    expect(at(d, 5, 0)).toMatchObject({ wall: true, hot: false });
  });

  it('a room laid on a map changes the land, and the land reads its new text', () => {
    const def: RoomDef = { name: 'test', text: ['WALL'], w: 4, h: 2, gap: '_', runes: ['v'], solution: '', solved: [], hint: [] };
    const md: MapDef = {
      id: 't',
      name: 'T',
      theme: 'undertext',
      rows: ['######', '#Q___#', '#____#', '#a___#', '######'],
      marks: { Q: { t: 'script', room: def }, a: { t: 'spawn' } },
    };
    const m = parseMap(md);
    const room = m.rooms[0];
    expect(room).toMatchObject({ id: 't.Q', x: 1, y: 1 });
    expect(roomAt(m, 4, 2)).toBe(room);
    expect(roomAt(m, 1, 3)).toBe(null);
    expect(resolveMotion(m, 1, 3, 'k')).toMatchObject({ ok: true }); // the gap row under the wall is floor
    expect(resolveMotion(m, 1, 2, 'k')).toMatchObject({ ok: false, why: 'wall' });
    paintRoom(m, room, ['wall', 'ab']);
    expect(resolveMotion(m, 1, 2, 'k')).toMatchObject({ ok: true });
    // the word motions read the new stones at once
    expect(resolveMotion(m, 1, 2, 'w')).toMatchObject({ ok: false, why: 'none' });
    expect(resolveMotion(m, 1, 1, 'e')).toMatchObject({ ok: true, x: 4 });
    // and a saved room comes back as it was left
    const again = parseMap(md);
    applyProgress(again, { bugs: [], chests: [], flags: [], scripts: { 't.Q': ['wa'] } });
    expect(standable(again.cells[1][2])).toBe(true);
    expect(again.cells[1][3].glyph).toBe(null);
  });

  it('a raised stone is tall: no leap or stanza carries the hero over it', () => {
    const def: RoomDef = { name: 'test', text: ['', 'WALL', ''], w: 4, h: 3, gap: '_', runes: [], solution: '', solved: [], hint: [] };
    const m = parseMap({
      id: 't',
      name: 'T',
      theme: 'undertext',
      rows: ['######', '#Q___#', '#____#', '#____#', '#____#', '######'],
      marks: { Q: { t: 'script', room: def } },
    });
    // from below the room, the stanza is its one raised row: leaping it would land on the floor above
    expect(resolveMotion(m, 1, 4, '{')).toMatchObject({ ok: false, why: 'tall' });
    paintRoom(m, m.rooms[0], ['', 'wall', '']);
    expect(resolveMotion(m, 1, 4, '{')).toMatchObject({ ok: true, x: 1, y: 1 });
  });
});

describe('every room opens with its scripted solution, through the real engine', () => {
  for (const { map, room } of ROOMS) {
    const def = room.def;
    const needs = roomNeeds(def);
    describe(`${room.id}: ${def.name}`, () => {
      it(`${def.solution} gives the solved stones, with ${needs.join(' ') || 'no rune'} in hand`, () => {
        const { outs, lines } = play(def, def.solution, (r) => needs.includes(r));
        for (const o of outs) expect(o.kind, JSON.stringify(o)).toBe('ok');
        expect(outs.some((o) => o.kind === 'ok' && o.bell)).toBe(false);
        expect(lines).toEqual(def.solved);
      });

      it('needs every rune it names, and its lectern answers to nothing else', () => {
        for (const rune of needs) {
          const without = play(def, def.solution, (r) => r !== rune && needs.includes(r));
          expect(without.lines, `${room.id} without ${rune}`).not.toEqual(def.solved);
          expect(without.outs.some((o) => o.kind === 'locked' && o.rune === rune), `${room.id} names ${rune}`).toBe(true);
        }
        // every rune in hand: the room's own still work, and no other rune is answered
        for (const rune of ['v', ':m', ':s', ':g', ':norm'].filter((r) => !def.runes.includes(r))) {
          const probe = rune === 'v' ? 'V' : rune === ':m' ? ':1d<CR>' : rune === ':s' ? ':s/a/b/<CR>' : rune === ':g' ? ':g/a/d<CR>' : ':norm x<CR>';
          const { outs, lines } = play(def, probe, () => true);
          expect(outs.some((o) => o.kind === 'deaf' && o.rune === rune), `${room.id} answers ${rune}`).toBe(true);
          expect(lines).toEqual(new Lectern(def, def.text, () => true).lines);
        }
      });

      it('u takes the solution back and Ctrl-r does it again; :e! puts every stone back', () => {
        const { lectern, outs } = play(def, def.solution, () => true);
        const found = new Lectern(def, def.text, () => true).lines;
        const changes = outs.filter((o) => o.kind === 'ok' && o.changed).length;
        if (def.disk) {
          // found deleted: the solution is the undo, and redo deletes it again
          lectern.key('<C-r>');
          expect(lectern.lines).toEqual(found);
          lectern.key('u');
          expect(lectern.lines).toEqual(def.solved);
        } else {
          for (let i = 0; i < changes; i++) lectern.key('u');
          expect(lectern.lines).toEqual(found);
          for (let i = 0; i < changes; i++) lectern.key('<C-r>');
          expect(lectern.lines).toEqual(def.solved);
        }
        const restore = [...':e!', '<CR>'].map((k) => lectern.key(k));
        expect(restore[restore.length - 1]).toEqual({ kind: 'restored' });
        expect(lectern.lines).toEqual(def.disk ?? def.text);
      });

      it('solved, it opens ground that was closed', () => {
        const lectern = parseMap(MAPS[map]).ents.find((e) => e.def.t === 'lectern' && e.def.room === room.id)!;
        const shut = land(map, { inert: [lectern.id], progress: { ...talks(), scripts: solvedAll(room.id) } });
        const open = land(map, { inert: [lectern.id], progress: { ...talks(), scripts: solvedAll() } });
        const gained = [...open.cells].filter((c) => !shut.cells.has(c));
        expect(gained.length, `${room.id} opens nothing`).toBeGreaterThan(0);
      });
    });
  }
});

describe('a room lies open only when the way through it is', () => {
  /** The ground beside a room's lectern the hero can stand on, reached from the land's entry with the room as found. */
  function beside(map: string, room: Room): { x: number; y: number } {
    const lectern = parseMap(MAPS[map]).ents.find((e) => e.def.t === 'lectern' && e.def.room === room.id)!;
    const run = land(map, { inert: [lectern.id], progress: { ...talks(), scripts: solvedAll(room.id) } });
    const around = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([dx, dy]) => ({ x: lectern.x + dx, y: lectern.y + dy }));
    const spot = around.find(({ x, y }) => stood(run, map, x, y));
    if (!spot) throw new Error(`${room.id}: nowhere to stand at its lectern`);
    return spot;
  }
  /** Every other room solved, the hardest case: an open door elsewhere must not count as this room's way through. */
  const reckon = (map: string, room: Room): Reckoning => ({ map, room: room.id, ...beside(map, room), runes: ALL, progress: { ...talks(), scripts: solvedAll(room.id) } });
  const roomOf = (id: string) => ROOMS.find((r) => r.room.id === id)!;

  for (const { map, room } of ROOMS) {
    it(`${room.id}: from its lectern, its solved text opens ground past its stones, and the text as found does not`, () => {
      const r = reckon(map, room);
      const beyond = groundBeyond(r);
      expect(beyond.size, `${room.id} leads nowhere past its stones`).toBeGreaterThan(0);
      expect(roomOpen(r, beyond, room.def.solved)).toBe(true);
      expect(roomOpen(r, beyond, room.def.text)).toBe(false);
    });
  }

  it('new stones that lead nowhere open nothing: one rung of four, the nuts and bolts turned with the cogs', () => {
    const shaft = roomOf('burrows.S');
    const r = reckon(shaft.map, shaft.room);
    const beyond = groundBeyond(r);
    const rung = play(shaft.room.def, ':1t1<CR>', () => true).lines;
    expect(rung).toEqual(['rung', 'rung', '', '', '']);
    expect(roomOpen(r, beyond, rung)).toBe(false);
    expect(roomOpen(r, beyond, play(shaft.room.def, ':1t1<CR>:1t1<CR>:1t1<CR>', () => true).lines)).toBe(true);
    const cogs = roomOf('foundry.C');
    const c = reckon(cogs.map, cogs.room);
    const wrong = play(cogs.room.def, ':%norm ~<CR>', () => true).lines;
    expect(wrong).toEqual(['cOGS', 'NUTS', 'cOGS', 'BOLT', 'cOGS']);
    expect(roomOpen(c, groundBeyond(c), wrong)).toBe(false);
  });

  it('the Woven Wall wants a doorway, not a ruin: a row with no raised stone left tears away into the chasm', () => {
    const { map, room } = roomOf('lattice.w');
    const r = reckon(map, room);
    const beyond = groundBeyond(r);
    const ruin = play(room.def, 'VGu', () => true).lines;
    expect(ruin).toEqual(['warpwarpwar', 'weftweftwef']);
    // the weave falls: nothing of either row is left to stand on, and the Weaver's hall stays shut
    const cells = roomCells(room.def, ruin);
    expect(cells.flat().every((c) => c.glyph === null && !standable(c))).toBe(true);
    expect(roomOpen(r, beyond, ruin)).toBe(false);
    // a doorway cut with a block anywhere along it holds, and opens the way
    expect(roomOpen(r, beyond, play(room.def, '<C-v>jlu', () => true).lines)).toBe(true);
    expect(roomOpen(r, beyond, play(room.def, '5l<C-v>jlu', () => true).lines)).toBe(true);
  });

  it('the Mirror wants its words caught and written back, not spelled out', () => {
    const { room } = roomOf('masks.M');
    for (const spelled of [':s/OPEN MASK/MASK OPEN/<CR>', ':s/.*/MASK OPEN/<CR>']) {
      const { outs, lines } = play(room.def, spelled, () => true);
      expect(outs.at(-1), spelled).toMatchObject({ kind: 'refused', why: expect.stringContaining('\\2 \\1') });
      expect(lines).toEqual(room.def.text);
    }
    // any substitution that writes back what it caught will do
    expect(play(room.def, ':s/\\v(\\w+) (\\w+)/\\2 \\1/<CR>', () => true).lines).toEqual(room.def.solved);
  });

  it('the Last Stair needs all five stairs: with the wall taken out and none copied back, no leap crosses the gap', () => {
    const { map, room } = roomOf('core.G');
    const r = reckon(map, room);
    const short = play(room.def, ':3d<CR>', () => true).lines;
    expect(short).toEqual(['stair', 'stair', 'stair', 'stair']);
    expect(roomOpen(r, groundBeyond(r), short)).toBe(false);
    // from the Blank Hall below it, the Stanza Stride does not carry the hero over the missing stair
    const m = parseMap(MAPS.core);
    paintRoom(m, m.rooms.find((x) => x.id === 'core.G')!, short);
    for (let x = room.x; x < room.x + room.def.w; x++) expect(resolveMotion(m, x, room.y + room.def.h, '{').ok, `{ from ${x}`).toBe(false);
    expect(land('core', { progress: { ...talks(), scripts: { ...solvedAll(), 'core.G': short } }, inert: ['core.j'] }).met.has('core.Z')).toBe(false);
  });
});

describe("a lectern's rules", () => {
  it('motions, counts, marks, searches and undo are free; a direct edit never gets through', () => {
    for (const k of ['j', 'w', '$', 'G', '5', ':', '/', 'n', 'm', "'", 'u', '<C-r>', '.', 'f', 'g', 'z']) expect(judgeKey('normal', '', k).kind, k).toBe('pass');
    for (const k of ['x', 'd', 'c', 's', 'r', 'i', 'a', 'A', 'o', 'J', '~', '>', '<C-a>']) expect(judgeKey('normal', '', k).kind, k).toBe('refuse');
    expect(judgeKey('normal', '', 'v')).toEqual({ kind: 'rune', rune: 'v' });
    expect(judgeKey('normal', '', '<C-v>')).toEqual({ kind: 'rune', rune: 'v' });
    expect(judgeKey('normal', 'g', 'v')).toEqual({ kind: 'rune', rune: 'v' });
    expect(judgeKey('normal', 'g', 'u').kind).toBe('refuse');
    expect(judgeKey('normal', '', '&')).toEqual({ kind: 'rune', rune: ':s' });
    // a count and a register in front change nothing; a register's name is no command
    expect(judgeKey('normal', '3', 'x').kind).toBe('refuse');
    expect(judgeKey('normal', '"', 'a').kind).toBe('pass');
    expect(judgeKey('normal', '"a', 'p').kind).toBe('refuse');
    expect(judgeKey('normal', ']', 'p').kind).toBe('refuse');
    // the argument of a seek or a mark is no command either
    expect(judgeKey('normal', 'f', 'x').kind).toBe('pass');
    expect(judgeKey('normal', 'm', 'a').kind).toBe('pass');
    expect(judgeKey('normal', '', '<Esc>').kind).toBe('leave');
    expect(judgeKey('normal', 'd', '<Esc>').kind).toBe('pass');
  });

  it('in a selection anything goes but carrying stones; Insert mode only types letters in a row', () => {
    for (const k of ['j', 'o', 'u', 'U', '~', 'd', 'r', 'I', 'A', '$', 'c', '>', ':']) expect(judgeKey('vblock', '', k).kind, k).toBe('pass');
    expect(judgeKey('visual', '', 'p').kind).toBe('refuse');
    expect(judgeKey('vline', '', '@').kind).toBe('refuse');
    for (const k of ['a', 'Z', '-', ' ', '<BS>', '<Esc>']) expect(judgeKey('insert', '', k).kind, k).toBe('pass');
    for (const k of ['<CR>', '<C-o>', '<C-r>', '<Tab>', '<C-v>']) expect(judgeKey('insert', '', k).kind, k).toBe('refuse');
    expect(judgeKey('cmdline', '', '<C-v>').kind).toBe('refuse');
    expect(judgeKey('cmdline', '', 'a').kind).toBe('pass');
  });

  it("command lines are judged when they run: the command's rune, and the runes of what a sweep runs", () => {
    expect(readEx('3,6d')).toEqual({ kind: 'edit', outer: ':m', nested: [] });
    expect(readEx("'<,'>m0")).toEqual({ kind: 'edit', outer: ':m', nested: [] });
    expect(readEx('1t$')).toEqual({ kind: 'edit', outer: ':m', nested: [] });
    expect(readEx('%s/SHUT/OPEN/g')).toEqual({ kind: 'edit', outer: ':s', nested: [] });
    expect(readEx('s/a|b/c/')).toEqual({ kind: 'edit', outer: ':s', nested: [] });
    expect(readEx('&&')).toEqual({ kind: 'edit', outer: ':s', nested: [] });
    expect(readEx('g/ember/d')).toEqual({ kind: 'edit', outer: ':g', nested: [':m'] });
    expect(readEx('v/safe/d')).toEqual({ kind: 'edit', outer: ':g', nested: [':m'] });
    expect(readEx('g/SHUT/s//OPEN/')).toEqual({ kind: 'edit', outer: ':g', nested: [':s'] });
    expect(readEx('g/x/normal A;')).toEqual({ kind: 'edit', outer: ':g', nested: [':norm'] });
    expect(readEx('g/x/d|s/a/b/')).toEqual({ kind: 'edit', outer: ':g', nested: [':m', ':s'] });
    // inside a sweep, too, a `|` in a substitution's pattern is the pattern's, and `:normal` keeps its keys
    expect(readEx('g/x/s/a|b/c/')).toEqual({ kind: 'edit', outer: ':g', nested: [':s'] });
    expect(readEx('g/x/normal A|B')).toEqual({ kind: 'edit', outer: ':g', nested: [':norm'] });
    expect(readEx('%norm A;|x')).toEqual({ kind: 'edit', outer: ':norm', nested: [] });
    expect(readEx('5')).toEqual({ kind: 'edit', outer: null, nested: [] });
    expect(readEx('undo')).toEqual({ kind: 'edit', outer: null, nested: [] });
    expect(readEx('g/a/g/b/d')).toEqual({ kind: 'refuse', why: 'A sweep cannot ring inside another sweep.' });
    for (const w of ['e!', 'e', 'q', 'q!', 'wq', 'x', 'w', 'help', 'map', 'ls', 'messages', 'frobnicate']) expect(readEx(w).kind, w).toBe('world');
  });

  it('commands chained with `|` are judged one by one, as battle and golf par lines chain them', () => {
    expect(readEx('1m4|1d')).toEqual({
      kind: 'edit',
      outer: ':m',
      nested: [],
      parts: [
        { text: '1m4', outer: ':m' },
        { text: '1d', outer: ':m' },
      ],
    });
    // `:s` keeps a `|` in its pattern and its new text; one after its flags chains
    expect(readEx('s/a|b/c|d/g')).toEqual({ kind: 'edit', outer: ':s', nested: [] });
    expect(readEx('8s/;/,/g|10&&')).toMatchObject({
      parts: [
        { text: '8s/;/,/g', outer: ':s' },
        { text: '10&&', outer: ':s' },
      ],
    });
    // `\|` is no chain, and a `:g` or `:normal` takes every `|` as its own
    expect(readEx('1d\\|x')).toEqual({ kind: 'edit', outer: ':m', nested: [] });
    expect(readEx('2d|g/x/d|s/a/b/')).toMatchObject({ kind: 'edit', outer: ':m', nested: [':m', ':s'] });
    expect(readEx('2d|g/x/d|s/a/b/')).toMatchObject({ parts: [{ text: '2d' }, { text: 'g/x/d|s/a/b/' }] });
    expect(readEx('3d|undo')).toMatchObject({
      parts: [
        { text: '3d', outer: ':m' },
        { text: 'undo', outer: null },
      ],
    });
    // every part must be an edit
    expect(readEx('1d|w').kind).toBe('refuse');
    expect(readEx('1d|frobnicate').kind).toBe('refuse');
    expect(readEx('1d|g/a/g/b/d')).toEqual({ kind: 'refuse', why: 'A sweep cannot ring inside another sweep.' });
  });

  it('a chain runs at a lectern when it answers to every command in it, and is refused by name when it does not', () => {
    const shaft = roomDef('burrows', 'The Shaft');
    const run = play(shaft, ':1t1|1,2t2<CR>', () => true);
    expect(run.outs.at(-1)).toMatchObject({ kind: 'ok' });
    expect(run.lines).toEqual(shaft.solved);
    // the Furnace Seam answers only to the Wide Bell: a Range Chain command in the chain is not heard
    const seam = roomDef('burrows', 'The Furnace Seam');
    // (a `|` after a sweep is the sweep's own: `:g/ember/d|1d` would be heard, as Vim reads it)
    const deaf = play(seam, ':1d|g/ember/d<CR>', () => true);
    expect(deaf.outs.at(-1)).toEqual({ kind: 'deaf', rune: ':m' });
    expect(deaf.lines).toEqual(seam.text);
    expect(play(seam, ':1d|$d<CR>', () => true).outs.at(-1)).toEqual({ kind: 'deaf', rune: ':m' });
    // a rune not found yet is named, wherever it stands in the chain
    expect(play(shaft, ':1t1|g/rung/d<CR>', (r) => r === ':m').outs.at(-1)).toEqual({ kind: 'locked', rune: ':g' });
  });

  it('a lectern that insists on a technique insists on it in every command of a chain', () => {
    const mirror = ROOMS.find((r) => r.room.def.insist)!.room.def;
    const out = play(mirror, ':s/x/y/|s/\\(a\\) \\(b\\)/\\2 \\1/<CR>', () => true).outs.at(-1);
    expect(out).toEqual({ kind: 'refused', why: mirror.insist!.why });
  });

  it('Esc, :q, :wq and ZZ step back; :w and :help are the world\'s', () => {
    const def = ROOMS.find((r) => r.room.id === 'undertext.B')!.room.def;
    expect(play(def, '<Esc>', () => true).outs).toEqual([{ kind: 'leave' }]);
    for (const k of [':q<CR>', ':wq<CR>', ':x<CR>', ':q!<CR>', 'ZZ', 'ZQ']) expect(play(def, k, () => true).outs.at(-1), k).toEqual({ kind: 'leave' });
    expect(play(def, ':w<CR>', () => true).outs.at(-1)).toEqual({ kind: 'world', cmd: 'w' });
    expect(play(def, ':help<CR>', () => true).outs.at(-1)).toEqual({ kind: 'world', cmd: 'help' });
    // `:e` without `!` will not throw changes away, as in Vim
    const changed = play(def, 'Vu:e<CR>', () => true);
    expect(changed.outs.at(-1)).toMatchObject({ kind: 'ok', bell: true, message: expect.stringContaining('E37') });
    expect(changed.lines[0]).toBe('silken');
  });

  it('nothing typed at a lectern opens a new line or carries a stone', () => {
    const def = ROOMS.find((r) => r.room.id === 'undertext.B')!.room.def;
    const typed = play(def, 'vcab<CR>cd<Esc>', () => true);
    expect(typed.lines).toEqual(['abcdILKEN', 'SILKEN', 'SILKEN']);
    const carried = play(def, 'Vdjp', () => true);
    expect(carried.lines).toEqual(['SILKEN', 'SILKEN']);
    expect(carried.outs.some((o) => o.kind === 'refused')).toBe(true);
  });
});

describe('Act III: the stairs down, and the doors in order', () => {
  it('the stairs under the Scriptorium open only once the Archivist has fallen', () => {
    const down = (bugs: string[]) => {
      const maps = freshMaps();
      const sp = maps.scriptorium.spawns.a;
      return explore(['scriptorium', sp.x, sp.y], { runes: EVERY, fight: false, progress: { ...talks(), bugs } }, maps);
    };
    expect([...down([]).cells].some((c) => c.startsWith('undertext:'))).toBe(false);
    expect([...down(['archive.Z']).cells].some((c) => c.startsWith('undertext:'))).toBe(true);
  });

  it("the plaza's doors open in order: each answers to what the hall before it teaches", () => {
    const hub = parseMap(MAPS.undertext);
    const exitTo = (to: string) => hub.ents.find((e) => e.def.t === 'exit' && e.def.to === to)!;
    const order: [string, string | null][] = [['lattice', null], ['burrows', 'v'], ['masks', ':m'], ['marsh', ':s'], ['foundry', ':g']];
    for (const [hall, rune] of order) {
      const door = exitTo(hall);
      expect(stood(land('undertext', { runes: ALL }), 'undertext', door.x, door.y), `${hall} with every rune`).toBe(true);
      if (rune) expect(stood(land('undertext', { runes: ALL, ban: family(rune) }), 'undertext', door.x, door.y), `${hall} without ${rune}`).toBe(false);
    }
    // the very first lectern needs no rune at all: the erased bridge comes back with `u`
    expect(stood(land('undertext', { runes: EVERY }), 'undertext', exitTo('lattice').x, exitTo('lattice').y)).toBe(true);
  });

  it('the Core needs all five wardens beaten', () => {
    const wardens = ['lattice.Z', 'burrows.Z', 'masks.Z', 'marsh.Z', 'foundry.Z'];
    const hub = parseMap(MAPS.undertext);
    const door = hub.ents.find((e) => e.def.t === 'exit' && e.def.to === 'core')!;
    for (const spared of wardens) {
      const run = land('undertext', { progress: { ...talks(), bugs: wardens.filter((w) => w !== spared) } });
      expect(stood(run, 'undertext', door.x, door.y), `Core open while ${spared} stands`).toBe(false);
    }
    expect(stood(land('undertext', { progress: { ...talks(), bugs: wardens } }), 'undertext', door.x, door.y)).toBe(true);
  });

  const gates: [string, string, string, string][] = [
    ['lattice', 'lattice.Z', 'v', 'the Weaver sleeps behind a woven wall'],
    ['lattice', 'lattice.1', 'v', 'the shrine is across a chasm only a column of stones crosses'],
    ['burrows', 'burrows.Z', ':m', 'Old Burrow is down a shaft of copied rungs, past a river bridged by a moved line'],
    ['masks', 'masks.Z', ':s', 'the Changeling is behind three doors'],
    ['masks', 'masks.1', ':s', 'the shrine is behind a mirror of swapped words'],
    ['marsh', 'marsh.Z', ':g', 'Great Glob is past burning reeds and rows that keep only what is safe'],
    ['marsh', 'marsh.1', ':g', 'the shrine pool is past planks stacked by a sweep'],
    ['foundry', 'foundry.Z', ':norm', 'the Foreman is past a gear wall and the cog rows'],
    ['foundry', 'foundry.1', ':norm', 'the shrine is across rails too short to span the melt'],
    ['core', 'core.Z', ':g', 'the Overwriter waits past the door rows'],
    ['core', 'core.Z', ':m', '...and up the last stair'],
  ];
  for (const [mid, target, rune, what] of gates) {
    it(`${mid}: ${what} (${rune})`, () => {
      expect(land(mid, { ban: family(rune) }).met.has(target), `${target} without ${rune}`).toBe(false);
      expect(land(mid).met.has(target), `${target} with every rune`).toBe(true);
    });
  }

  it("every hall's rune waits before any room that needs it", () => {
    const halls: [string, string][] = [['lattice', 'v'], ['burrows', ':m'], ['masks', ':s'], ['marsh', ':g'], ['foundry', ':norm']];
    for (const [mid, rune] of halls) {
      const chest = parseMap(MAPS[mid]).ents.find((e) => e.def.t === 'chest' && e.def.runes?.includes(rune))!;
      const earlier = EDIT.slice(0, EDIT.indexOf(rune));
      expect(land(mid, { runes: [...EVERY, ...earlier] }).met.has(chest.id), `${chest.id} with only the halls before`).toBe(true);
    }
  });
});

describe('shrines', () => {
  it("Act III's shrines play the holes written for the Undertext, one each", () => {
    const holes = Object.values(ACT3_MAPS).flatMap((def) => Object.values(def.marks).flatMap((m) => (m.t === 'shrine' ? [m.hole] : [])));
    expect([...holes].sort()).toEqual([...UNDERTEXT_SHRINE_HOLES].sort());
    // and each of them is a real hole, in one of the Undertext's courses
    const ut = new Set(COURSES.slice(-5).flatMap((c) => c.holes.map((h) => h.id)));
    for (const id of holes) expect(ut.has(id), id).toBe(true);
  });
});

describe('Act III secrets', () => {
  const secretsOf = (m: GameMap) => m.ents.filter((e) => (e.def.t === 'chest' || e.def.t === 'sign') && e.def.secret);
  const runeHome = (rune: string) => ACT3.find((id) => Object.values(MAPS[id].marks).some((m) => m.t === 'chest' && m.runes?.includes(rune)));

  it("every land hides at least two, each behind a rune it does not hand out itself: an earlier act's, or another hall's", () => {
    for (const id of ACT3) {
      const secrets = secretsOf(parseMap(MAPS[id]));
      expect(secrets.length, id).toBeGreaterThanOrEqual(2);
      for (const e of secrets) {
        const rune = (e.def as { secret: string }).secret;
        expect(EVERY.includes(rune) || EDIT.includes(rune), `${e.id}: ${rune}`).toBe(true);
        expect(runeHome(rune), `${e.id} needs a rune found elsewhere`).not.toBe(id);
      }
    }
  });

  it('each is out of reach without its rune, even with every other rune in hand', () => {
    for (const id of ACT3) {
      for (const e of secretsOf(parseMap(MAPS[id]))) {
        const rune = (e.def as { secret: string }).secret;
        expect(land(id, { ban: family(rune) }).met.has(e.id), `${e.id} reached without ${rune}`).toBe(false);
        expect(land(id).met.has(e.id), `${e.id} with every rune`).toBe(true);
      }
    }
  });

  it('the bonus pages hidden down here are bonus pages, and every Act III page can be found', () => {
    for (const id of ACT3) {
      for (const e of secretsOf(parseMap(MAPS[id]))) {
        if (e.def.t === 'chest' && !e.def.heart) expect(scrollById(e.def.lesson).bonus, e.def.lesson).toBe(true);
      }
    }
  });
});

describe('the Undertext keeps its own rules', () => {
  it('a room named in the plural is marked so (its toast says "lie open"), and only those', () => {
    for (const { room } of ROOMS) expect(!!room.def.plural, room.def.name).toBe(/(s|Doors|Reeds)$/.test(room.def.name));
  });

  it('every lectern names a room on its own map and stands two steps or more from its stones; every room has one', () => {
    for (const id of ACT3) {
      const m = parseMap(MAPS[id]);
      for (const room of m.rooms) {
        const lecterns = m.ents.filter((e) => e.def.t === 'lectern' && e.def.room === room.id);
        expect(lecterns.length, room.id).toBe(1);
        const l = lecterns[0];
        const dx = Math.max(room.x - l.x, 0, l.x - (room.x + room.def.w - 1));
        const dy = Math.max(room.y - l.y, 0, l.y - (room.y + room.def.h - 1));
        expect(Math.max(dx, dy), `${l.id} from ${room.id}`).toBeGreaterThanOrEqual(2);
      }
      for (const e of m.ents) {
        if (e.def.t === 'lectern') expect(m.rooms.some((r) => r.id === (e.def as { room: string }).room), e.id).toBe(true);
        expect(roomAt(m, e.x, e.y), `${e.id} stands in a room`).toBe(null);
      }
      for (const room of m.rooms) expect(room.def.solved.length, room.id).toBeGreaterThan(0);
    }
  });

  it('every hall teacher guards the road and gives the page of the hall', () => {
    const teach: [string, string, string][] = [
      ['lattice', 'vee', 'lacework'],
      ['burrows', 'comma', 'surveying'],
      ['masks', 'esse', 'engraving'],
      ['marsh', 'gee', 'sweeping'],
      ['foundry', 'norma', 'automata'],
    ];
    for (const [mid, dialog, page] of teach) {
      const npc = parseMap(MAPS[mid]).ents.find((e) => e.def.t === 'npc' && e.def.dialog === dialog);
      expect(npc, dialog).toBeTruthy();
      expect(DIALOGS[dialog].gives).toBe(page);
      expect(scrollById(page).kind).toBe('scroll');
    }
    // Tilde says what the Undertext is, what the Overwriter wants, and how to bring the bridge back
    const said = DIALOGS.tilde.lines.join(' ');
    for (const w of ['Undertext', 'Overwriter', '`:%d`', '`u`']) expect(said).toContain(w);
  });

  it('every land of Act III has a word on dry ground, so a knight who named his way out can name his way back', () => {
    for (const id of ACT3) {
      const run = land(id, { ban: family('/'), progress: { ...talks(), scripts: solvedAll() } });
      const m = parseMap(MAPS[id]);
      const home = m.cells.some((row, y) => row.some((c, x) => !!c.glyph && !c.hot && !roomAt(m, x, y) && stood(run, id, x, y)));
      expect(home, id).toBe(true);
    }
  });

  it('no softlocks: with every room solved, every cell the hero can reach can get back to an exit', () => {
    for (const id of ACT3) {
      const m = parseMap(MAPS[id]);
      const ids = Object.values(freshMaps()).flatMap((x) => x.ents.map((e) => e.id));
      applyProgress(m, { bugs: ids, chests: ids, flags: Object.keys(DIALOGS).map((d) => `talk:${d}`), scripts: solvedAll() });
      const key = (x: number, y: number) => `${x},${y}`;
      const usable = (k: string) => hasRune(ALL, k);
      const found = searchTargets(m).map(([x, y]) => key(x, y));
      const succ = (x: number, y: number) => (entAt(m, x, y)?.def.t === 'exit' ? [] : [...successors(m, x, y, usable).map(([a, b]) => key(a, b)), ...found]);
      const targets = new Set([...Object.values(m.spawns).map((s) => key(s.x, s.y)), ...m.ents.filter((e) => e.def.t === 'exit').map((e) => key(e.x, e.y))]);
      const reach = new Set<string>();
      const q = Object.values(m.spawns).map((s) => key(s.x, s.y));
      while (q.length) {
        const k = q.pop()!;
        if (reach.has(k)) continue;
        reach.add(k);
        const [x, y] = k.split(',').map(Number);
        q.push(...succ(x, y));
      }
      const safe = new Set([...targets].filter((t) => reach.has(t)));
      for (let changed = true; changed; ) {
        changed = false;
        for (const k of reach) {
          if (safe.has(k)) continue;
          const [x, y] = k.split(',').map(Number);
          if (succ(x, y).some((n) => safe.has(n))) {
            safe.add(k);
            changed = true;
          }
        }
      }
      expect([...reach].filter((k) => !safe.has(k)), id).toEqual([]);
    }
  });

  it('the seals of the Core glow for their wardens, and every warden of Act III has a seal', () => {
    const hub = parseMap(MAPS.undertext);
    const seals = hub.ents.flatMap((e) => (e.def.t === 'seal' ? [e.def.bug] : []));
    expect(seals.sort()).toEqual(['burrows.Z', 'foundry.Z', 'lattice.Z', 'marsh.Z', 'masks.Z']);
    for (const s of seals) expect(entOf(s).def).toMatchObject({ t: 'bug', warden: true });
    expect(entOf('core.Z').def).toMatchObject({ t: 'bug', kind: 'overwriter', warden: true });
  });
});
