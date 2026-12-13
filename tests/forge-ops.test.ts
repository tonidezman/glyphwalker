/*
 * The forge's main property, for the level 1-2 operators (tests/forge-ops-advanced.test.ts has levels 3-5 and
 * tests/forge-families*.test.ts the Act II families, so the parts run in parallel): 500 seeds each forge a
 * challenge whose teaching solution and best replay through the engine to the exact target, in Normal mode,
 * deterministically.
 */
import { describe, expect, it } from 'vitest';
import { forgeOp, problems } from '../src/forge/forge';
import { forgeId } from '../src/forge/ids';
import { OPS } from '../src/forge/ops';

const SEEDS = 500;

describe('fault operators, levels 1-2', () => {
  it('there are at least 16 operators, with unique ids and every level 1-10 covered', () => {
    expect(OPS.length).toBeGreaterThanOrEqual(16);
    expect(new Set(OPS.map((o) => o.id)).size).toBe(OPS.length);
    for (let level = 1; level <= 10; level++) expect(OPS.some((o) => o.level === level), `level ${level}`).toBe(true);
    for (const op of OPS) expect(op.id).toMatch(/^[a-z0-9-]+$/);
  });

  for (const op of OPS.filter((o) => o.level <= 2))
    it(`${op.id}: ${SEEDS} seeds replay solution and best to the target`, () => {
      let made = 0;
      for (let seed = 0; seed < SEEDS; seed++) {
        const c = forgeOp(op, seed)?.challenge;
        if (!c) continue;
        made++;
        expect(problems(c), `${c.id} ${JSON.stringify(c.text)}`).toEqual([]);
        expect(c.id).toBe(forgeId(op.id, seed));
        if (seed % 50 === 0) expect(forgeOp(op, seed)?.challenge).toEqual(c);
      }
      expect(made).toBeGreaterThanOrEqual(SEEDS * 0.98);
    });
});
