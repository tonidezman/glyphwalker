import { describe, expect, it } from 'vitest';
import { SPRITES, SPRITE_COLORS } from '../src/gfx/spriteData';
import { THEMES } from '../src/gfx/tiles';
import { BUG_KINDS } from '../src/world/logic';
import { MAPS } from '../src/world/maps';
import { ACT2_MAPS } from '../src/world/maps-act2';

/** Every sprite pack, exactly as sprite() collects them. */
const PACKS = Object.entries(import.meta.glob<{ SPRITES?: Record<string, string[]> }>('../src/gfx/packs/*.ts', { eager: true }));
const ALL: Record<string, string[]> = Object.assign({}, SPRITES, ...PACKS.map(([, m]) => m.SPRITES ?? {}));

describe('sprite packs', () => {
  it('every pack exports SPRITES and never shadows another sprite', () => {
    const seen = new Set(Object.keys(SPRITES));
    for (const [file, m] of PACKS) {
      expect(m.SPRITES, file).toBeTruthy();
      for (const name of Object.keys(m.SPRITES ?? {})) {
        expect(seen.has(name), `${file}: ${name} is already drawn elsewhere`).toBe(false);
        seen.add(name);
      }
    }
  });

  it('every sprite is rectangular and uses known colours', () => {
    for (const [name, rows] of Object.entries(ALL)) {
      expect(rows.length, name).toBeGreaterThan(0);
      for (const r of rows) {
        expect(r.length, `${name} row "${r}"`).toBe(rows[0].length);
        for (const ch of r) expect(ch === '.' || ch in SPRITE_COLORS, `${name}: '${ch}'`).toBe(true);
      }
    }
  });

  it('every kind of bug has its sprite, 16 pixels square like the rest of the cast', () => {
    for (const kind of BUG_KINDS) {
      expect(ALL[kind], kind).toBeTruthy();
      expect([ALL[kind].length, ALL[kind][0].length], kind).toEqual([16, 16]);
    }
  });

  it('everything the world draws exists: people, seals, levers, gates, marks and the Hive\'s drones', () => {
    const used = new Set(['seal', 'lever', 'leverPulled', 'portcullis', 'portcullisUp', 'waymark', 'chest', 'chestOpen', 'shrine', 'sign', 'thorn', 'gate', 'drone', 'cradle', 'wax']);
    for (const def of Object.values(MAPS)) for (const m of Object.values(def.marks)) if (m.t === 'npc') used.add(m.sprite);
    for (const name of used) expect(ALL[name], name).toBeTruthy();
  });

  it('every land is painted with a theme that exists', () => {
    for (const def of Object.values(MAPS)) expect(THEMES[def.theme], `${def.id}: ${def.theme}`).toBeTruthy();
    for (const [id, t] of Object.entries(THEMES)) expect(t.id, id).toBe(id);
  });

  it("every land of Act II plays a track of its own, named for its theme", () => {
    const act2 = Object.values(ACT2_MAPS).map((def) => THEMES[def.theme]);
    for (const t of act2) expect(t.music, t.id).toBe(t.id);
    expect(new Set(act2.map((t) => t.music)).size).toBe(act2.length);
  });
});
