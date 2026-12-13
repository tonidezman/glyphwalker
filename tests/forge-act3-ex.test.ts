/*
 * Act III's command-line families (Glyph Shifter, Glob Toad, Norm Automaton): 320 seeds per operator forge
 * challenges whose teaching solution and best replay through the engine to the target, in the family's shape.
 * (The same property as tests/forge-act3.test.ts, kept apart so the two halves run in parallel.)
 */
import { describe, expect, it } from 'vitest';
import type { Challenge } from '../src/battle/challenges';
import type { Family } from '../src/forge';
import { forgeOp, problems } from '../src/forge/forge';
import { forgeId } from '../src/forge/ids';
import { OPS, type FaultOp } from '../src/forge/ops';
import { parseKeys } from '../src/vim';

const SEEDS = 320;
const of = (family: Family): FaultOp[] => OPS.filter((o) => o.family === family);
const lineCount = (s: string) => s.split('\n').length;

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
      // The engine drops trailing spaces from a :g command where Vim keeps them: no route may depend on either.
      expect(c.solution, c.id).not.toMatch(/:g\/.*\/norm .* <CR>/);
      check(c);
      if (seed % 40 === 0) expect(forgeOp(op, seed)?.challenge, c.id).toEqual(c);
    }
    expect(made).toBeGreaterThanOrEqual(SEEDS * 0.98);
  });
}

describe('Act III: substitution (Glyph Shifter)', () => {
  it('renames, swaps with groups, reformats with back-references, wraps with & and repeats with :&&', () => {
    expect(of('substitution').map((o) => o.id)).toEqual(['sub-rename', 'sub-swap', 'sub-reformat', 'sub-wrap', 'sub-again']);
  });
  const SUB = /:(%|\d+(,(\d+|\$))?)?s\/.+\/.*\/g?<CR>/;
  for (const op of of('substitution'))
    actThreeProperty(op, SUB, (c) => {
      expect(c.skills, c.id).toContain(op.id === 'sub-rename' ? ':%s' : ':s');
      expect(lineCount(c.target!), c.id).toBe(lineCount(c.text));
      if (op.id === 'sub-rename') {
        expect(c.solution, c.id).toMatch(/^:%s\//);
        if (c.skills!.includes('se.regex-word')) expect(c.solution, c.id).toMatch(/\\<\w+\\>/);
      }
      if (op.id === 'sub-swap' || op.id === 'sub-reformat') expect(c.solution, c.id).toMatch(/\\\(.*\\\).*\/.*\\[1-3]/);
      if (op.id === 'sub-wrap') expect(c.solution, c.id).toMatch(/\/\\w\\\+\/.&.\/<CR>$/);
      if (op.id === 'sub-again') expect(c.solution, c.id).toMatch(/^:s\/\w+\/\w+\/<CR>(:\d+&&<CR>)+$/);
    });

  it('renames teach \\< \\> where the name hides in longer words, and the reformats cover several formats', () => {
    const rename = OPS.find((o) => o.id === 'sub-rename')!;
    const words = Array.from({ length: 120 }, (_, seed) => forgeOp(rename, seed)!.challenge.solution);
    expect(words.filter((s) => s.includes('\\<')).length).toBeGreaterThanOrEqual(15);
    expect(words.filter((s) => !s.includes('\\<')).length).toBeGreaterThanOrEqual(30);
    const reformat = OPS.find((o) => o.id === 'sub-reformat')!;
    const shapes = new Set(Array.from({ length: 200 }, (_, seed) => /s\/(.*)\/.*\/g?<CR>$/.exec(forgeOp(reformat, seed)!.challenge.solution)![1]));
    expect(shapes.size).toBeGreaterThanOrEqual(6);
  });
});

describe('Act III: :global (Glob Toad)', () => {
  it('deletes, keeps, edits, moves and copies the matching lines', () => {
    expect(of('global').map((o) => o.id)).toEqual(['global-delete', 'global-keep', 'global-norm', 'global-move', 'global-copy']);
  });
  const GLOBAL = /^:[gv]\/.+\/(d|norm A[;,.]|m[0$]|t\$)<CR>$/;
  for (const op of of('global'))
    actThreeProperty(op, GLOBAL, (c) => {
      const tail = GLOBAL.exec(c.solution)![1];
      const delta = lineCount(c.target!) - lineCount(c.text);
      if (tail === 'd') expect(delta, c.id).toBeLessThanOrEqual(-2);
      if (tail === 't$') expect(delta, c.id).toBeGreaterThanOrEqual(2);
      if (tail.startsWith('m') || tail.startsWith('norm')) expect(delta, c.id).toBe(0);
      expect(c.skills!.some((k) => k === ':g' || k === ':v'), c.id).toBe(true);
    });
});

describe('Act III: :normal (Norm Automaton)', () => {
  it('runs one edit over a range, repeats a change with :norm . and replays a macro with :norm @a', () => {
    expect(of('normal').map((o) => o.id)).toEqual(['norm-range', 'norm-dot', 'norm-macro']);
  });
  const NORM = /:(%|\d+|\$)(,(\d+|\$))?norm (.+)<CR>$/;
  for (const op of of('normal'))
    actThreeProperty(op, NORM, (c) => {
      const keys = NORM.exec(c.solution)![4];
      expect(c.skills, c.id).toContain(':norm');
      expect(lineCount(c.target!), c.id).toBe(lineCount(c.text));
      if (op.id === 'norm-dot') expect(keys, c.id).toBe('.');
      if (op.id === 'norm-macro') {
        expect(keys, c.id).toBe('@a');
        expect(c.solution, c.id).toMatch(/^qa.+q:/);
      }
      if (op.id === 'norm-range') expect(c.solution, c.id).toMatch(/^:/);
    });

  it('the whole file is one range now and then (:%norm)', () => {
    const range = OPS.find((o) => o.id === 'norm-range')!;
    const sols = Array.from({ length: 200 }, (_, seed) => forgeOp(range, seed)!.challenge.solution);
    expect(sols.filter((s) => s.startsWith(':%norm')).length).toBeGreaterThanOrEqual(3);
    expect(new Set(sols.map((s) => /norm (.+)<CR>/.exec(s)![1])).size).toBeGreaterThanOrEqual(6);
  });
});
