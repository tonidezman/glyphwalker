/* The forge's main property for the level 3-5 operators (see tests/forge-ops.test.ts). */
import { describe, expect, it } from 'vitest';
import { forgeOp, problems } from '../src/forge/forge';
import { forgeId } from '../src/forge/ids';
import { OPS } from '../src/forge/ops';

const SEEDS = 500;

describe('fault operators, levels 3-5', () => {
  for (const op of OPS.filter((o) => o.level >= 3 && o.level <= 5))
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
