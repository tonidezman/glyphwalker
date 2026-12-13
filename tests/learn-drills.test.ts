import { describe, expect, it } from 'vitest';
import type { Challenge } from '../src/battle/challenges';
import { exampleDrill, fillRecipe, hasPlainDrills, primedVim, PRIME, skillDrill, type Drill } from '../src/learn/drills';
import { skillsOf } from '../src/learn/parse';
import { SKILLS } from '../src/learn/skills';
import { parseKeys, Vim } from '../src/vim';

const SEEDS = Array.from({ length: 10 }, (_, i) => i * 7919 + 1);
/** A recursive macro runs until a motion fails, and the failure rings the bell. */
const RINGS = new Set(['mac.recursive']);

/**
 * Replay a drill's solution from its start, primed the way its recipe says: it must ring no bell (unless the
 * skill rings on purpose) and end in Normal mode on the goal.
 */
function verify(d: Drill, ring = false): string | null {
  const c: Challenge = d.challenge;
  const v = d.prime ? primedVim(d.prime) : new Vim({ text: c.text, cursor: c.cursor });
  if (v.getText() !== c.text || v.cursor.row !== c.cursor.row || v.cursor.col !== c.cursor.col) return 'primed start differs from the challenge';
  if (v.keyCount !== 0) return 'primed keys still counted';
  for (const k of parseKeys(c.solution)) if (v.feed(k).bell && !ring) return `bell at ${k}`;
  if (v.mode !== 'normal') return `ends in ${v.mode}`;
  if (c.kind === 'edit') return v.getText() === c.target && c.target !== c.text ? null : 'wrong text';
  return v.cursor.row === c.goal!.row && v.cursor.col === c.goal!.col ? null : 'wrong cell';
}

describe('example drills', () => {
  const drillable = SKILLS.filter((s) => s.drills?.length);

  it('cover the whole taxonomy', () => {
    expect(drillable.length).toBe(SKILLS.length);
  });

  for (const s of drillable)
    it(`${s.id}: every drill replays and uses the skill`, () => {
      const made = SEEDS.map((seed) => skillDrill(s.id, seed)).filter((d): d is Drill => d !== null);
      expect(made.length, `${s.id} made ${made.length} of ${SEEDS.length}`).toBeGreaterThanOrEqual(SEEDS.length - 2);
      for (const d of made) {
        const c = d.challenge;
        expect(verify(d, RINGS.has(s.id)), `${s.id} ${d.prime ? `${d.prime.keys} » ` : ''}${c.solution} on ${JSON.stringify(c.text)}`).toBeNull();
        expect(skillsOf(c.solution)).toContain(s.id);
        expect(c.skills).toEqual([s.id]);
      }
    });

  it('are deterministic', () => {
    for (const id of ['op.delete', 'mo.word', 'mac.record', 'ex.sub', 'un.undo', 'mk.last-insert'])
      for (const seed of SEEDS) expect(skillDrill(id, seed)).toEqual(skillDrill(id, seed));
  });

  it('vary with the seed', () => {
    const texts = new Set(SEEDS.map((seed) => JSON.stringify(exampleDrill('op.delete', seed))));
    expect(texts.size).toBeGreaterThan(5);
  });

  it('give only plain drills to callers that cannot prime a buffer', () => {
    expect(hasPlainDrills('op.delete')).toBe(true);
    for (const id of ['un.undo', 'un.redo', 'un.chunks', 'mk.last-insert']) {
      expect(hasPlainDrills(id)).toBe(false);
      expect(exampleDrill(id, 1)).toBeNull();
      expect(skillDrill(id, 1)?.prime).toBeDefined();
    }
    for (const seed of SEEDS) {
      const c = exampleDrill('in.erase', seed);
      if (c) expect(verify({ challenge: c })).toBeNull();
    }
    expect(exampleDrill('no.such', 1)).toBeNull();
    expect(skillDrill('no.such', 1)).toBeNull();
  });

  it('prime the buffer with history the solution relies on', () => {
    const d = skillDrill('un.undo', 3)!;
    expect(d.challenge.solution).toBe('u');
    // without the primed history the same keys do nothing
    const bare = new Vim({ text: d.challenge.text, cursor: d.challenge.cursor });
    bare.feed('u');
    expect(bare.getText()).toBe(d.challenge.text);
    expect(verify(d)).toBeNull();
  });

  it('keep the primer out of the solution and out of the key count', () => {
    for (const s of SKILLS) for (const r of s.drills ?? []) expect(r.split(PRIME).length, r).toBeLessThanOrEqual(2);
    const v = primedVim({ text: 'one two', cursor: { row: 0, col: 0 }, keys: 'dw' });
    expect(v.getText()).toBe('two');
    expect(v.keyCount).toBe(0);
    v.feed('u');
    expect(v.keyCount).toBe(1);
    expect(v.getText()).toBe('one two');
  });

  it('fill placeholders from the buffer around the cursor', () => {
    const r = () => 0;
    const lines = ['say("hi");', 'the moss grows'];
    expect(fillRecipe('f‹c›', lines, { row: 0, col: 0 }, r)).toBe('fy');
    expect(fillRecipe('/‹w›<CR>', lines, { row: 0, col: 0 }, r)).toBe('/the<CR>');
    expect(fillRecipe(':s/‹lw›/‹t›/<CR>', lines, { row: 0, col: 0 }, r)).toBe(':s/say/moss/<CR>');
    expect(fillRecipe('F‹b›', lines, { row: 0, col: 0 }, r)).toBeNull();
  });
});
