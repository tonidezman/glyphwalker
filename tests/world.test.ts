import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/world/maps';
import { applyProgress, cellAt, entAt, meltFlag, parseMap, resolveMotion, standable, stepsClear, wordBack, wordEnd, wordFwd, type Ent, type GameMap } from '../src/world/logic';
import { hasRune, RUNE_FAMILY, SCROLLS, scrollById } from '../src/world/content';
import { DIALOGS, TEACHERS, tipFrom } from '../src/world/dialogs';
import { cellKey, explore, freshMaps, searchTargets, successors, type Progress } from '../src/world/explore';
import { whereFound } from '../src/world/atlas';
import { SPRITES, SPRITE_COLORS } from '../src/gfx/spriteData';
import { HOLES } from '../src/golf/holes';
import { Vim } from '../src/vim';

/** The road through the land, in the order a new player meets it: Act I, then the Scriptorium and its wings. */
const ACT1 = ['hamlet', 'wordwood', 'mire', 'peaks'];
const ACT2 = ['scriptorium', 'tally', 'echo', 'grep', 'hive', 'archive'];
/** Act III, the Undertext: the hub, its five halls in the order their doors open, and the Core. */
const ACT3 = ['undertext', 'lattice', 'burrows', 'masks', 'marsh', 'foundry', 'core'];
const ORDER = [...ACT1, ...ACT2, ...ACT3];
const ENTRY: Record<string, string> = {
  hamlet: 's', wordwood: 'a', mire: 'a', peaks: 'b', scriptorium: 'a', tally: 'a', echo: 'a', grep: 'a', hive: 'a', archive: 'a',
  undertext: 'a', lattice: 'a', burrows: 'a', masks: 'a', marsh: 'a', foundry: 'a', core: 'a',
};
const KEYS = ['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E', 'x', '0', '$', 'gg', 'G', 'f', 'F', 't', 'T', ';', ',', '%', '{', '}', 'm', "'", '`', '/', '?', 'n', 'N', '*', '#', 'q', '@'];
/** Every rune a chest gives, in the order the road hands them out. */
const EVERY = ['w', 'b', 'e', 'x', '0', '$', 'gg', 'G', 'f', 't', '%', '}', 'm', '/', 'q'];
const SEARCH = ['/', '?', 'n', 'N', '*', '#'];
const allTalks = () => Object.keys(DIALOGS).map((d) => `talk:${d}`);

const start = (mid: string, maps: Record<string, GameMap> = freshMaps()): [string, number, number] => {
  const sp = maps[mid].spawns[ENTRY[mid]];
  return [mid, sp.x, sp.y];
};

/** Every key a rune chest unlocks, for ablation: banning the chest that holds `rune` bans its whole family. */
function chestGroup(rune: string): string[] {
  for (const def of Object.values(MAPS)) {
    for (const m of Object.values(def.marks)) if (m.t === 'chest' && m.runes?.includes(rune)) return KEYS.filter((k) => m.runes!.some((r) => hasRune([r], k)));
  }
  throw new Error(`no chest holds ${rune}`);
}

/** Runes found in non-secret chests of the maps before this one: what a player arrives with. */
function arrivalKit(mid: string): string[] {
  const out: string[] = [];
  for (const id of ORDER.slice(0, ORDER.indexOf(mid))) {
    for (const m of Object.values(MAPS[id].marks)) if (m.t === 'chest' && !m.secret) out.push(...(m.runes ?? []));
  }
  return out;
}

const runeMap = (rune: string) =>
  ORDER.find((id) => Object.values(MAPS[id].marks).some((m) => m.t === 'chest' && m.runes?.includes(rune)))!;

const secretsOf = (m: GameMap) => m.ents.filter((e) => (e.def.t === 'chest' || e.def.t === 'sign') && e.def.secret);

describe('sprites', () => {
  it('are rectangular and use known colours', () => {
    for (const [name, rows] of Object.entries(SPRITES)) {
      for (const r of rows) {
        expect(r.length, `${name} row "${r}"`).toBe(rows[0].length);
        for (const ch of r) expect(ch === '.' || ch in SPRITE_COLORS, `${name}: '${ch}'`).toBe(true);
      }
    }
  });
});

describe('word motions on a glyph row', () => {
  const line = ' go  far (x)';
  it('w', () => {
    expect(wordFwd(line, 0, false)).toBe(1);
    expect(wordFwd(line, 1, false)).toBe(5);
    expect(wordFwd(line, 5, false)).toBe(9);
    expect(wordFwd(line, 9, false)).toBe(10);
    expect(wordFwd(line, 11, false)).toBe(null);
    expect(wordFwd(line, 5, true)).toBe(9);
    expect(wordFwd(line, 9, true)).toBe(null);
  });
  it('e and b', () => {
    expect(wordEnd(line, 0, false)).toBe(2);
    expect(wordEnd(line, 2, false)).toBe(7);
    expect(wordBack(line, 7, false)).toBe(5);
    expect(wordBack(line, 5, false)).toBe(1);
    expect(wordBack(line, 1, false)).toBe(null);
  });
});

describe('maps', () => {
  const maps = freshMaps();

  it('link up, and reference real content', () => {
    const ids = new Set(Object.values(maps).flatMap((m) => m.ents.map((e) => e.id)));
    for (const m of Object.values(maps)) {
      for (const e of m.ents) {
        const d = e.def;
        if (d.t === 'exit') expect(maps[d.to]?.spawns[d.at], `${m.id} exit to ${d.to}.${d.at}`).toBeTruthy();
        if (d.t === 'npc') expect(DIALOGS[d.dialog], d.dialog).toBeTruthy();
        if (d.t === 'chest') expect(scrollById(d.lesson), d.lesson).toBeTruthy();
        if (d.t === 'shrine') expect(HOLES.some((h) => h.id === d.hole), `${e.id} plays golf hole ${d.hole}`).toBe(true);
        if (d.t === 'gate') expect(ids.has(d.chest), `${e.id} opens with ${d.chest}`).toBe(true);
        if (d.t === 'lever') expect(m.ents.some((p) => p.id === d.opens && p.def.t === 'portcullis'), `${e.id} lifts ${d.opens}`).toBe(true);
        if (d.t === 'seal') {
          const warden = Object.values(maps).flatMap((x) => x.ents).find((b) => b.id === d.bug);
          expect(warden?.def.t === 'bug' && warden.def.warden, `${e.id} breaks when ${d.bug} falls`).toBe(true);
        }
        if (d.t === 'portcullis') expect(m.ents.some((l) => l.def.t === 'lever' && l.def.opens === e.id), `${e.id} has a lever`).toBe(true);
        if (d.t === 'npc' && d.aside) {
          const c = cellAt(m, e.x + d.aside[0], e.y + d.aside[1]);
          expect(standable(c) && !entAt(m, e.x + d.aside[0], e.y + d.aside[1]), `${e.id} steps aside onto open ground`).toBe(true);
        }
      }
      expect(m.spawns[ENTRY[m.id]], `${m.id} entry`).toBeTruthy();
    }
  });

  /** Plays the whole adventure from a fresh start: only hjkl, then whatever the chests give. */
  it('the adventure can be completed from a fresh start, reaching every shrine, teacher and secret', () => {
    const run = explore(start('hamlet'));
    const all = Object.values(freshMaps()).flatMap((m) => m.ents);
    const ofKind = (t: string) => all.filter((e) => e.def.t === t).map((e) => e.id).sort();
    expect([...run.opened].sort()).toEqual(ofKind('chest'));
    expect(ofKind('shrine').filter((id) => !run.met.has(id))).toEqual([]);
    expect(ofKind('npc').filter((id) => !run.met.has(id))).toEqual([]);
    expect(ofKind('sign').filter((id) => !run.met.has(id))).toEqual([]);
    expect(run.met.has('peaks.K')).toBe(true);
    const holes = all.filter((e) => e.def.t === 'shrine').map((e) => (e.def as { hole: string }).hole);
    expect(holes.filter((h) => /^h\d$/.test(h)).sort()).toEqual(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8']);
    // Act II goes on past the king, through every wing, to the Archivist
    expect(run.met.has('archive.Z')).toBe(true);
    for (const id of ACT2) expect([...run.cells].some((c) => c.startsWith(`${id}:`)), id).toBe(true);
    expect(run.runes).toEqual(expect.arrayContaining(['}', 'm', '/']));
    // ...and Act III down the stairs, through every hall, to the Overwriter
    expect(run.met.has('core.Z')).toBe(true);
    for (const id of ACT3) expect([...run.cells].some((c) => c.startsWith(`${id}:`)), id).toBe(true);
    expect(run.runes).toEqual(expect.arrayContaining(['v', ':m', ':s', ':g', ':norm']));
  });

  it('every shrine plays its own hole', () => {
    const holes = Object.values(maps).flatMap((m) => m.ents).flatMap((e) => (e.def.t === 'shrine' ? [e.def.hole] : []));
    expect(new Set(holes).size).toBe(holes.length);
  });

  it('every motion rune is needed: banning any one family stops the adventure', () => {
    for (const rune of ['w', 'x', '0', 'gg', 'f', '%']) {
      const run = explore(start('hamlet'), { ban: chestGroup(rune) });
      expect(run.met.has('peaks.K'), `king reached without ${rune}`).toBe(false);
    }
    // and in Act II, each of the Scriptorium's runes
    for (const rune of ['}', 'm', '/', 'q']) {
      const run = explore(start('hamlet'), { ban: chestGroup(rune) });
      expect(run.met.has('archive.Z'), `Archivist reached without ${rune}`).toBe(false);
      expect(run.met.has('peaks.K')).toBe(true);
    }
  });
});

describe('gates', () => {
  const cells = (ban: string[], mid = 'hamlet') => [...explore(start(mid), { ban }).cells];
  const at = (s: string) => {
    const [mid, xy] = s.split(':');
    const [x, y] = xy.split(',').map(Number);
    return { mid, x, y };
  };

  it('nothing past the Glyph River without Word Boots', () => {
    const seen = cells(chestGroup('w')).map(at);
    expect(seen.some((c) => c.mid === 'hamlet' && c.x >= 31)).toBe(false);
    expect(seen.some((c) => c.mid !== 'hamlet')).toBe(false);
  });

  it('the maze gate opens only once its chest is taken', () => {
    const m = parseMap(MAPS.hamlet);
    const gate = m.ents.find((e) => e.def.t === 'gate')!;
    expect(resolveMotion(m, gate.x - 1, gate.y, 'l')).toMatchObject({ ok: false, why: 'entity' });
    applyProgress(m, { bugs: [], chests: ['hamlet.c'], flags: [] });
    expect(resolveMotion(m, gate.x - 1, gate.y, 'l')).toMatchObject({ ok: true });
  });

  it('the Wordwood: the dash hides behind thorns, and the mire takes three dashes including `0`', () => {
    const noBlade = explore(start('hamlet'), { ban: chestGroup('x') });
    expect(noBlade.opened).not.toContain('wordwood.d');
    for (const ban of [chestGroup('0'), ['0']]) {
      const seen = cells(ban).map(at);
      expect(seen.some((c) => c.mid === 'wordwood' && c.x >= 38), `east bank with ${ban}`).toBe(false);
      expect(seen.some((c) => c.mid === 'wordwood' && c.x >= 19)).toBe(true);
    }
  });

  it('the Mire: north only by dashing up, the queen only by seeking', () => {
    const noUp = cells(chestGroup('gg')).map(at);
    expect(noUp.some((c) => c.mid === 'mire' && c.y <= 7)).toBe(false);
    expect(noUp.some((c) => c.mid === 'mire' && c.x >= 16)).toBe(true);
    const noSeek = explore(start('hamlet'), { ban: chestGroup('f') });
    expect(noSeek.met.has('mire.Z')).toBe(false);
    expect([...noSeek.cells].some((c) => c.startsWith('peaks:'))).toBe(false);
  });

  it('the Peaks: the king only through the outer bracket, past the golem warden', () => {
    const m = parseMap(MAPS.peaks);
    const find = (ch: string, y: number) => m.cells[y].findIndex((c) => c.glyph === ch);
    // inner pair: the open `]` warps into the vault; outer pair: the guarded `]` climbs to the top hall
    expect(resolveMotion(m, find(']', 9), 9, '%')).toMatchObject({ ok: true, y: 8 });
    applyProgress(m, { bugs: ['peaks.O'], chests: [], flags: [] });
    expect(resolveMotion(m, find(']', 10), 10, '%')).toMatchObject({ ok: true, y: 3 });
    const noWarden = explore(start('peaks'), { runes: arrivalKit('peaks'), inert: ['peaks.O'] });
    expect(noWarden.met.has('peaks.K')).toBe(false);
  });
});

describe('river crossings have a clever route and a safe one', () => {
  it('Hamlet: `3w` sails over the embers; plain `w` and steps take the long way north', () => {
    const m = parseMap(MAPS.hamlet);
    expect(resolveMotion(m, 21, 12, 'w', '', 3)).toMatchObject({ ok: true, x: 29, y: 12 });
    expect(resolveMotion(m, 21, 12, 'w', '', 2)).toMatchObject({ ok: false, why: 'ember' });
    const wOnly = explore(start('hamlet'), { runes: ['w'], collect: false });
    expect(wOnly.cells.has(cellKey('hamlet', 31, 10))).toBe(true);
    // ...and that long way never touches an ember: every stone on it is cool
    for (const [x, y] of [[22, 8], [26, 8], [27, 8], [27, 9], [28, 9], [28, 10], [29, 10], [30, 10]]) {
      const c = m.cells[y][x];
      expect(!!c.glyph && !c.hot, `${x},${y}`).toBe(true);
    }
  });

  it('Wordwood: `e` rides the cool word ends across; the southern stones need only `w`', () => {
    const m = parseMap(MAPS.wordwood);
    expect(resolveMotion(m, 9, 10, 'e', '', 3)).toMatchObject({ ok: true, x: 18, y: 10 });
    expect(resolveMotion(m, 9, 10, 'w')).toMatchObject({ ok: false, why: 'ember' });
    const wOnly = explore(start('wordwood'), { runes: ['w'], collect: false, travel: false });
    expect(wOnly.cells.has(cellKey('wordwood', 19, 14))).toBe(true);
    const nothing = explore(start('wordwood'), { runes: [], collect: false, travel: false });
    expect([...nothing.cells].some((c) => Number(c.split(':')[1].split(',')[0]) >= 19)).toBe(false);
  });
});

describe('secrets', () => {
  const maps = freshMaps();

  /**
   * A secret is a reason to come back: it needs a rune found in a later region. Regions from the one that
   * hands out the last motion rune of an act onward may use any rune of that act or before. (The Waggle
   * Dance moves nobody by itself: it only replays motions, so the Hive's dance secrets count as the act's.)
   */
  it('every map hides at least two, each gated by a rune found there or later', () => {
    for (const act of [ACT1, ACT2]) {
      const motionRune = (r: string) => r !== 'q';
      const last = Math.max(...act.map((id) => (Object.values(MAPS[id].marks).some((m) => m.t === 'chest' && !m.secret && m.runes?.some(motionRune)) ? ORDER.indexOf(id) : -1)));
      for (const id of act) {
        const secrets = secretsOf(maps[id]);
        expect(secrets.length, id).toBeGreaterThanOrEqual(2);
        for (const e of secrets) {
          const rune = (e.def as { secret: string }).secret;
          const found = ORDER.indexOf(runeMap(rune));
          if (ORDER.indexOf(id) < last) expect(found, `${e.id} needs a later rune than ${id} offers`).toBeGreaterThan(ORDER.indexOf(id));
          else expect(found, `${e.id} needs a rune of its act`).toBeGreaterThanOrEqual(ORDER.indexOf(act[0]));
        }
      }
    }
  });

  // Act III's secrets are proved in world-act3.test.ts (their runes are lectern runes, not motions)
  it('each is out of reach without its rune, even with every other rune in hand', () => {
    for (const id of [...ACT1, ...ACT2]) {
      for (const e of secretsOf(maps[id])) {
        const rune = (e.def as { secret: string }).secret;
        const progress: Progress = { bugs: [], chests: [], flags: allTalks() };
        // Act I's secrets wait for Act I's runes (the Scriptorium's runes open some of them too, which is fine)
        const every = ACT1.includes(id) ? EVERY.slice(0, EVERY.indexOf('}')) : EVERY;
        const run = explore(start(id), { runes: every, ban: chestGroup(rune), collect: false, travel: false, progress });
        expect(run.met.has(e.id), `${e.id} reached without ${rune}`).toBe(false);
        const withIt = explore(start(id), { runes: every, collect: false, travel: false, progress });
        expect(withIt.met.has(e.id), `${e.id} with every rune`).toBe(true);
      }
    }
  });

  it('heart glyphs wait in ten regions, bonus pages in twelve', () => {
    const chests = Object.values(maps).flatMap((m) => m.ents).filter((e) => e.def.t === 'chest' && e.def.secret);
    expect(chests.filter((e) => (e.def as { heart?: boolean }).heart).length).toBeGreaterThanOrEqual(10);
    const pages = chests.map((e) => (e.def as { lesson: string }).lesson).filter((l) => l !== 'heart');
    expect(pages.sort()).toEqual(['addresses', 'ampersand', 'atoms', 'case', 'corners', 'macros', 'memory', 'ranges', 'recase', 'search', 'swaps', 'visual']);
    for (const p of pages) expect(scrollById(p).bonus, p).toBe(true);
  });
});

describe('teachers stand before the first bug of their kind', () => {
  /** Cells a roaming bug can wander: open, glyph-free ground within 4 of its post. */
  function roam(m: GameMap, bug: Ent): Set<string> {
    const out = new Set<string>();
    const q: [number, number][] = [[bug.x, bug.y]];
    while (q.length) {
      const [x, y] = q.pop()!;
      const k = `${x},${y}`;
      if (out.has(k) || Math.abs(x - bug.ox) > 4 || Math.abs(y - bug.oy) > 4) continue;
      const c = cellAt(m, x, y);
      const e = entAt(m, x, y);
      if (!(x === bug.x && y === bug.y) && (!standable(c) || c?.glyph || e)) continue;
      out.add(k);
      q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    return out;
  }

  for (const [kind, dialog] of Object.entries(TEACHERS)) {
    it(`${dialog} before every ${kind}`, () => {
      const maps = freshMaps();
      const home = ORDER.find((id) => maps[id].ents.some((e) => e.def.t === 'npc' && e.def.dialog === dialog))!;
      const teacher = maps[home].ents.find((e) => e.def.t === 'npc' && e.def.dialog === dialog)!;
      expect((teacher.def as { aside?: unknown }).aside, `${dialog} guards a road`).toBeTruthy();
      // the first bugs of this kind live in the teacher's region
      const first = ORDER.find((id) => maps[id].ents.some((e) => e.def.t === 'bug' && e.def.kind === kind));
      expect(first).toBe(home);
      // with the Searchlight a player may blink past a teacher on purpose; walking must never get past
      const before = explore(start(home, maps), { runes: arrivalKit(home), ban: SEARCH, inert: [teacher.id], fight: false, travel: false }, maps);
      const touch = (x: number, y: number) => [cellKey(home, x, y), cellKey(home, x + 1, y), cellKey(home, x - 1, y), cellKey(home, x, y + 1), cellKey(home, x, y - 1)];
      for (const bug of maps[home].ents.filter((e) => e.def.t === 'bug' && e.def.kind === kind)) {
        for (const k of roam(maps[home], bug)) {
          const [x, y] = k.split(',').map(Number);
          expect(touch(x, y).some((c) => before.cells.has(c)), `${bug.id} can meet Blink near ${k} before ${dialog} speaks`).toBe(false);
        }
      }
    });
  }
});

describe('shrines wait past the teacher whose keys their par needs', () => {
  // h3 (Typo Hunt) wants r, f and the dot; h5 (Clean Sweep) wants dd and the dot: Quill and Dee teach them
  for (const [land, hole, dialog] of [['wordwood', 'h3', 'quill'], ['mire', 'h5', 'dee']]) {
    it(`${hole} in ${land} lies beyond ${dialog}`, () => {
      const maps = freshMaps();
      const teacher = maps[land].ents.find((e) => e.def.t === 'npc' && e.def.dialog === dialog)!;
      const shrine = maps[land].ents.find((e) => e.def.t === 'shrine' && e.def.hole === hole)!;
      const before = explore(start(land, maps), { runes: arrivalKit(land), ban: SEARCH, inert: [teacher.id], fight: false, travel: false }, maps);
      expect(before.met.has(shrine.id), `${hole} is reached before ${dialog} speaks`).toBe(false);
      const after = explore(start(land, maps), { runes: arrivalKit(land), ban: SEARCH, fight: false, travel: false }, maps);
      expect(after.met.has(shrine.id)).toBe(true);
    });
  }
});

describe('no softlocks', () => {
  /** Every cell reachable from a map's spawns can get back to a spawn or an exit. */
  function strandedCells(mid: string, runes: string[]): string[] {
    const m = parseMap(MAPS[mid]);
    const ids = Object.values(freshMaps()).flatMap((x) => x.ents.map((e) => e.id));
    // everything beaten, opened, cut and melted: every corner of the land is open ground
    applyProgress(m, { bugs: ids, chests: ids, flags: Object.keys(DIALOGS).map((d) => `talk:${d}`).concat(ids.flatMap((i) => [`cut:${i}`, meltFlag(i)])) });
    const key = (x: number, y: number) => `${x},${y}`;
    const edges = new Map<string, string[]>();
    const usable = (k2: string) => hasRune(runes, k2);
    const found = hasRune(runes, '/') ? searchTargets(m).map(([x, y]) => key(x, y)) : [];
    const succ = (x: number, y: number) => {
      const k = key(x, y);
      if (edges.has(k)) return edges.get(k)!;
      const out: string[] = [];
      if (entAt(m, x, y)?.def.t !== 'exit') {
        out.push(...successors(m, x, y, usable).map(([a, b]) => key(a, b)), ...found);
      }
      edges.set(k, out);
      return out;
    };
    const targets = new Set<string>([...Object.values(m.spawns).map((s) => key(s.x, s.y)), ...m.ents.filter((e) => e.def.t === 'exit').map((e) => key(e.x, e.y))]);
    const reach = new Set<string>();
    const q = Object.values(m.spawns).map((s) => key(s.x, s.y));
    while (q.length) {
      const k = q.pop()!;
      if (reach.has(k)) continue;
      reach.add(k);
      const [x, y] = k.split(',').map(Number);
      q.push(...succ(x, y));
    }
    // fixpoint: a cell is safe if it is a target or steps to a safe cell
    const safe = new Set([...targets].filter((t) => reach.has(t)));
    for (let changed = true; changed; ) {
      changed = false;
      for (const k of reach) {
        if (safe.has(k)) continue;
        const [x, y] = k.split(',').map(Number);
        if (succ(x, y).some((s) => safe.has(s))) {
          safe.add(k);
          changed = true;
        }
      }
    }
    return [...reach].filter((k) => !safe.has(k));
  }

  for (const id of ORDER) {
    it(`${id}: with the runes in hand on arrival, and with every rune`, () => {
      const own = Object.values(MAPS[id].marks).flatMap((mk) => (mk.t === 'chest' && !mk.secret ? (mk.runes ?? []) : []));
      expect(strandedCells(id, [...arrivalKit(id), ...own])).toEqual([]);
      expect(strandedCells(id, EVERY)).toEqual([]);
    });
  }
});

describe('words of the world', () => {
  it('the elder demonstrates a count before anything else asks for one', () => {
    expect(DIALOGS.elder.lines.some((l) => /`\d+[hjkl]`/.test(l))).toBe(true);
    expect(DIALOGS.elder.tip).toMatch(/3/);
  });

  it("the elder's count tip works from where the hero stands, never walking back into him", () => {
    const m = parseMap(MAPS.hamlet);
    const elder = m.ents.find((e) => e.def.t === 'npc' && e.def.dialog === 'elder')!;
    const tipAt = (x: number, y: number) =>
      tipFrom(DIALOGS.elder, (aside) => stepsClear(m, x, y, aside ? [aside, 'l', 'l', 'l'] : ['l', 'l', 'l']));
    // talking to him from the west, as every new adventure does: `3l` would bump into him at once
    const west = { x: elder.x - 1, y: elder.y };
    expect(stepsClear(m, west.x, west.y, ['l'])).toBe(false);
    const said = tipAt(west.x, west.y)!;
    expect(said).toMatch(/`j`.*`3`.*`l`/);
    expect(stepsClear(m, west.x, west.y, ['j', 'l', 'l', 'l'])).toBe(true);
    // from the open road the tip is said as written
    expect(tipAt(west.x, west.y + 1)).toBe(DIALOGS.elder.tip);
  });

  it('every NPC has a full lesson to repeat and a short reminder', () => {
    for (const [id, d] of Object.entries(DIALOGS)) {
      expect(d.lines.length, id).toBeGreaterThan(d.again.length);
    }
  });

  it('every grimoire page can be found somewhere, and the Grimoire can say where', () => {
    for (const s of SCROLLS) {
      if (s.id === 'basics') continue;
      expect(whereFound(s.id), s.id).toBeTruthy();
    }
    expect(whereFound('search')).toBe('The Wordwood');
  });

  it('rune families stay as the start kits expect', () => {
    expect(RUNE_FAMILY.f).toContain(';');
  });
});

describe('the bonus pages tell the truth (replayed through the Vim engine)', () => {
  const run = (text: string, keys: string, row = 0, col = 0) => {
    const v = new Vim({ text, cursor: { row, col } });
    v.feedKeys(keys);
    return { text: v.getText(), row: v.cursor.row, col: v.cursor.col };
  };

  it('Small Wonders', () => {
    expect(run('teh cat', 'lxp').text).toBe('the cat');
    expect(run('one\ntwo\nthree', 'ddp').text).toBe('two\none\nthree');
    expect(run('one\ntwo', 'J').text).toBe('one two');
    expect(run('hp 41', '<C-a>').text).toBe('hp 42');
    expect(run('hp 41', '<C-x>').text).toBe('hp 40');
  });

  it('The Lantern', () => {
    expect(run('a bug and a bug', '/bug<CR>')).toMatchObject({ col: 2 });
    expect(run('a bug and a bug', '/bug<CR>n')).toMatchObject({ col: 12 });
    expect(run('a bug and a bug', '/bug<CR>nN')).toMatchObject({ col: 2 });
    expect(run('bug one bug', '*')).toMatchObject({ col: 8 });
    expect(run('bug one bug', '#', 0, 8)).toMatchObject({ col: 0 });
    expect(run('a bug here', '?a<CR>', 0, 9)).toMatchObject({ col: 0 });
  });

  it('The Glass of Selection', () => {
    expect(run('remove this word', 'wvlld').text).toBe('remove s word');
    expect(run('one\ntwo', 'Vyp').text).toBe('one\none\ntwo');
    expect(run('loud', 'vllU').text).toBe('LOUd');
    expect(run('QUIET', 'vlu').text).toBe('quIET');
    expect(run('x', 'V>').text).toBe('  x');
  });

  it('Act II: The Long Memory, Changing Hands, The Ampersand, Marked Ranges', () => {
    expect(run('one two', 'dwu').text).toBe('one two');
    expect(run('one two', 'dwu<C-r>').text).toBe('two');
    expect(run('abc\ndef', 'xjg;')).toMatchObject({ row: 0, col: 0 });
    expect(run('abc\ndef', 'A!<Esc>jgiX<Esc>').text).toBe('abc!X\ndef');
    expect(run('abc def', 'vly<Esc>wgvd').text).toBe('c def');
    expect(run('hello world', 'gUiw').text).toBe('HELLO world');
    expect(run('HELLO world', 'guu').text).toBe('hello world');
    expect(run('hello', 'gUU').text).toBe('HELLO');
    expect(run('Hello', 'g~w').text).toBe('hELLO');
    expect(run('a-a\na-a', ':s/a/b/<CR>j&').text).toBe('b-a\nb-a');
    expect(run('a-a\na-a', ':s/a/b/<CR>g&').text).toBe('b-b\nb-a');
    expect(run('a a\na a', ':s/a/b/g<CR>j:s//c/g<CR>').text).toBe('b b\nc c');
    expect(run('one\ntwo\nthree', "jmaggd'a").text).toBe('three');
    expect(run('one\ntwo\nthree', "jmaggy'aP").text).toBe('one\ntwo\none\ntwo\nthree');
    expect(run('one\ntwo\nthree\nfour', "majjmbgg:'a,'bd<CR>").text).toBe('four');
    expect(run('one\ntwo\nthree\nfour', "jma:'a,$d<CR>").text).toBe('one');
  });

  it("Act II teachers: The Abacus, The Echo, The Grep Net, Hive Rules, The Cipher Book", () => {
    // counts
    expect(run('abcdef', '3x').text).toBe('def');
    expect(run('one two three four', 'd3w').text).toBe('four');
    expect(run('one two three four', '3dw').text).toBe('four');
    expect(run('a\nb\nc\nd', '2dd').text).toBe('c\nd');
    expect(run('hello', '4~').text).toBe('HELLo');
    expect(run('a\nb\nc', '3J').text).toBe('a b c');
    expect(run('x 5', '10<C-a>').text).toBe('x 15');
    // the dot
    expect(run('a\nb\nc', 'A;<Esc>j.j.').text).toBe('a;\nb;\nc;');
    expect(run('a b c d e', 'dw2.').text).toBe('d e');
    expect(run('one two three', 'cwONE<Esc>w.').text).toBe('ONE ONE three');
    // search
    expect(run('one two three', 'd/three<CR>').text).toBe('three');
    expect(run('a foo b foo c foo', '/foo<CR>cgnbar<Esc>..').text).toBe('a bar b bar c bar');
    expect(run('keep\nlog x\nkeep\nlog y', ':g/log/d<CR>').text).toBe('keep\nkeep');
    expect(run('gold\nmud\ngold', ':v/gold/d<CR>').text).toBe('gold\ngold');
    expect(run('foo food foo', ':%s/foo/bar/g<CR>').text).toBe('bar bard bar');
    // macros
    expect(run('a\nb\nc\nd', 'qaA!<Esc>jq3@a').text).toBe('a!\nb!\nc!\nd!');
    expect(run('a\nb\nc', 'qaA!<Esc>jqqAA?<Esc>jq@a').text).toBe('a!\nb?\nc!');
    expect(run('a\nb\nc', 'qaA.<Esc>q:2,3norm @a<CR>').text).toBe('a.\nb.\nc.');
    // registers
    expect(run('one\ntwo', '"ayyj"ap').text).toBe('one\ntwo\none');
    expect(run('one\ntwo\nthree', '"ayyj"Ayyj"ap').text).toBe('one\ntwo\nthree\none\ntwo');
    expect(run('keep\ndrop', 'yyjdd"0p').text).toBe('keep\nkeep');
    expect(run('keep\ndrop', 'yyj"_ddp').text).toBe('keep\nkeep');
    expect(run('name\nx', '"ayiwjA <C-r>a<Esc>').text).toBe('name\nx name');
  });

  it('The Echo Stone', () => {
    expect(run('a\nb\nc\nd', 'qaI- <Esc>jq@a').text).toBe('- a\n- b\nc\nd');
    expect(run('a\nb\nc\nd', 'qaI- <Esc>jq@a@@').text).toBe('- a\n- b\n- c\nd');
    expect(run('a\nb\nc\nd', 'qaI- <Esc>jq3@a').text).toBe('- a\n- b\n- c\n- d');
  });

  it('Act III runes: Selection Silk, Range Chain, Shifting Quill, Wide Bell, Clockwork Key', () => {
    expect(run('WALL\nWALL', 'Vju').text).toBe('wall\nwall');
    expect(run('wall', 'vlU').text).toBe('WAll');
    expect(run('ab\nab', 'l<C-v>jr-').text).toBe('a-\na-');
    expect(run('a\nb\nc\nd\ne\nf', ':3,6d<CR>').text).toBe('a\nb');
    expect(run('x\n1\n2\n3\n4\n5', ':1m5<CR>').text).toBe('1\n2\n3\n4\nx\n5');
    expect(run('a\nb', ':1t1<CR>').text).toBe('a\na\nb');
    expect(run('a\nb\nc\nd', 'jj:.,+1d<CR>').text).toBe('a\nb');
    expect(run('a\nb\nc\nd', "jmajmbgg:'a,'bd<CR>").text).toBe('a\nd');
    expect(run('SHUT SHUT', ':s/SHUT/OPEN/<CR>').text).toBe('OPEN SHUT');
    expect(run('a a\na a', ':%s/a/b/g<CR>').text).toBe('b b\nb b');
    expect(run('a a\na a', ':s/a/b/<CR>j&').text).toBe('b a\nb a');
    expect(run('ember\nok\nash ember', ':g/ember/d<CR>').text).toBe('ok');
    expect(run('safe\nwall\nsafe', ':v/safe/d<CR>').text).toBe('safe\nsafe');
    expect(run('a\nplank 1\nb\nplank 2', ':g/plank/m0<CR>').text).toBe('plank 2\nplank 1\na\nb');
    expect(run('Xa\nXb', ':%norm x<CR>').text).toBe('a\nb');
    expect(run('a\nb\nc\nd', ':2,4norm A--<CR>').text).toBe('a\nb--\nc--\nd--');
    expect(run('Cog\nnut\nCog', ':g/C/norm ~<CR>').text).toBe('cog\nnut\ncog');
  });

  it("Act III teachers: The Lacework, The Surveyor's Lines, The Engraver's Art, The Wide Sweep, The Clockwork", () => {
    // selection
    expect(run('abcd\nabcd', 'l<C-v>jlo').row).toBe(0);
    expect(run('abc def', 'vly<Esc>wgvd').text).toBe('c def');
    expect(run('a\nb', 'Vj>').text).toBe('  a\n  b');
    expect(run('Hello', 'v$~').text).toBe('hELLO');
    expect(run('ab\nab', 'l<C-v>jI-<Esc>').text).toBe('a-b\na-b');
    expect(run('ab\nab', '<C-v>jA-<Esc>').text).toBe('a-b\na-b');
    expect(run('a\nabc', '<C-v>j$A;<Esc>').text).toBe('a;\nabc;');
    expect(run('abc\nabc', 'l<C-v>jcX<Esc>').text).toBe('aXc\naXc');
    // ranges
    expect(run('1\n2\n3\n4\n5\n6\n7\n8', ':3,7d<CR>').text).toBe('1\n2\n8');
    expect(run('a\nb\nc\nd', 'j:.,+2y<CR>Gp').text).toBe('a\nb\nc\nd\nb\nc\nd');
    expect(run('a\nb\nc', ':$d<CR>').text).toBe('a\nb');
    expect(run('a\nb\nc\nd\ne', ':5m0<CR>').text).toBe('e\na\nb\nc\nd');
    expect(run('a\nb', ':1t$<CR>').text).toBe('a\nb\na');
    expect(run('a\nb', ':1co$<CR>').text).toBe('a\nb\na');
    // substitution
    expect(run('cat catalog cat', ':s/\\<cat\\>/dog/g<CR>').text).toBe('dog catalog dog');
    expect(run('one two', ':s/\\(\\w\\+\\) \\(\\w\\+\\)/\\2 \\1/<CR>').text).toBe('two one');
    expect(run('cat', ':s/cat/[&]/<CR>').text).toBe('[cat]');
    expect(run('a b\na b', ':s/a/x/<CR>j:s/b/~/<CR>').text).toBe('x b\na x');
    expect(run('a a\na a', ':s/a/b/g<CR>j:&&<CR>').text).toBe('b b\nb b');
    expect(run('aA', ':s/a/b/gi<CR>').text).toBe('bb');
    // global
    expect(run('a\nb a\nc', ':g/a/normal A;<CR>').text).toBe('a;\nb a;\nc');
    expect(run('t1\nx\nt2', ':g/t/t$<CR>').text).toBe('t1\nx\nt2\nt1\nt2');
    // normal
    expect(run('a', ':normal A;<CR>').text).toBe('a;');
    expect(run('a\nb', ':%norm A;<CR>').text).toBe('a;\nb;');
    expect(run('abcd\nabcd\nabcd', ':2,3norm 3x<CR>').text).toBe('abcd\nd\nd');
    expect(run('a\nb', 'qqA!<Esc>q:2norm @q<CR>').text).toBe('a!\nb!');
    expect(run('a', 'qqA!<Esc>qu:norm 3@q<CR>').text).toBe('a!!!');
  });

  it('Act III bonus pages: Block Corners, Search Addresses, Pattern Atoms, Case in the New Text', () => {
    expect(run('abcd\nabcd', 'l<C-v>jlO').col).toBe(1);
    expect(run('a\nabc', '<C-v>j$d').text).toBe('\n');
    expect(run('a\nb', '<C-v>j$A;<Esc>').text).toBe('a;\nb;');
    expect(run('x\nstart\ny\nend\nz', ':/start/,/end/d<CR>').text).toBe('x\nz');
    expect(run('a\nx\nb', ':/x/d<CR>').text).toBe('a\nb');
    expect(run('x\na\nb', 'G:?x?d<CR>').text).toBe('a\nb');
    expect(run('a\nb\nc\nd\ne', ':2;+2d<CR>').text).toBe('a\ne');
    expect(run('a\nb\nc\nd\ne', ':$-2,$d<CR>').text).toBe('a\nb');
    expect(run('a1b2', ':s/\\d//g<CR>').text).toBe('ab');
    expect(run('a1b2', ':s/\\a//g<CR>').text).toBe('12');
    expect(run('a b', ':s/\\s//<CR>').text).toBe('ab');
    expect(run('a_1 !', ':s/\\w\\+//<CR>').text).toBe(' !');
    expect(run('abc', ':s/.*/x/<CR>').text).toBe('x');
    expect(run('axxxb', ':s/x\\{2}/-/<CR>').text).toBe('a-xb');
    expect(run('one two', ':s/\\w\\+/\\u&/g<CR>').text).toBe('One Two');
    expect(run('one two', ':s/one/\\U&/<CR>').text).toBe('ONE two');
    expect(run('ONE', ':s/ONE/\\l&/<CR>').text).toBe('oNE');
    expect(run('one two', ':s/.*/\\Uone\\e &/<CR>').text).toBe('ONE one two');
  });
});
