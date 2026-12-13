import { dupLetter, flipCase, missingLetter, strayChar, transpose, wrongLetter } from './chars';
import { COUNT_OPS } from './counts';
import { DOT_OPS } from './dots';
import { GLOBAL_OPS } from './global';
import { extraLine, joinedLines, missingEnd, missingLine, splitLine, swapLines, trailingJunk } from './lines';
import { MACRO_OPS } from './macros';
import { NORM_OPS } from './norm';
import { emptyArgs, wrongArgs, wrongNumber, wrongString } from './objects';
import { RANGE_OPS } from './ranges';
import { REGISTER_OPS } from './registers';
import { repeatAddPrefix, repeatEnd, repeatPrefix, repeatWord } from './repeats';
import { SEARCH_OPS } from './search';
import { SELECT_OPS } from './select';
import { SUBST_OPS } from './subst';
import type { FaultOp } from './types';
import { copyWord, extraWord, flipWord, lowerWord, missingWord, strayWord, upperWord, wrongWord } from './words';

export type { Fault, FaultOp, Family, Level, Plan, Repair } from './types';

/**
 * Every fault operator, by the level that teaches its fix:
 * 1 x r ~ i a A o O, 2 dw dd D J and the dot, 3 text objects, xp ddp, 4 case operators, Ctrl-A, r<CR>, 5 :s, yank and put, I with the dot;
 * Act II families: 6 counted commands, 7 the dot after n and ;, 8 search across long files, 9 macros, 10 registers;
 * Act III families: 11 Visual and block selections, 12 :d :m :t ranges, 13 :s patterns, 14 :global, 15 :normal.
 */
export const OPS: readonly FaultOp[] = [
  dupLetter, strayChar, wrongLetter, flipCase, missingLetter, missingEnd, missingWord, missingLine,
  extraWord, extraLine, trailingJunk, splitLine, repeatEnd, repeatPrefix,
  transpose, swapLines, wrongWord, strayWord, wrongString, emptyArgs, wrongArgs,
  flipWord, upperWord, lowerWord, wrongNumber, joinedLines,
  repeatWord, copyWord, repeatAddPrefix,
  ...COUNT_OPS, ...DOT_OPS, ...SEARCH_OPS, ...MACRO_OPS, ...REGISTER_OPS,
  ...SELECT_OPS, ...RANGE_OPS, ...SUBST_OPS, ...GLOBAL_OPS, ...NORM_OPS,
];

export const opById = (id: string): FaultOp | undefined => OPS.find((op) => op.id === id);
