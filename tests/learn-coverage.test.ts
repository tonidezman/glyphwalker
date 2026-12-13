import { describe, expect, it } from 'vitest';
import { OPS } from '../src/forge/ops';
import { HOLES } from '../src/golf/holes';
import { battleBank, COVER_SOURCES, coverageTable, coverOf, sourcesOf, uncovered } from '../src/learn/coverage';
import { skillsOf, skillsOfTag } from '../src/learn/parse';
import { SKILLS } from '../src/learn/skills';
import { parseKeys, Vim } from '../src/vim';

describe('the coverage table', () => {
  const table = coverageTable();

  it('has a row for every skill, in taxonomy order', () => {
    expect([...table.keys()]).toEqual(SKILLS.map((s) => s.id));
    for (const row of table.values()) expect(Object.keys(row).sort()).toEqual([...COVER_SOURCES].sort());
  });

  it('counts golf holes whose par solution uses the skill', () => {
    for (const id of ['op.delete', 'to.word', 'dot.repeat', 'ex.sub', 'mo.find'])
      expect(coverOf(id).golf, id).toBe(HOLES.filter((h) => skillsOf(h.solution).includes(id)).length);
  });

  it('counts banked battle rounds by solution and by tag', () => {
    const bank = battleBank();
    expect(bank.length).toBeGreaterThan(50);
    for (const id of ['op.x', 'mac.record', 'reg.named', 'ex.sub']) {
      const n = bank.filter((b) => skillsOf(b.solution).includes(id) || (b.skills ?? []).flatMap(skillsOfTag).includes(id)).length;
      expect(coverOf(id).battle, id).toBe(n);
    }
  });

  it('counts the Forge operators and the drill recipes for a skill', () => {
    expect(coverOf('op.x').forge).toBe(OPS.filter((op) => op.skills.flatMap(skillsOfTag).includes('op.x')).length);
    for (const s of SKILLS) expect(coverOf(s.id).drill).toBe(s.drills?.length ?? 0);
  });

  it('counts only material that replays: every banked solution reaches its target', () => {
    // a spot check of what the table counts (the full replays live in the content and golf suites)
    for (const h of HOLES.slice(0, 12)) {
      const v = new Vim({ text: h.start, cursor: h.cursor ?? { row: 0, col: 0 } });
      for (const k of parseKeys(h.solution)) v.feed(k);
      expect(v.getText(), h.id).toBe(h.target);
    }
  });

  it('leaves no skill unpractised', () => {
    expect(uncovered()).toEqual([]);
    expect(sourcesOf('un.undo')).toContain('drill');
    expect(sourcesOf('op.delete').length).toBeGreaterThanOrEqual(3);
    expect(coverOf('no.such')).toEqual({ battle: 0, golf: 0, forge: 0, drill: 0 });
  });
});
