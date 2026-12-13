/**
 * The Undertext (Act III) in the skill taxonomy: the skills each of its regions teaches, named by the enemy
 * family that guards the region. Practice marks these skills on their cards, and the achievements read them.
 * The skills sit in the belts whose themes they share (Blue Selection, Brown Command Line, Red Automation).
 */
import type { BugKind } from '../world/logic';

export interface UndertextRegion {
  /** The enemy family of the region. */
  kind: BugKind;
  /** The family's name as the battles give it, plural (checked against ENEMIES by the tests). */
  foes: string;
  /** What the region teaches, in a word or two. */
  subject: string;
  skills: readonly string[];
}

export const UNDERTEXT: readonly UndertextRegion[] = [
  { kind: 'spider', foes: 'Lattice Spiders', subject: 'selection', skills: ['vis.char', 'vis.line', 'vis.block', 'vis.other-end', 'vis.reselect', 'vis.ops'] },
  { kind: 'mole', foes: 'Range Moles', subject: 'ranges', skills: ['ex.range', 'ex.lines', 'ex.move-copy', 'ex.address', 'vis.ex'] },
  { kind: 'shifter', foes: 'Glyph Shifters', subject: 'substitution', skills: ['ex.sub', 'se.regex-core', 'se.regex-word', 'se.regex-group', 'ex.sub-special', 'ex.sub-flags', 'ex.sub-repeat'] },
  { kind: 'toad', foes: 'Glob Toads', subject: ':global', skills: ['ex.global', 'ex.global-cmd'] },
  { kind: 'automaton', foes: 'Norm Automatons', subject: ':normal', skills: ['ex.normal', 'mac.parallel', 'mac.repeat', 'dot.count'] },
];

/** Every skill the Undertext teaches, region by region. */
export const UNDERTEXT_SKILLS: readonly string[] = UNDERTEXT.flatMap((r) => r.skills);

/** The Undertext region that teaches a skill, if one does. */
export const undertextRegionOf = (id: string): UndertextRegion | undefined => UNDERTEXT.find((r) => r.skills.includes(id));
