/**
 * ForgeRequest.motions: an adventure's battle forges its rounds for a hero who has found only some world motions.
 * The teaching solution (par, ghost demo, hints) types none the request refuses; the best line is not limited.
 */
import { describe, expect, it } from 'vitest';
import { forgeChallenge, type ForgeRequest } from '../src/forge';
import { forge } from '../src/forge/forge';
import { motionsOf } from '../src/forge/nav';

const refused = (req: Omit<ForgeRequest, 'seed'>, seed: number): string[] | null => {
  const c = forgeChallenge({ ...req, seed });
  return c && (motionsOf(c.text, c.cursor, c.solution) ?? ['(bell)']).filter((m) => !req.motions!(m)).map((m) => `${c.id} ${c.solution}: ${m}`);
};

describe('a teaching route keeps to the motions the request allows', () => {
  const cases: [string, Omit<ForgeRequest, 'seed'>][] = [
    ['level 1 without the Line Dash', { level: 1, motions: (m) => m !== '0' && m !== '$' && m !== '^' }],
    ['level 1 without the Line Dash, under the sideways seal', { level: 1, deny: ['h', 'l'], motions: (m) => m !== '0' && m !== '$' && m !== '^' }],
    ['level 2 without the Top & Bottom rune or the Seeker\'s Eye', { level: 2, motions: (m) => !['gg', 'G', 'f', 't', 'F', 'T'].includes(m) }],
    ['level 3 without the Seeker\'s Eye, under the stone seal', { level: 3, deny: ['x', 'X'], motions: (m) => !['f', 't', 'F', 'T'].includes(m) }],
    ['the dot family without stanzas', { level: 7, families: ['dot'], motions: (m) => m !== '{' && m !== '}' }],
  ];
  for (const [what, req] of cases)
    it(what, () => {
      let dealt = 0;
      const bad: string[] = [];
      for (let seed = 1; seed <= 80; seed++) {
        const r = refused(req, seed);
        if (r === null) continue;
        dealt++;
        bad.push(...r);
      }
      expect(bad).toEqual([]);
      // the forge routes around a missing motion rather than giving up
      expect(dealt).toBeGreaterThanOrEqual(76);
    });

  it('a walk around a missing rune never makes an early round longer: 6 command keys at level 1, 10 at level 2', () => {
    const noDash = (m: string) => m !== '0' && m !== '$' && m !== '^';
    const noEdges = (m: string) => !['gg', 'G', 'f', 't', 'F', 'T'].includes(m);
    for (const [level, motions, cap] of [[1, noDash, 6], [2, noEdges, 10]] as const)
      for (let seed = 1; seed <= 300; seed++) {
        const f = forge({ seed, level, motions });
        if (f) expect(f.commands.length, `${f.challenge.id} ${f.challenge.solution}`).toBeLessThanOrEqual(cap);
      }
  });

  it('a self-routed family whose route needs a refused motion deals nothing rather than teach it', () => {
    for (let seed = 1; seed <= 20; seed++) expect(refused({ level: 8, families: ['search'], motions: (m) => !'/?nN*#'.includes(m) }, seed) ?? []).toEqual([]);
  });

  it('a request that allows every motion forges exactly what a request without the option does', () => {
    for (const level of [1, 2, 3, 6, 7, 9, 10, 12, 13] as const)
      for (let seed = 1; seed <= 12; seed++) expect(forgeChallenge({ seed, level, motions: () => true }), `${level}/${seed}`).toEqual(forgeChallenge({ seed, level }));
  });
});
