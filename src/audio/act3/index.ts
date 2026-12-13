import type { TrackDef } from '../score';
import { glob } from './global';
import type { Act3MusicName } from './names';
import { normal } from './normal';
import { overwriter } from './overwriter';
import { range } from './range';
import { select } from './select';
import { substitute } from './substitute';
import { undertext } from './undertext';

/**
 * Act III's tracks. This module is the entry of their own chunk: only loadTrack (tracks.ts)
 * imports it, dynamically, so nothing in the game may import it statically.
 */
export const ACT3_TRACKS: Record<Act3MusicName, TrackDef> = {
  undertext,
  select,
  range,
  substitute,
  global: glob,
  normal,
  overwriter,
};
