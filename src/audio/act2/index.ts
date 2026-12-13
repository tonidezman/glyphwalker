import type { TrackDef } from '../score';
import { archive } from './archive';
import { archivist } from './archivist';
import { hive } from './hive';
import { lake } from './lake';
import { scriptorium } from './scriptorium';
import { shore } from './shore';
import { vale } from './vale';

/** Act II music: one track per land of the Scriptorium, and one for the Archivist. */
export type Act2MusicName = 'scriptorium' | 'shore' | 'vale' | 'lake' | 'hive' | 'archive' | 'archivist';

export const ACT2_TRACKS: Record<Act2MusicName, TrackDef> = {
  scriptorium,
  shore,
  vale,
  lake,
  hive,
  archive,
  archivist,
};
