/*
 * The Act II families that need room (search across long files, macros, registers): 320 seeds per operator
 * forge challenges whose teaching solution and best replay through the engine, in the family's shape.
 * (The same property as tests/forge-families.test.ts, kept apart so the two halves run in parallel.)
 */
import { describe, expect, it } from 'vitest';
import type { Challenge } from '../src/battle/challenges';
import { forgeOp, problems } from '../src/forge/forge';
import { forgeId } from '../src/forge/ids';
import { OPS, type FaultOp } from '../src/forge/ops';
import { FAR } from '../src/forge/ops/search';
import { diffSpan } from '../src/forge/text';
import { parseKeys } from '../src/vim';

const SEEDS = 320;
/** 320 forges take about 5 s for the slowest operators on a busy machine: past vitest's default 5 s timeout. */
const TIMEOUT_MS = 30_000;

function property(op: FaultOp, shape: RegExp, check: (c: Challenge) => void) {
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
    expect(made).toBeGreaterThanOrEqual(SEEDS * 0.95);
  }, TIMEOUT_MS);
}

const rowOf = (text: string, offset: number) => text.slice(0, offset).split('\n').length - 1;

describe('Act II: search across long files (Grep Eel)', () => {
  it('has operators for typos, words and lines', () => {
    expect(OPS.filter((o) => o.family === 'search').map((o) => o.id)).toEqual(['seek-typo', 'seek-word', 'seek-line']);
  });
  for (const op of OPS.filter((o) => o.family === 'search'))
    property(op, /^[/?].+?<CR>/, (c) => {
      expect(c.text.split('\n').length, c.id).toBeGreaterThanOrEqual(20);
      // the fault sits far from the start: walking there is the slow way
      const changed = rowOf(c.text, diffSpan(c.text, c.target!).start);
      expect(Math.abs(changed - c.cursor.row), c.id).toBeGreaterThanOrEqual(FAR - 1);
      expect(c.skills!.some((k) => k === '/' || k === '?'), c.id).toBe(true);
    });
});

describe('Act II: macros (Loop Wasp)', () => {
  for (const op of OPS.filter((o) => o.family === 'macro'))
    property(op, /^qa.+q([2-9]|1[01])@a$/, (c) => {
      expect(c.skills).toEqual(expect.arrayContaining(['q', '@']));
      expect(c.text.split('\n').length, c.id).toBeGreaterThanOrEqual(12);
      // recording fixes one line, the count replays it on the rest: 6-12 lines, or a run of 4-12 numbers
      const runs = Number(/(\d+)@a$/.exec(c.solution)![1]);
      const changed = c.target!.split('\n').filter((l, i, all) => all.length === c.text.split('\n').length && l !== c.text.split('\n')[i]).length;
      if (op.id === 'macro-wrap') expect(changed, c.id).toBe(runs + 1);
    });

  it('macro-wrap covers at least six templates', () => {
    const wrap = OPS.find((o) => o.id === 'macro-wrap')!;
    const bodies = new Set<string>();
    for (let seed = 0; seed < 300; seed++) {
      const m = /^qa(.+)jq\d+@a$/.exec(forgeOp(wrap, seed)?.challenge.solution ?? '');
      // one shape per template: quotes and keywords vary, the keys around them do not
      if (m) bodies.add(m[1].replace(/["']/g, 'Q').replace(/^I\w+([ (])/, 'IW$1'));
    }
    expect(bodies.size).toBeGreaterThanOrEqual(6);
  });
});

describe('Act II: registers (Cipher Owl)', () => {
  for (const op of OPS.filter((o) => o.family === 'register'))
    property(op, /"0p|"a(dd|P|p)/, (c) => {
      expect(c.skills!.some((k) => k === '"0' || k === '"a'), c.id).toBe(true);
      if (op.id === 'reg-gather') expect(c.solution, c.id).toMatch(/^\/\^[\w#]+<CR>"add(n"Add)+(gg"aP|\d+G"ap|G"ap)$/);
      else expect(c.solution, c.id).toMatch(/(yiw|yy).*(viwp|Vp).*(viw|V)"0p$/);
    });
});
