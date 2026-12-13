/*
 * The Act II families on short snippets (counted commands, the dot after n and ;): 320 seeds per operator
 * forge challenges whose teaching solution and best replay through the engine to the target, with the
 * shape the family teaches. tests/forge-families-long.test.ts covers search, macros and registers.
 */
import { describe, expect, it } from 'vitest';
import { forgeOp, problems } from '../src/forge/forge';
import { forgeId } from '../src/forge/ids';
import { OPS, type Family, type FaultOp } from '../src/forge/ops';
import { parseKeys } from '../src/vim';

const SEEDS = 320;

/** What every teaching solution of a family must show. */
const SHAPE: Partial<Record<Family, RegExp>> = {
  counts: /[1-9]\d*(dd|J|>>|<<)|[cd][1-9]\d*w/,
  dot: /(j|n|;)\.|\.$/,
};

function familyProperty(op: FaultOp, family: Family, check: (c: NonNullable<ReturnType<typeof forgeOp>>) => void = () => {}) {
  it(`${op.id}: ${SEEDS} seeds replay solution and best, in the ${family} shape`, () => {
    let made = 0;
    for (let seed = 0; seed < SEEDS; seed++) {
      const f = forgeOp(op, seed);
      if (!f) continue;
      made++;
      const c = f.challenge;
      expect(problems(c), `${c.id} ${JSON.stringify(c.text)}`).toEqual([]);
      expect(c.id).toBe(forgeId(op.id, seed));
      expect(c.solution, c.id).toMatch(SHAPE[family]!);
      expect(c.skills!.length, c.id).toBeGreaterThan(0);
      expect(f.commands.length, c.id).toBeGreaterThan(0);
      expect(f.commands.length, c.id).toBeLessThanOrEqual(parseKeys(c.solution).length);
      check(f);
      if (seed % 40 === 0) expect(forgeOp(op, seed)?.challenge, c.id).toEqual(c);
    }
    expect(made).toBeGreaterThanOrEqual(SEEDS * 0.95);
  });
}

const of = (family: Family) => OPS.filter((o) => o.family === family && o.level >= 6);

describe('Act II: counted commands (Tally Crab)', () => {
  it('has the brief\'s four fixes and more', () => {
    expect(of('counts').map((o) => o.id)).toEqual(expect.arrayContaining(['count-dd', 'count-join', 'count-cw', 'count-indent']));
    for (const op of of('counts')) expect(op.skills).toContain('count');
  });
  for (const op of of('counts'))
    familyProperty(op, 'counts', (f) => {
      expect(f.challenge.skills).toContain('count');
      // one counted command does the whole fix: the rest of the solution is navigation
      const counted = f.challenge.solution.match(/[1-9]\d*(dd|J|>>|<<)|[cd][1-9]\d*w/g) ?? [];
      expect(counted.length, f.challenge.id).toBe(1);
    });
});

describe('Act II: the dot after n and ; (Echo Cricket)', () => {
  it('repeats after a search and after a find', () => {
    const ids = of('dot').map((o) => o.id);
    expect(ids).toEqual(expect.arrayContaining(['dot-n-delete', 'dot-n-change', 'dot-f-space', 'dot-f-swap']));
    // the Act I j. repeats are part of the family too
    expect(OPS.filter((o) => o.family === 'dot' && o.level <= 5).length).toBeGreaterThanOrEqual(3);
  });
  for (const op of of('dot'))
    familyProperty(op, 'dot', (f) => {
      const c = f.challenge;
      expect(c.skills).toContain('.');
      const repeats = (c.solution.match(/n\.|;\./g) ?? []).length;
      expect(repeats, c.id).toBeGreaterThanOrEqual(1);
    });
});

describe('Act I j. chains have expert shortcuts', () => {
  it('a Visual block beats a long j. chain', () => {
    const end = OPS.find((o) => o.id === 'repeat-end')!;
    const bests = Array.from({ length: 80 }, (_, seed) => forgeOp(end, seed)?.challenge.best ?? '');
    expect(bests.filter((b) => b.includes('<C-v>')).length).toBeGreaterThanOrEqual(5);
  });
});
