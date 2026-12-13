/**
 * Repair rounds keep to the road. A world motion (`$`, `G`, `t` ...) is taught by the rune that grants it, so an
 * adventure's battle never asks for one, shows one in a ghost demo or reveals one in a hint before the hero has
 * found it; the edits themselves are taught by the region's teacher (Quill's `r` `~` `A` `I` `o` `O`, Paren's `p`).
 */
import { describe, expect, it } from 'vitest';
import { challengeDeck, EDITS, runeMotions, taught, type Challenge, type Tier } from '../src/battle/challenges';
import { Encounter } from '../src/battle/encounters/encounter';
import { memoryMet } from '../src/battle/encounters/lessons';
import { rng } from '../src/core/util';
import { rules } from '../src/rules';
import { motionsOf } from '../src/forge/nav';
import { Vim } from '../src/vim';
import type { BugKind } from '../src/world/logic';
import { knowsMotion } from '../src/world/content';

const hero =
  (...runes: string[]) =>
  (k: string) =>
    knowsMotion(runes, k);
// A newcomer's road: the Word Boots in the Hamlet, the Delete Blade and the Line Dash in the Wordwood, the
// Top & Bottom rune and the Seeker's Eye in the Mire.
const WORDWOOD = hero('w', 'b', 'e');
const MIRE = hero('w', 'b', 'e', 'x', '0', '$');
const PEAKS = hero('w', 'b', 'e', 'x', '0', '$', 'gg', 'G', 'f', 't');
// Act II: the Scriptorium's first wings (stanzas, waymarks) before the Searchlight beside the Grep Eels
const VALE = hero('w', 'b', 'e', 'x', '0', '$', 'gg', 'G', 'f', 't', '%', '}', 'm');

/** The rune motions a round's teaching solution types that the hero has not found. */
const untaught = (c: Challenge, knows: (k: string) => boolean) => (motionsOf(c.text, c.cursor, c.solution) ?? []).filter((m) => !runeMotions(knows)!(m));

const at = (row: number, col: number) => ({ row, col });
const read = (text: string, keys: string, cursor = at(0, 0)) => motionsOf(text, cursor, keys);

describe('reading the motions a solution types', () => {
  it('names motions the way the engine reads them, operators and finds included', () => {
    expect(read('total = price * qty // TODO', 't/D')).toEqual(['t']);
    expect(read('let count = 1O;', '$hr0')).toEqual(['$', 'h']);
    expect(read('top\nmid\nbottom', 'Gdd')).toEqual(['G']);
    expect(read('one\ntwo\nthree', 'jdgg')).toEqual(['j', 'gg']);
    expect(read('delete this extra extra word', '3wdw')).toEqual(['w']);
    expect(read('alpha beta', 'd$')).toEqual(['$']);
    expect(read('a b c d e f g h i j k l', '10l')).toEqual(['l']);
  });

  it('text objects, typed text, register and mark names, doubled operators and replays are not motions typed', () => {
    expect(read('if (a > b) { swap(a, b); }', 'di{', at(0, 14))).toEqual([]);
    expect(read('print("ERROR: null")', 'ci"hello world<Esc>')).toEqual([]);
    expect(read('a\nb\nc', 'A;<Esc>j.j.')).toEqual(['j']);
    expect(read('one\ntwo', '"add')).toEqual([]);
    expect(read('one\ntwo\nthree', "majmb'a")).toEqual(['j', "'"]);
    expect(read('x1\nx2\nx3', 'qa0xjq@a')).toEqual(['0', 'j']);
  });

  it('a solution that rings the bell reads as null', () => {
    expect(read('one', 'xj')).toBeNull();
  });
});

describe('repair rounds respect the runes found', () => {
  const cases: [BugKind, string, (k: string) => boolean][] = [
    ['beetle', 'the first beetle, Word Boots only', WORDWOOD],
    ['wraith', 'the first wraith, beside Dee', MIRE],
    ['golem', 'the first golem', PEAKS],
    ['cricket', 'the Echo Cricket, before anyone has taught a search', VALE],
  ];
  for (const [kind, what, knows] of cases)
    it(`${what}: no round, ghost demo or hint asks for a motion not found yet`, () => {
      const seen: string[] = [];
      for (let seed = 1; seed <= 60; seed++) {
        const next = challengeDeck(kind, false, rng(seed), knows);
        for (let i = 0; i < 8; i++) {
          const c = next();
          const miss = untaught(c, knows);
          if (miss.length) seen.push(`${c.id} ${c.solution} [${miss}]`);
          expect(taught(c, runeMotions(knows))).toBe(!miss.length);
        }
      }
      expect(seen).toEqual([]);
    });

  it('the Grep Eels still search: Lumen teaches it beside them, before the Searchlight may be found', () => {
    const next = challengeDeck('eel', false, rng(4), VALE);
    const searches = Array.from({ length: 12 }, () => next()).filter((c) => (motionsOf(c.text, c.cursor, c.solution) ?? []).some((m) => '/?'.includes(m)));
    expect(searches.length).toBeGreaterThanOrEqual(6);
    // and once the Searchlight is found, the cricket's echoes may search again
    const lit = hero('w', 'b', 'e', 'x', '0', '$', 'gg', 'G', 'f', 't', '%', '}', 'm', '/');
    const cricket = challengeDeck('cricket', false, rng(4), lit);
    expect(Array.from({ length: 40 }, () => cricket()).some((c) => c.solution.startsWith('/'))).toBe(true);
  });

  it('a round that needs a later rune is dealt once its rune is found', () => {
    const stray = EDITS.beetle.find((c) => c.id === 'beetle.stray')!;
    expect(untaught(stray, WORDWOOD)).toEqual(['$']);
    expect(untaught(stray, MIRE)).toEqual([]);
    const ids = new Set<string>();
    const next = challengeDeck('beetle', false, rng(3), MIRE);
    for (let i = 0; i < 60; i++) ids.add(next().id ?? '');
    expect(ids).toContain('beetle.stray');
  });

  it('a filtered bank still deals variety and never repeats a round before the others fit', () => {
    const next = challengeDeck('beetle', false, rng(11), WORDWOOD);
    const fits = EDITS.beetle.filter((c) => taught(c, runeMotions(WORDWOOD))).map((c) => c.id);
    expect(fits.length).toBeGreaterThanOrEqual(10);
    // every edit round from the bank, in order: no bank item comes round twice until all that fit have been dealt
    const banked = Array.from({ length: 60 }, () => next()).flatMap((c) => (c.id?.startsWith('beetle.') ? [c.id] : []));
    expect(new Set(banked.slice(0, fits.length)).size).toBe(fits.length);
  });

  it('a hero with every rune is dealt exactly what an Arena or Gauntlet deck (no runes) deals', () => {
    const all = () => true;
    for (const kind of ['beetle', 'wraith', 'golem', 'crab', 'cricket', 'owl', 'spider', 'overwriter'] as const)
      for (const seed of [1, 2]) {
        const free = challengeDeck(kind, false, rng(seed));
        const known = challengeDeck(kind, false, rng(seed), all);
        for (let i = 0; i < 10; i++) {
          const a = free();
          const b = known();
          expect([b.id, b.solution, b.text], kind).toEqual([a.id, a.solution, a.text]);
        }
      }
  });
});

describe('sealed rounds keep to the road too', () => {
  it("the beetle's Sideways Seal rounds (h and l jammed) never ask for 0 or $ before the Line Dash", () => {
    const seen: string[] = [];
    let sealed = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const enc = new Encounter({ kind: 'beetle', warden: false, rules: { ...rules('medium').battle, lessons: false }, met: memoryMet(), r: rng(seed), knows: WORDWOOD });
      for (let i = 0; i < 6; i++) {
        const p = enc.next();
        if (p.type !== 'seal') continue;
        sealed++;
        const miss = untaught(p.ch, WORDWOOD);
        if (miss.length) seen.push(`${p.ch.id} ${p.ch.solution} [${miss}]`);
      }
    }
    expect(sealed).toBeGreaterThan(100);
    expect(seen).toEqual([]);
  });
});

describe('each Act I tier asks only for what its region taught', () => {
  /** Command names a solution types that are not motions (edits, inserts, operators with what they act on). */
  const commands = (c: Challenge): string[] => {
    const out: string[] = [];
    const v = new Vim({ text: c.text, cursor: c.cursor, onCommand: (e) => e.kind !== 'motion' && out.push(e.name) });
    v.feedKeys(c.solution);
    return out;
  };
  // Inserta: x i a, Esc and counts; Quill: r ~ A I o O. Dee adds the operators and the dot; Paren text objects, y and p.
  const BEETLE = new Set(['x', 'r', '~', 'i', 'a', 'A', 'I', 'o', 'O']);

  it('beetle rounds use only what Inserta and Quill teach: no `p` before Paren', () => {
    for (const c of EDITS.beetle) for (const name of commands(c)) expect(BEETLE.has(name), `${c.id} ${c.solution}: ${name}`).toBe(true);
  });

  it('the swapped letters of "nmae" (lxp) wait for the golems, where Paren teaches p', () => {
    const swap = EDITS.golem.find((c) => c.solution === 'lxp');
    expect(swap?.id).toBe('golem.nmae');
    const tiers = Object.entries(EDITS) as [Tier, Challenge[]][];
    expect(tiers.flatMap(([, list]) => list).filter((c) => c.solution === 'lxp')).toHaveLength(1);
  });
});
