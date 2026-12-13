import type { Dir } from '../core/save';

/** The part of the hero's current animation that decides the walk frame. */
export interface HeroMotion {
  kind: string;
  /** Progress through the animation, 0 to 1. */
  t: number;
}

/**
 * The sprite to draw for the hero.
 *
 * Facing up or down, a step lifts a foot for the first half and plants it for the second, and the lifted foot
 * alternates from step to step (frames B and C), so both legs walk. A leap keeps the foot lifted the whole way.
 * Facing sideways the stride frame (B) alternates with the standing frame (A), one per step.
 */
export function heroSprite(facing: Dir, motion: HeroMotion | null, walkPhase: number): string {
  const walking = motion !== null && (motion.kind === 'step' || motion.kind === 'leap');
  if (facing === 'left' || facing === 'right') return `heroSide${walking && walkPhase ? 'B' : 'A'}`;
  const base = facing === 'up' ? 'heroUp' : 'heroDown';
  if (!walking) return `${base}A`;
  const lifted = motion.kind === 'leap' || motion.t < 0.55;
  return `${base}${lifted ? (walkPhase ? 'B' : 'C') : 'A'}`;
}
