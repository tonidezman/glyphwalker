import type { Pos } from '../vim';
import { BURROWS } from './courses/burrows';
import { CHANGELINGS } from './courses/changelings';
import { COMMAND_LINE } from './courses/command-line';
import { ECHO } from './courses/echo';
import { FOUNDRY } from './courses/foundry';
import { GLOB } from './courses/glob';
import { GREP } from './courses/grep';
import { HOME_ROW } from './courses/home-row';
import { LATTICE } from './courses/lattice';
import { LOOPS_AND_LEDGERS } from './courses/loops-ledgers';
import { OPERATORS } from './courses/operators';
import { REPEAT_YOURSELF } from './courses/repeat-yourself';
import { SHAPE_SHIFTERS } from './courses/shape-shifters';
import { TALLY } from './courses/tally';
import { TEXT_OBJECTS } from './courses/text-objects';
import { WORD_HOPS } from './courses/word-hops';

export interface Hole {
  id: string;
  name: string;
  /** What the hole is about, shown under the title. */
  blurb: string;
  start: string;
  target: string;
  cursor?: Pos;
  /** The par solution in Vim key notation: what a strong Vim user would naturally type. Par is its length. */
  solution: string;
  /** A straightforward beginner's route. The silver line sits halfway between it and par. */
  naive: string;
  /** A strictly shorter known route (usually an obscure trick). Only holes that store one award an ace. */
  best?: string;
  /** A nudge shown by :hint before the full solution. */
  hint: string;
}

export interface Course {
  id: string;
  name: string;
  /** One line on what the course teaches. */
  theme: string;
  holes: Hole[];
  /** The adventure's land this course follows (the Undertext's): reaching it there opens the course too. */
  region?: { map: string; name: string };
}

/**
 * Nine holes each. Course 1 is open; each later one opens when every hole of the one before is cleared.
 * Courses 8 to 11 follow Act II's wings and hold its shrine holes (the `sc-` ids); the last five follow the
 * Undertext's regions and hold Act III's (the `ut-` ids), and each of those also opens once its region is reached.
 */
export const COURSES: readonly Course[] = [
  HOME_ROW,
  WORD_HOPS,
  OPERATORS,
  TEXT_OBJECTS,
  REPEAT_YOURSELF,
  SHAPE_SHIFTERS,
  COMMAND_LINE,
  TALLY,
  ECHO,
  GREP,
  LOOPS_AND_LEDGERS,
  LATTICE,
  BURROWS,
  CHANGELINGS,
  GLOB,
  FOUNDRY,
];

/** The holes Act II's shrines play: the Scriptorium itself, then one per wing. */
export const SHRINE_HOLES = ['sc-hub', 'sc-tally', 'sc-echo', 'sc-grep', 'sc-hive', 'sc-archive'] as const;

/** The holes Act III's shrines play: the Undertext's hub, then one per region (selection, ranges, substitution, :global, :normal). */
export const UNDERTEXT_SHRINE_HOLES = ['ut-hub', 'ut-select', 'ut-range', 'ut-sub', 'ut-global', 'ut-norm'] as const;

export const HOLES: Hole[] = COURSES.flatMap((c) => c.holes);

export const holeById = (id: string) => HOLES.find((h) => h.id === id)!;

/** Index of the course a hole belongs to (-1 if none). */
export const courseIndexOf = (id: string) => COURSES.findIndex((c) => c.holes.some((h) => h.id === id));

export { MEDAL_LABEL, type Medal } from './medals';
