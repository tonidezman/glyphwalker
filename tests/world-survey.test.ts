import { describe, expect, it } from 'vitest';
import { freshMaps } from '../src/world/explore';
import { MAPS } from '../src/world/maps';
import { pageOf, PLACES, readFlag, secretTally, survey, visitFlag, type SurveySave } from '../src/world/survey';

const fresh = (): SurveySave => ({ flags: [], chests: [], bugs: [] });
const none = () => false;

describe('the world map (:map, :ls)', () => {
  it('places every region in its own cell, next to every region an exit leads to (the stairs down join two pages)', () => {
    const cells = Object.keys(MAPS).map((id) => PLACES[id]);
    expect(cells.every(Boolean)).toBe(true);
    expect(new Set(cells.map(String)).size).toBe(cells.length);
    for (const r of survey(fresh(), 'hamlet', none)) {
      for (const id of r.links) {
        if (pageOf(id) !== pageOf(r.id)) {
          expect([r.id, id].sort(), 'only the stairs join the Buffer and the Undertext').toEqual(['scriptorium', 'undertext']);
          continue;
        }
        const [c, row] = PLACES[id];
        expect(Math.max(Math.abs(c - r.at[0]), Math.abs(row - r.at[1])), `${r.id} to ${id}`).toBe(1);
      }
    }
  });

  it('a new adventure has seen only where the hero stands; the rest are question marks', () => {
    const regions = survey(fresh(), 'hamlet', none);
    expect(regions.map((r) => r.id)).toEqual(Object.keys(MAPS));
    expect(regions.filter((r) => r.visited).map((r) => r.id)).toEqual(['hamlet']);
    expect(regions.filter((r) => r.here).map((r) => r.id)).toEqual(['hamlet']);
    expect(regions.find((r) => r.id === 'hive')).toMatchObject({ act: 2, visited: false });
    expect(regions.find((r) => r.id === 'core')).toMatchObject({ act: 3, visited: false });
  });

  it('counts what each region holds, straight from its map', () => {
    const maps = freshMaps();
    for (const r of survey(fresh(), 'hamlet', none)) {
      const ents = maps[r.id].ents;
      const secret = ents.filter((e) => (e.def.t === 'chest' || e.def.t === 'sign') && e.def.secret);
      expect(r.secrets, r.id).toEqual({ found: 0, total: secret.length });
      expect(r.chests.total, r.id).toBe(ents.filter((e) => e.def.t === 'chest').length - secret.filter((e) => e.def.t === 'chest').length);
      expect(r.wardens.total, r.id).toBe(ents.filter((e) => e.def.t === 'bug' && e.def.warden).length);
      expect(r.shrines.total, r.id).toBe(ents.filter((e) => e.def.t === 'shrine').length);
      expect(r.secrets.total, `${r.id} hides at least two secrets`).toBeGreaterThanOrEqual(2);
    }
  });

  it('fills in as the hero goes: visits, chests, secrets found (opened or read), wardens beaten, shrines cleared', () => {
    const s: SurveySave = {
      flags: [visitFlag('hive'), readFlag('hive.L'), readFlag('hive.Y'), 'read:not-a-secret'],
      chests: ['hive.c', 'hive.q'],
      bugs: ['hive.Z', 'hive.r'],
    };
    const hive = survey(s, 'scriptorium', (hole) => hole === 'sc-hive').find((r) => r.id === 'hive')!;
    expect(hive).toMatchObject({
      visited: true,
      here: false,
      chests: { found: 1, total: 1 },
      secrets: { found: 3, total: 4 },
      wardens: { found: 1, total: 1 },
      shrines: { found: 1, total: 1 },
    });
    expect(survey(s, 'scriptorium', none).find((r) => r.id === 'scriptorium')).toMatchObject({ visited: true, here: true });
  });

  it('the grimoire counts every secret in the land', () => {
    const all = Object.keys(MAPS).flatMap((id) => survey(fresh(), id, none).filter((r) => r.id === id));
    const total = all.reduce((n, r) => n + r.secrets.total, 0);
    expect(secretTally(fresh())).toEqual({ found: 0, total });
    expect(secretTally({ flags: [readFlag('hamlet.L')], chests: ['hamlet.q', 'hamlet.c'], bugs: [] })).toEqual({ found: 2, total });
  });
});
