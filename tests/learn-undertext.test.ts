/**
 * Act III in Practice: the skills the Undertext teaches, region by region. Every one is a real taxonomy skill
 * with drills the engine replays, the placement trial reaches and places every one of them, and the skill tree
 * says which family teaches it.
 */
import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../src/battle/challenges';
import { primedVim, skillDrill } from '../src/learn/drills';
import { beltFamilies, nextProbe, placedSkills, type Attempt } from '../src/learn/placement';
import { skillsOf } from '../src/learn/parse';
import { BELTS, skillById, SKILLS } from '../src/learn/skills';
import { UNDERTEXT, UNDERTEXT_SKILLS, undertextRegionOf } from '../src/learn/undertext';
import { drillable, itemFor } from '../src/modes/practice/deck';
import { treeHtml } from '../src/modes/practice/tree';
import { parseKeys, Vim } from '../src/vim';

const SEEDS = Array.from({ length: 12 }, (_, i) => i * 104_729 + 7);

describe('the Undertext in the taxonomy', () => {
  it('names the five regions by their families, with real skills', () => {
    expect(UNDERTEXT.map((r) => r.kind)).toEqual(['spider', 'mole', 'shifter', 'toad', 'automaton']);
    for (const r of UNDERTEXT) {
      expect(r.foes, r.kind).toBe(`${ENEMIES[r.kind].name}s`);
      expect(r.skills.length, r.kind).toBeGreaterThan(1);
      for (const id of r.skills) expect(skillById(id), `${r.kind} ${id}`).toBeDefined();
    }
    expect(new Set(UNDERTEXT_SKILLS).size).toBe(UNDERTEXT_SKILLS.length);
    expect(undertextRegionOf('ex.global')?.kind).toBe('toad');
    expect(undertextRegionOf('mo.hjkl')).toBeUndefined();
  });

  it('covers what Act III teaches: selections, ranges and moves, substitution and its flags, :global, :normal', () => {
    // one example per subject, read by the key-log parser: each lands on a skill of the right region
    const examples: [string, string][] = [
      ['spider', '<C-v>jjI# <Esc>'],
      ['spider', 'vjogvU'],
      ['mole', ':3,5d<CR>'],
      ['mole', ':.,+2t$<CR>'],
      ['mole', ":'a,'bm0<CR>"],
      ['shifter', ':%s/\\<\\(\\w\\+\\) \\(\\w\\+\\)\\>/\\2 \\1/g<CR>'],
      ['shifter', ':s/a/b/gi<CR>'],
      ['shifter', 'g&'],
      ['toad', ':v/x/d<CR>'],
      ['toad', ':g/x/t$<CR>'],
      ['automaton', ':%norm @q<CR>'],
      ['automaton', '5@q'],
    ];
    for (const [kind, keys] of examples) {
      const region = UNDERTEXT.find((r) => r.kind === kind)!;
      expect(skillsOf(keys).some((id) => region.skills.includes(id)), `${kind} ${keys}: ${skillsOf(keys)}`).toBe(true);
    }
  });
});

describe('Undertext drills', () => {
  for (const id of UNDERTEXT_SKILLS)
    it(`${id} has drills that replay through the engine and use it`, () => {
      expect(skillById(id)!.drills?.length ?? 0).toBeGreaterThan(0);
      expect(drillable(id)).toBe(true);
      let made = 0;
      for (const seed of SEEDS) {
        const d = skillDrill(id, seed);
        if (!d) continue;
        made++;
        const c = d.challenge;
        const v = d.prime ? primedVim(d.prime) : new Vim({ text: c.text, cursor: c.cursor });
        for (const k of parseKeys(c.solution)) expect(v.feed(k).bell, `${id} ${c.solution} at ${k}`).toBe(false);
        if (c.kind === 'edit') expect(v.getText(), `${id} ${c.solution}`).toBe(c.target);
        else expect(v.cursor).toEqual(c.goal);
        expect(skillsOf(c.solution)).toContain(id);
      }
      expect(made, id).toBeGreaterThanOrEqual(SEEDS.length - 2);
      // Practice always has something to deal for it
      expect(itemFor(id, SEEDS[0])).not.toBeNull();
    });

  it('the new substitute flags drill varies the flag it teaches', () => {
    const solutions = new Set(SEEDS.map((seed) => skillDrill('ex.sub-flags', seed)?.challenge.solution.replace(/\/[^/]*\/[^/]*\//, '/…/…/')));
    expect(solutions.size).toBeGreaterThanOrEqual(3);
  });
});

/** Two passes in every belt below `belt`, so the trial is testing `belt`. */
function passedBelow(belt: number): Attempt[] {
  const out: Attempt[] = [];
  for (let b = 1; b < belt; b++) {
    for (let seed = 0; out.filter((a) => a.belt === b).length < 2; seed++) {
      const p = nextProbe(out, drillable, seed)!;
      expect(p.belt).toBe(b);
      out.push({ ...p, passed: true });
    }
  }
  return out;
}

describe('placement and the Undertext', () => {
  const belts = [...new Set(UNDERTEXT_SKILLS.map((id) => skillById(id)!.belt))].sort((a, b) => a - b);

  it('climbs into every belt the Undertext teaches in', () => {
    expect(belts).toEqual([5, 7, 8]);
    for (const b of belts) expect(beltFamilies(b, drillable).length, BELTS[b - 1].name).toBeGreaterThan(0);
  });

  it('places every Undertext skill for a player who passes those belts', () => {
    const attempts: Attempt[] = [];
    for (let seed = 1; seed < 100; seed++) {
      const p = nextProbe(attempts, drillable, seed);
      if (!p) break;
      attempts.push({ ...p, passed: true });
    }
    const placed = new Set(placedSkills(attempts));
    for (const id of UNDERTEXT_SKILLS) expect(placed.has(id), id).toBe(true);
  });

  it('can set a challenge from every Undertext region', () => {
    const probed = new Set<string>();
    for (const b of belts) {
      const base = passedBelow(b);
      for (let seed = 0; seed < 64; seed++) {
        const first = nextProbe(base, drillable, seed)!;
        expect(first.belt).toBe(b);
        probed.add(first.skill);
        const second = nextProbe([...base, { ...first, passed: false }], drillable, seed * 7 + 1);
        if (second) probed.add(second.skill);
      }
    }
    for (const r of UNDERTEXT) expect(r.skills.some((id) => probed.has(id)), r.kind).toBe(true);
  });
});

describe('the skill tree', () => {
  const card = (id: string) =>
    treeHtml({ sel: SKILLS.findIndex((s) => s.id === id), ledger: { skills: {} }, now: Date.UTC(2026, 11, 12), due: new Set(), drillable, note: '' });

  it('names the family that teaches an Undertext skill, and nothing for the others', () => {
    expect(card('ex.global')).toContain('Undertext · Glob Toads');
    expect(card('vis.block')).toContain('Undertext · Lattice Spiders');
    expect(card('mo.hjkl')).not.toContain('Undertext');
  });
});
