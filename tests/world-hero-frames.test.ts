import { describe, expect, it } from 'vitest';
import { SPRITES } from '../src/gfx/spriteData';
import { heroSprite } from '../src/world/heroFrame';

const step = (t: number) => ({ kind: 'step', t });

describe('hero walk frames', () => {
  it('every frame the hero can show exists', () => {
    for (const facing of ['up', 'down', 'left', 'right'] as const) {
      for (const motion of [null, step(0.2), step(0.8), { kind: 'leap', t: 0.9 }, { kind: 'bump', t: 0.5 }]) {
        for (const phase of [0, 1]) expect(SPRITES[heroSprite(facing, motion, phase)], `${facing} ${phase}`).toBeTruthy();
      }
    }
  });

  it('walking up or down lifts the left and right foot in turn, then plants it', () => {
    for (const facing of ['up', 'down'] as const) {
      const lifted = [heroSprite(facing, step(0.2), 1), heroSprite(facing, step(0.2), 0)];
      expect(new Set(lifted).size, facing).toBe(2);
      expect(lifted.every((n) => !n.endsWith('A'))).toBe(true);
      // the two lifted frames raise different feet: their leg rows differ
      const [a, b] = lifted.map((n) => SPRITES[n].slice(14).join('\n'));
      expect(a).not.toBe(b);
      expect(heroSprite(facing, step(0.8), 1)).toBe(facing === 'up' ? 'heroUpA' : 'heroDownA');
      expect(heroSprite(facing, null, 1)).toBe(facing === 'up' ? 'heroUpA' : 'heroDownA');
    }
  });

  it('walking sideways keeps its stride cycle', () => {
    expect(heroSprite('right', step(0.2), 1)).toBe('heroSideB');
    expect(heroSprite('left', step(0.8), 0)).toBe('heroSideA');
    expect(heroSprite('right', null, 1)).toBe('heroSideA');
  });
});
