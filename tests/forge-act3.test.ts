/*
 * Act III, the Undertext: the sheets its families corrupt, and the selection and range families (Lattice Spider,
 * Range Mole). 320 seeds per operator forge challenges whose teaching solution and best replay through the
 * engine to the target, in the family's shape. tests/forge-act3-ex.test.ts covers :s, :g and :normal.
 */
import { describe, expect, it } from 'vitest';
import type { Challenge } from '../src/battle/challenges';
import { rng } from '../src/core/util';
import { FAMILY_LEVEL, reforge, type Family } from '../src/forge';
import { CORPUS } from '../src/forge/corpus';
import { FILES } from '../src/forge/files';
import { forgeOp, problems } from '../src/forge/forge';
import { forgeId } from '../src/forge/ids';
import { OPS, type FaultOp } from '../src/forge/ops';
import { SHEETS } from '../src/forge/sheets';
import { parseKeys } from '../src/vim';

const ACT_THREE: readonly Family[] = ['selection', 'ranges', 'substitution', 'global', 'normal'];
const of = (family: Family): FaultOp[] => OPS.filter((o) => o.family === family);
const SEEDS = 320;

/** 320 seeds forge sound challenges in the family's shape (the same property as tests/forge-act3-ex.test.ts). */
function actThreeProperty(op: FaultOp, shape: RegExp, check: (c: Challenge) => void) {
  it(`${op.id}: ${SEEDS} seeds replay solution and best, in the family's shape`, () => {
    let made = 0;
    for (let seed = 0; seed < SEEDS; seed++) {
      const f = forgeOp(op, seed);
      if (!f) continue;
      made++;
      const c = f.challenge;
      expect(problems(c), `${c.id} ${JSON.stringify(c.text)}`).toEqual([]);
      expect(c.id).toBe(forgeId(op.id, seed));
      expect(c.solution, c.id).toMatch(shape);
      expect(f.commands.length, c.id).toBeGreaterThan(0);
      expect(f.commands.length, c.id).toBeLessThanOrEqual(parseKeys(c.solution).length);
      check(c);
      if (seed % 40 === 0) expect(forgeOp(op, seed)?.challenge, c.id).toEqual(c);
    }
    expect(made).toBeGreaterThanOrEqual(SEEDS * 0.98);
  });
}

describe('Act III sheets', () => {
  it('has 40+ sheets of 8-24 clean lines, in many kinds, with ids of their own', () => {
    expect(SHEETS.length).toBeGreaterThanOrEqual(40);
    const ids = [...CORPUS, ...FILES, ...SHEETS].map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(SHEETS.map((s) => s.kind)).size).toBeGreaterThanOrEqual(7);
    for (const s of SHEETS) {
      const lines = s.text.split('\n');
      expect(lines.length, s.id).toBeGreaterThanOrEqual(8);
      expect(lines.length, s.id).toBeLessThanOrEqual(24);
      expect(lines[0].trim() && lines[lines.length - 1].trim(), s.id).toBeTruthy();
      for (const l of lines) {
        expect(l, s.id).toMatch(/^[\x20-\x7e]*$/);
        expect(l, s.id).not.toMatch(/\s$/);
        expect(l.length, s.id).toBeLessThanOrEqual(40);
      }
      if (s.lead) expect(['#', '//', '--', ';'], s.id).toContain(s.lead);
    }
  });

  it('every sheet feeds several Act III operators, and every operator several sheets', () => {
    const act3 = OPS.filter((o) => o.source === 'sheets');
    const fits = (op: FaultOp, s: (typeof SHEETS)[number]) => Array.from({ length: 6 }, (_, k) => op.apply(s.text.split('\n'), rng(k + 1), s)).some(Boolean);
    for (const s of SHEETS) expect(act3.filter((op) => fits(op, s)).length, s.id).toBeGreaterThanOrEqual(5);
    for (const op of act3) expect(SHEETS.filter((s) => fits(op, s)).length, op.id).toBeGreaterThanOrEqual(5);
  });
});

describe('Act III families', () => {
  it('each family has its own level (11-15) and at least three operators, all working on sheets', () => {
    ACT_THREE.forEach((family, i) => {
      expect(FAMILY_LEVEL[family]).toBe(11 + i);
      expect(of(family).length, family).toBeGreaterThanOrEqual(3);
      for (const op of of(family)) {
        expect(op.level, op.id).toBe(FAMILY_LEVEL[family]);
        expect(op.source, op.id).toBe('sheets');
      }
    });
  });

  it('a stored id rebuilds its challenge, and different seeds differ', () => {
    for (const family of ACT_THREE)
      for (const op of of(family)) {
        const texts = new Set<string>();
        for (let seed = 0; seed < 12; seed++) {
          const c = forgeOp(op, seed)!.challenge;
          expect(reforge(c.id!), c.id).toEqual(c);
          texts.add(`${c.text}|${c.target}`);
        }
        expect(texts.size, op.id).toBeGreaterThanOrEqual(6);
      }
  });

  it('prompts read cleanly', () => {
    for (const op of OPS.filter((o) => o.source === 'sheets'))
      for (let seed = 0; seed < 40; seed++) {
        const c = forgeOp(op, seed)!.challenge;
        expect(c.prompt, c.id).not.toMatch(/undefined|NaN|\[object/);
        expect(c.prompt.length, c.id).toBeLessThanOrEqual(170);
      }
  });
});

describe('Act III: selections (Lattice Spider)', () => {
  it('has block inserts, appends, deletes, replaces and changes, and V case and indent', () => {
    expect(of('selection').map((o) => o.id)).toEqual(
      expect.arrayContaining(['block-insert', 'block-append', 'block-delete', 'block-replace', 'block-change', 'visual-case', 'visual-indent']),
    );
  });
  for (const op of of('selection'))
    actThreeProperty(op, /^(<C-v>|V|v)/, (c) => {
      expect(c.skills!.some((k) => k === '<C-v>' || k === 'V' || k === 'v'), c.id).toBe(true);
      // one selection, one command: the block or the lines are chosen once
      expect((c.solution.replace('gv', '').match(/<C-v>|V|v/g) ?? []).length, c.id).toBe(1);
      if (op.id.startsWith('block')) expect(c.solution, c.id).toMatch(/^<C-v>\d*j/);
      if (op.id === 'visual-indent' && c.solution.includes('gv')) expect(c.skills, c.id).toContain('vis.reselect');
    });
});

describe('Act III: line ranges (Range Mole)', () => {
  it('deletes, moves and copies by address', () => {
    expect(of('ranges').map((o) => o.id)).toEqual(['range-delete', 'range-move', 'range-copy']);
  });
  // a range typed by number, by the cursor (. +), or picked with V (which types '<,'>)
  const RANGE = /^(V\d*j)?:((\d+|\.|\$)(,(\d+|\$|\+\d+))?)?(d|m(0|\$|\d+)|t(0|\$|\d+))<CR>$/;
  for (const op of of('ranges'))
    actThreeProperty(op, RANGE, (c) => {
      const cmd = op.id === 'range-delete' ? 'd' : op.id === 'range-move' ? 'm' : 't';
      expect(RANGE.exec(c.solution)![6][0], c.id).toBe(cmd);
      expect(c.skills, c.id).toContain(`:${cmd}`);
      // a range of lines changes whole lines: the line count moves by the block (or not at all for :m)
      const delta = c.target!.split('\n').length - c.text.split('\n').length;
      if (cmd === 'm') expect(delta, c.id).toBe(0);
      else expect(cmd === 'd' ? delta < 0 : delta > 0, c.id).toBe(true);
    });

  it('some routes start at the cursor (. and +) or select with V, as well as by number', () => {
    const sols = of('ranges').flatMap((op) => Array.from({ length: 80 }, (_, seed) => forgeOp(op, seed)!.challenge.solution));
    expect(sols.filter((s) => s.startsWith(':.,+')).length).toBeGreaterThanOrEqual(5);
    expect(sols.filter((s) => s.startsWith('V')).length).toBeGreaterThanOrEqual(5);
    expect(sols.filter((s) => /^:\d+,(\d+|\$)/.test(s)).length).toBeGreaterThanOrEqual(40);
    expect(sols.filter((s) => /[mt](0|\$)<CR>$/.test(s)).length).toBeGreaterThanOrEqual(5);
  });
});
