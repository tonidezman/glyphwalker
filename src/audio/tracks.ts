import { ACT2_TRACKS, type Act2MusicName } from './act2';
import { ACT3_MUSIC, type Act3MusicName } from './act3/names';
import { arp, bars, bounce, dr, drive, drums, eighths, hold, oom, plucks, pump, stabs, walk } from './patterns';
import type { TrackDef } from './score';

/* Track data for the step sequencer: score.ts describes the notation, patterns.ts the shorthand. */

export { compileTrack, parseDrums, parseMelodic, STEPS_PER_BAR, validateTrack } from './score';
export type { CompiledTrack, NoteEvent, SectionDef, StepEvents, TrackDef, VoiceCfg } from './score';
export { ACT3_MUSIC, type Act3MusicName } from './act3/names';

/** Tracks that load with the game: Acts I and II. */
export type EagerMusicName =
  | 'title' | 'hamlet' | 'forest' | 'mire' | 'peaks' | 'battle' | 'boss' | 'golf' | 'ending'
  | Act2MusicName;

/** Every track. Act III's live in their own chunk until one of them is first asked for. */
export type MusicName = EagerMusicName | Act3MusicName;

const late: Partial<Record<Act3MusicName, TrackDef>> = {};
let act3: Promise<void> | null = null;

function isLate(name: MusicName): name is Act3MusicName {
  return (ACT3_MUSIC as readonly string[]).includes(name);
}

/** A track's data if it is here yet (Acts I and II always are; Act III's once loaded). */
export function trackDef(name: MusicName): TrackDef | undefined {
  return isLate(name) ? late[name] : TRACKS[name];
}

/** A track's data, fetching Act III's chunk the first time any of its tracks is asked for. */
export function loadTrack(name: MusicName): Promise<TrackDef> {
  if (!isLate(name)) return Promise.resolve(TRACKS[name]);
  act3 ??= import('./act3').then(
    (m) => void Object.assign(late, m.ACT3_TRACKS),
    (e: unknown) => {
      act3 = null; // a failed fetch is tried again the next time
      throw e;
    },
  );
  return act3.then(() => late[name]!);
}

// ---------------------------------------------------------------------------
// Act I tracks — all original compositions (Act II's live in act2/, Act III's in act3/)
// ---------------------------------------------------------------------------

export const TRACKS: Record<EagerMusicName, TrackDef> = {
  // D major, 92 bpm — wistful, inviting; rising-sixth hook.
  title: {
    bpm: 92,
    lead: { duty: 25, vol: 0.5, gate: 0.92, vib: 7, echo: 0.4, detune: 6 },
    harm: { duty: 50, vol: 0.15, gate: 0.7, echo: 0.3 },
    bass: { vol: 0.55, gate: 0.9 },
    drumVol: 0.28,
    echoFeedback: 0.36,
    order: ['A', 'B'],
    sections: {
      A: {
        lead: bars(
          'F#5:4 A5:2 D6:6 C#6:2 A5:2',
          'B5:4 A5:2 E5:6 -:4',
          'D5:4 F#5:2 B5:6 A5:2 F#5:2',
          'G5:4 F#5:2 D5:6 -:4',
          'F#5:4 A5:2 D6:6 E6:2 F#6:2',
          'E6:4 C#6:2 A5:6 B5:2 C#6:2',
          'D6:6 B5:2 G5:4 A5:2 B5:2',
          'A5:8 -:4 E5:2 A5:2',
        ),
        harm: bars(
          arp('D4 F#4 A4 F#4', 2),
          arp('C#4 E4 A4 E4', 2),
          arp('B3 D4 F#4 D4', 2),
          arp('B3 D4 G4 D4', 2),
          arp('D4 F#4 A4 F#4', 2),
          arp('C#4 E4 A4 E4', 2),
          arp('B3 D4 G4 D4', 2),
          arp('C#4 E4 A4 E4', 2),
        ),
        bass: bars(
          walk('D2', 'A2'),
          walk('C#3', 'A2'),
          walk('B2', 'F#2'),
          walk('G2', 'D3'),
          walk('D2', 'A2'),
          walk('A2', 'E2'),
          walk('G2', 'D3'),
          walk('A2', 'E2'),
        ),
        drums: dr('k---h-h-k-k-h-h-', 8),
      },
      B: {
        lead: bars(
          'G5:2 B5:2 E6:4 D6:2 B5:2 G5:4',
          'A5:2 C#6:2 E6:4 C#6:2 A5:2 E5:4',
          'F#5:2 A5:2 C#6:4 B5:2 A5:2 F#5:4',
          'B5:6 A5:2 F#5:4 D5:4',
          'G5:2 A5:2 B5:4 D6:4 B5:4',
          'A5:2 B5:2 D6:4 F#6:4 D6:4',
          'E6:6 D6:2 B5:4 G5:4',
          'A5:6 B5:2 C#6:4 E6:4',
        ),
        harm: bars(
          arp('B3 E4 G4 E4', 2),
          arp('C#4 E4 A4 E4', 2),
          arp('C#4 F#4 A4 F#4', 2),
          arp('B3 D4 F#4 D4', 2),
          arp('B3 D4 G4 D4', 2),
          arp('D4 F#4 A4 F#4', 2),
          arp('B3 E4 G4 E4', 2),
          arp('C#4 E4 A4 E4', 2),
        ),
        bass: bars(
          walk('E2', 'B2'),
          walk('A2', 'E2'),
          walk('F#2', 'C#3'),
          walk('B2', 'F#2'),
          walk('G2', 'D3'),
          walk('F#2', 'D3'),
          walk('E2', 'B2'),
          walk('A2', 'E2'),
        ),
        drums: drums(dr('k---s--hk-k-s-h-', 7), 'k---s--hk-k-s-ss'),
      },
    },
  },

  // G major, 110 bpm — bright, pastoral village theme with oom-pah stabs.
  hamlet: {
    bpm: 110,
    lead: { duty: 25, vol: 0.48, gate: 0.82, vib: 5, echo: 0.25 },
    harm: { duty: 50, vol: 0.12, gate: 0.55, echo: 0.15 },
    bass: { vol: 0.58, gate: 0.85 },
    drumVol: 0.3,
    order: ['A', 'B'],
    sections: {
      A: {
        lead: bars(
          '/2 D5 G5 B5 G5 A5 B5 D6:4',
          '/2 E6 D6 C6 G5 E5:4 G5:4',
          '/2 D5 G5 B5 G5 A5 B5 D6:4',
          '/2 C6 B5 A5 F#5 D5:4 A5:4',
          '/2 G5 B5 E6:4 D6 B5 G5:4',
          '/2 E5 G5 C6:4 B5 G5 E5:4',
          '/2 F#5 A5 D6 C6 B5 A5 F#5 A5',
          '/2 G5:8 - D5 G5 B5',
        ),
        harm: bars(
          stabs('B4+D5'),
          stabs('C5+E5'),
          stabs('B4+D5'),
          stabs('F#4+A4'),
          stabs('G4+B4'),
          stabs('C5+E5'),
          stabs('F#4+A4'),
          stabs('B4+D5'),
        ),
        bass: bars(
          oom('G2', 'D3'),
          oom('C3', 'G2'),
          oom('G2', 'D3'),
          oom('D3', 'A2'),
          oom('E2', 'B2'),
          oom('C3', 'G2'),
          oom('D3', 'A2'),
          oom('G2', 'D3'),
        ),
        drums: drums(dr('k-h-s-h-k-h-s-hh', 7), 'k-h-s-h-k-h-s-ss'),
      },
      B: {
        lead: bars(
          '/2 C6:4 E6 C6 G5:4 E5 G5',
          '/2 B5:4 D6 B5 G5:4 D5 G5',
          '/2 A5:4 C6 A5 E5:4 A5 C6',
          '/2 D6:6 C6 B5 A5 F#5 D5',
          '/2 E5 G5 C6 E6 D6 C6 G5 E5',
          '/2 D5 G5 B5 D6 C6 B5 G5 D5',
          '/2 C6 A5 E5 A5 F#5 A5 D6 C6',
          'B5:4 G5:4 G5:8',
        ),
        harm: bars(
          stabs('C5+E5'),
          stabs('B4+D5'),
          stabs('A4+C5'),
          stabs('F#4+A4'),
          stabs('C5+E5'),
          stabs('B4+D5'),
          `${stabs('A4+C5', 8)} ${stabs('F#4+A4', 8)}`,
          stabs('B4+D5'),
        ),
        bass: bars(
          oom('C3', 'G2'),
          oom('G2', 'D3'),
          oom('A2', 'E2'),
          oom('D3', 'A2'),
          oom('C3', 'G2'),
          oom('B2', 'G2'),
          'A2:2 -:2 E2:2 -:2 D3:2 -:2 A2:2 -:2',
          'G2:2 -:2 D3:2 -:2 G2:8',
        ),
        drums: drums(dr('k-h-s-hhk-k-s-h-', 7), 'k-h-s-h-k---s---'),
      },
    },
  },

  // D dorian, 100 bpm, swung — curious, bouncy, a little mysterious.
  forest: {
    bpm: 100,
    swing: 0.14,
    lead: { duty: 12, vol: 0.5, gate: 0.7, vib: 6, echo: 0.4 },
    harm: { duty: 25, vol: 0.13, gate: 0.45, echo: 0.35 },
    bass: { vol: 0.58, gate: 0.75 },
    drumVol: 0.26,
    echoFeedback: 0.38,
    order: ['A', 'B'],
    sections: {
      A: {
        lead: bars(
          '/2 D5 - F5 A5 - G5 F5 E5',
          '/2 D5 - B4 D5 G5:4 -:4',
          '/2 D5 - F5 A5 - C6 A5 G5',
          '/2 E5 - G5 E5 C5:4 -:4',
          '/2 A5 - A5 C6 D6 - C6 A5',
          '/2 B5 - G5 B5 D6:4 B5 G5',
          '/2 A5 G5 E5 G5 A5 C6 B5 G5',
          '/2 D5:6 - A4 D5 F5 A5',
        ),
        harm: bars(
          plucks('A4', 'F4'),
          plucks('B4', 'G4'),
          plucks('A4', 'F4'),
          plucks('G4', 'E4'),
          plucks('A4', 'F4'),
          plucks('B4', 'G4'),
          plucks('A4', 'E4'),
          plucks('A4', 'F4'),
        ),
        bass: bars(
          bounce('D2', 'A2'),
          bounce('G2', 'D3'),
          bounce('D2', 'A2'),
          bounce('C3', 'G2'),
          bounce('D2', 'A2'),
          bounce('G2', 'D3'),
          bounce('A2', 'E2'),
          bounce('D2', 'A2'),
        ),
        drums: dr('k--hs--hk-k-s-h-', 8),
      },
      B: {
        lead: bars(
          'C6:6 A5:2 F5:4 A5:4',
          'G5:6 E5:2 C5:4 E5:4',
          'B5:6 G5:2 D5:4 G5:2 B5:2',
          '/2 A5:8 - F5 E5 D5',
          '/2 C6 - A5 C6 F6:4 E6 C6',
          '/2 E6 - C6 G5 E5:4 G5 C6',
          '/2 B5 - A5 E5 C5 E5 A5 B5',
          '/2 A5:4 G5 E5 D5:4 -:4',
        ),
        harm: bars(
          plucks('C5', 'A4'),
          plucks('G4', 'E4'),
          plucks('B4', 'G4'),
          plucks('A4', 'F4'),
          plucks('C5', 'A4'),
          plucks('G4', 'E4'),
          plucks('A4', 'E4'),
          plucks('A4', 'F4'),
        ),
        bass: bars(
          bounce('F2', 'C3'),
          bounce('C3', 'G2'),
          bounce('G2', 'D3'),
          bounce('D2', 'A2'),
          bounce('F2', 'C3'),
          bounce('C3', 'G2'),
          bounce('A2', 'E2'),
          bounce('D2', 'A2'),
        ),
        drums: drums(dr('k--hs--hk-kh--s-', 7), 'k--hs--hk-s-s-ss'),
      },
    },
  },

  // E phrygian with tritone colour, 72 bpm — murky, sparse, drifting.
  mire: {
    bpm: 72,
    lead: { duty: 50, vol: 0.36, gate: 0.95, attack: 0.04, vib: 10, echo: 0.55 },
    harm: { duty: 12, vol: 0.12, gate: 0.6, echo: 0.7 },
    bass: { vol: 0.62, gate: 0.95 },
    drumVol: 0.24,
    echoFeedback: 0.5,
    order: ['A', 'B'],
    sections: {
      A: {
        lead: bars(
          'E5:8 F5:4 B4:4',
          '-:4 Bb4:6 A4:2 E4:4',
          'G5:8 F5:4 E5:4',
          '-:8 B4:4 F5:4',
          'E5:6 G5:2 Bb5:8',
          'A5:4 F5:4 E5:8',
          '-:4 D5:4 F5:4 Ab5:4',
          'E5:12 -:4',
        ),
        harm: bars(
          '-:6 E6:1 B5:1 -:8',
          '-:16',
          '-:10 F6:1 E6:1 -:4',
          '-:2 B5:1 -:13',
          '-:16',
          '-:6 E6:1 B5:1 -:8',
          '-:16',
          '-:10 F6:1 E6:1 -:4',
        ),
        bass: bars(
          'E2:12 -:4',
          'E2:8 Bb2:8',
          'F2:12 -:4',
          'E2:12 -:4',
          'E2:12 -:4',
          'F2:8 A2:8',
          'D2:8 Bb2:8',
          'E2:16',
        ),
        drums: drums(
          'k---------h-----',
          'w---------------',
          'k-------h-----h-',
          '----------------',
          'k---------h-----',
          'w---------------',
          'k-------h-----h-',
          '--------k-------',
        ),
      },
      B: {
        lead: bars(
          'B5:6 Bb5:2 G5:8',
          '-:4 E5:2 F5:2 B5:8',
          'C6:6 B5:2 F5:8',
          '-:8 E5:4 Bb4:4',
          'F5:4 E5:4 C5:4 B4:4',
          'Bb4:8 -:4 E5:4',
          'F5:6 Ab5:2 G5:4 F5:4',
          'E5:12 -:4',
        ),
        harm: bars(
          '-:2 B5:1 -:13',
          '-:10 F6:1 E6:1 -:4',
          '-:16',
          '-:6 E6:1 B5:1 -:8',
          '-:16',
          '-:2 B5:1 -:13',
          '-:10 F6:1 E6:1 -:4',
          '-:16',
        ),
        bass: bars(
          'G2:12 -:4',
          'E2:12 -:4',
          'F2:12 -:4',
          'Bb2:8 E2:8',
          'F2:8 C3:8',
          'Bb2:12 -:4',
          'F2:8 D2:8',
          'E2:16',
        ),
        drums: drums(
          'k-----h---k-----',
          'w---------------',
          'k-------h-----h-',
          '----------------',
          'k-----h---k-----',
          'w---------------',
          'k-------h-----h-',
          '--------k---k---',
        ),
      },
    },
  },

  // E minor, 132 bpm — heroic but tense, driving 16th arps.
  peaks: {
    bpm: 132,
    lead: { duty: 25, vol: 0.5, gate: 0.88, vib: 6, echo: 0.3, detune: 7 },
    harm: { duty: 12, vol: 0.12, gate: 0.6, echo: 0.2 },
    bass: { vol: 0.6, gate: 0.7 },
    drumVol: 0.32,
    order: ['A', 'B'],
    sections: {
      A: {
        lead: bars(
          'E5:6 G5:2 B5:4 E6:4',
          'D6:2 E6:2 D6:2 B5:2 G5:4 B5:4',
          'C6:6 B5:2 G5:4 E5:4',
          'F#5:4 A5:4 D6:4 F#6:4',
          'E6:6 D6:2 B5:4 G5:4',
          'E5:2 G5:2 B5:2 E6:2 G6:4 E6:4',
          'G6:6 E6:2 C6:4 E6:4',
          'D#6:8 B5:4 F#5:4',
        ),
        harm: bars(
          arp('E4 G4 B4 G4'),
          arp('E4 G4 B4 G4'),
          arp('E4 G4 C5 G4'),
          arp('F#4 A4 D5 A4'),
          arp('E4 G4 B4 G4'),
          arp('E4 G4 B4 G4'),
          arp('E4 G4 C5 G4'),
          arp('F#4 B4 D#5 B4'),
        ),
        bass: bars(
          eighths('E2', 'E3'),
          eighths('E2', 'B2'),
          eighths('C3', 'G2'),
          eighths('D3', 'A2'),
          eighths('E2', 'E3'),
          eighths('E2', 'B2'),
          eighths('C3', 'G2'),
          eighths('B2', 'F#2'),
        ),
        drums: drums(dr('k-h-s-h-k-khs-h-', 7), 'k-h-s-h-k-khs-ss'),
      },
      B: {
        lead: bars(
          'D6:4 B5:2 G5:2 B5:4 D6:4',
          'A5:4 F#5:2 D5:2 F#5:4 A5:4',
          'C6:4 A5:2 E5:2 A5:4 C6:4',
          'B5:8 G5:4 E5:4',
          'E5:2 G5:2 C6:4 E6:2 C6:2 G5:4',
          'F#5:2 A5:2 D6:4 F#6:2 D6:2 A5:4',
          'G6:4 F#6:2 E6:2 B5:4 E6:4',
          'D#6:6 F#6:2 B5:8',
        ),
        harm: bars(
          arp('D4 G4 B4 G4'),
          arp('F#4 A4 D5 A4'),
          arp('E4 A4 C5 A4'),
          arp('E4 G4 B4 G4'),
          arp('E4 G4 C5 G4'),
          arp('F#4 A4 D5 A4'),
          arp('E4 G4 B4 G4'),
          arp('F#4 B4 D#5 B4'),
        ),
        bass: bars(
          eighths('G2', 'D3'),
          eighths('D3', 'A2'),
          eighths('A2', 'E3'),
          eighths('E2', 'B2'),
          eighths('C3', 'G2'),
          eighths('D3', 'A2'),
          eighths('E2', 'E3'),
          eighths('B2', 'F#2'),
        ),
        drums: drums(dr('k-hhs-h-kkh-s-h-', 7), 'k-hhs-h-kks-s-ss'),
      },
    },
  },

  // A minor, 152 bpm — energetic, urgent but fun; major lift in the B section.
  battle: {
    bpm: 152,
    lead: { duty: 25, vol: 0.5, gate: 0.8, vib: 5, echo: 0.2 },
    harm: { duty: 12, vol: 0.12, gate: 0.6, echo: 0.12 },
    bass: { vol: 0.6, gate: 0.7 },
    drumVol: 0.34,
    order: ['A', 'B'],
    sections: {
      A: {
        lead: bars(
          '/2 A5 E5 A5 C6 B5 A5 G5 E5',
          '/2 A5 E5 A5 C6 E6:4 D6 C6',
          '/2 A5 F5 A5 C6 F6:4 E6 C6',
          '/2 B5 G5 B5 D6 G6:4 F6 D6',
          '/2 E6 C6 A5 C6 E6 C6 A5 C6',
          '/2 E6 D6 C6 B5 A5:4 E5:4',
          '/2 F5 A5 C6 F6 E6 C6 A5 F5',
          '/2 E5 G#5 B5 E6 G#6:4 E6:4',
        ),
        harm: bars(
          arp('A4 C5 E5 C5'),
          arp('A4 C5 E5 C5'),
          arp('A4 C5 F5 C5'),
          arp('G4 B4 D5 B4'),
          arp('A4 C5 E5 C5'),
          arp('A4 C5 E5 C5'),
          arp('A4 C5 F5 C5'),
          arp('G#4 B4 E5 B4'),
        ),
        bass: bars(
          drive('A2', 'E3'),
          drive('A2', 'E3'),
          drive('F2', 'C3'),
          drive('G2', 'D3'),
          drive('A2', 'E3'),
          drive('A2', 'E3'),
          drive('F2', 'C3'),
          drive('E2', 'B2'),
        ),
        drums: drums(dr('k-hhs-h-k-khs-hh', 7), 'k-hhs-h-k-ksssss'),
      },
      B: {
        lead: bars(
          '/2 G5:4 C6 E6 G6:4 E6 C6',
          '/2 G5:4 B5 D6 G6:4 D6 B5',
          '/2 A5:4 C6 E6 A6:4 E6 C6',
          '/2 C6 A5 F5 A5 C6 F6 E6 C6',
          '/2 D6:4 A5 F5 D5:4 F5 A5',
          '/2 B5:4 G#5 E5 G#5 B5 E6 D6',
          '/2 C6 A5 E5 A5 C6 E6 A6 E6',
          '/2 G#5 B5 E6 B5 G#5 B5 E6:4',
        ),
        harm: bars(
          arp('G4 C5 E5 C5'),
          arp('G4 B4 D5 B4'),
          arp('A4 C5 E5 C5'),
          arp('A4 C5 F5 C5'),
          arp('F4 A4 D5 A4'),
          arp('G#4 B4 E5 B4'),
          arp('A4 C5 E5 C5'),
          arp('G#4 B4 E5 B4'),
        ),
        bass: bars(
          drive('C3', 'G2'),
          drive('G2', 'D3'),
          drive('A2', 'E3'),
          drive('F2', 'C3'),
          drive('D3', 'A2'),
          drive('E2', 'B2'),
          drive('A2', 'E3'),
          drive('E2', 'B2'),
        ),
        drums: drums(dr('k-h-s-hkk-h-s-hh', 7), 'k-h-s-hkk-s-ssss'),
      },
    },
  },

  // D minor, 168 bpm — dark, relentless 16th bass, chromatic stabs.
  boss: {
    bpm: 168,
    lead: { duty: 25, vol: 0.5, gate: 0.85, vib: 7, echo: 0.22, detune: 9 },
    harm: { duty: 12, vol: 0.11, gate: 0.6, echo: 0.1 },
    bass: { vol: 0.62, gate: 0.6 },
    drumVol: 0.36,
    order: ['A', 'B'],
    sections: {
      A: {
        lead: bars(
          'D5:6 D5:2 F5:4 A5:4',
          'G#5:2 A5:6 F5:4 D5:4',
          'D5:6 D5:2 F5:4 Bb5:4',
          'A5:2 C#6:6 A5:4 E5:4',
          'D6:6 D6:2 C6:2 A5:2 F5:4',
          'A5:2 G#5:2 A5:2 D6:2 F6:8',
          'G6:4 D6:4 Bb5:4 G5:4',
          '/2 A5 C#6 E6 A6 G6 E6 C#6 A5',
        ),
        harm: bars(
          arp('D4 F4 A4 F4'),
          arp('D4 F4 A4 F4'),
          arp('D4 F4 Bb4 F4'),
          arp('C#4 E4 A4 E4'),
          arp('D4 F4 A4 F4'),
          arp('D4 F4 A4 F4'),
          arp('D4 G4 Bb4 G4'),
          arp('C#4 E4 A4 E4'),
        ),
        bass: bars(
          pump('D2', 'D3'),
          pump('D2', 'D3'),
          pump('Bb2', 'F2'),
          pump('A2', 'E3'),
          pump('D2', 'D3'),
          pump('D2', 'D3'),
          pump('G2', 'D3'),
          pump('A2', 'E3'),
        ),
        drums: drums(dr('k-h-s-hkk-khs-h-', 7), 'k-h-s-hkk-kssss-'),
      },
      B: {
        lead: bars(
          '/2 Bb5 D6 F6 D6 Bb5 D6 F6 D6',
          '/2 C6 E6 G6 E6 C6 E6 G6 E6',
          'A6:4 F6:4 D6:4 A5:4',
          'D6:2 E6:2 F6:2 E6:2 D6:8',
          'F6:6 D6:2 Bb5:8',
          'G6:6 E6:2 C6:8',
          '/2 E6 C#6 A5 C#6 E6 G6 E6 C#6',
          'A5:4 A5:4 C#6:4 E6:4',
        ),
        harm: bars(
          arp('D4 F4 Bb4 F4'),
          arp('E4 G4 C5 G4'),
          arp('D4 F4 A4 F4'),
          arp('D4 F4 A4 F4'),
          arp('D4 F4 Bb4 F4'),
          arp('E4 G4 C5 G4'),
          arp('C#4 E4 A4 E4'),
          arp('C#4 E4 A4 E4'),
        ),
        bass: bars(
          pump('Bb2', 'F2'),
          pump('C3', 'G2'),
          pump('D2', 'D3'),
          pump('D2', 'A2'),
          pump('Bb2', 'F2'),
          pump('C3', 'G2'),
          pump('A2', 'E3'),
          pump('A2', 'E2'),
        ),
        drums: drums(dr('kkh-s-hkk-khs-ss', 7), 'k-k-s-s-kkkkssss'),
      },
    },
  },

  // C major pentatonic, 76 bpm — calm, minimal, zen thinking loop.
  golf: {
    bpm: 76,
    lead: { duty: 50, vol: 0.3, gate: 0.9, attack: 0.03, vib: 4, echo: 0.6 },
    harm: { duty: 50, vol: 0.09, gate: 0.8, attack: 0.012, echo: 0.4 },
    bass: { vol: 0.5, gate: 0.95 },
    drumVol: 0.12,
    echoFeedback: 0.45,
    order: ['A', 'B'],
    sections: {
      A: {
        lead: bars(
          'E5:8 G5:4 A5:4',
          'G5:12 -:4',
          'D5:8 E5:4 G5:4',
          'E5:12 -:4',
          'A5:8 G5:4 E5:4',
          'D5:8 C5:8',
          'E5:4 G5:4 A5:4 C6:4',
          'A5:12 -:4',
        ),
        harm: bars(
          arp('C4 G4 D5 G4', 2),
          arp('C4 G4 E5 G4', 2),
          arp('A3 E4 G4 E4', 2),
          arp('A3 E4 C5 E4', 2),
          arp('G3 D4 A4 D4', 2),
          arp('G3 D4 G4 D4', 2),
          arp('A3 E4 G4 E4', 2),
          arp('C4 G4 D5 G4', 2),
        ),
        bass: bars(
          hold('C3'), hold('C3'), hold('A2'), hold('A2'),
          hold('G2'), hold('G2'), hold('A2'), hold('C3'),
        ),
        drums: dr('--------h-------', 8),
      },
      B: {
        lead: bars(
          'C6:8 A5:4 G5:4',
          'E5:12 -:4',
          'D6:8 C6:4 A5:4',
          'G5:12 -:4',
          'E5:4 D5:4 C5:8',
          'D5:4 E5:4 G5:8',
          'A5:8 G5:4 D5:4',
          'C5:12 -:4',
        ),
        harm: bars(
          arp('C4 G4 E5 G4', 2),
          arp('E4 G4 D5 G4', 2),
          arp('A3 E4 C5 E4', 2),
          arp('G3 D4 A4 D4', 2),
          arp('C4 G4 D5 G4', 2),
          arp('G3 D4 G4 D4', 2),
          arp('A3 E4 G4 E4', 2),
          arp('C4 G4 D5 G4', 2),
        ),
        bass: bars(
          hold('C3'), hold('E2'), hold('A2'), hold('G2'),
          hold('C3'), hold('G2'), hold('A2'), hold('C3'),
        ),
        drums: dr('--------h-----h-', 8),
      },
    },
  },

  // C major, 108 bpm — triumphant fanfare section, then a tender half-time answer.
  ending: {
    bpm: 108,
    lead: { duty: 25, vol: 0.5, gate: 0.92, vib: 7, echo: 0.35, detune: 6 },
    harm: { duty: 50, vol: 0.14, gate: 0.75, echo: 0.3 },
    bass: { vol: 0.58, gate: 0.92 },
    drumVol: 0.3,
    echoFeedback: 0.36,
    order: ['A', 'B'],
    sections: {
      A: {
        lead: bars(
          'G5:4 C6:4 E6:6 D6:2',
          'D6:4 B5:4 G5:8',
          'A5:4 C6:4 E6:6 C6:2',
          'C6:4 A5:4 F5:4 A5:4',
          'G5:4 C6:4 E6:4 G6:4',
          'G6:6 F6:2 D6:4 B5:4',
          'C6:4 A5:4 D6:4 B5:4',
          'C6:12 -:4',
        ),
        harm: bars(
          arp('E4 G4 C5 G4', 2),
          arp('D4 G4 B4 G4', 2),
          arp('E4 A4 C5 A4', 2),
          arp('F4 A4 C5 A4', 2),
          arp('E4 G4 C5 G4', 2),
          arp('D4 G4 B4 G4', 2),
          `${arp('F4 A4 C5 A4', 2, 8)} ${arp('D4 G4 B4 G4', 2, 8)}`,
          arp('E4 G4 C5 G4', 2),
        ),
        bass: bars(
          walk('C3', 'G2'),
          walk('B2', 'G2'),
          walk('A2', 'E2'),
          walk('F2', 'C3'),
          walk('C3', 'G2'),
          walk('G2', 'D3'),
          'F2:6 F2:2 G2:6 G2:2',
          walk('C3', 'G2'),
        ),
        drums: drums(dr('k-h-s-h-k-k-s-h-', 7), 'k-h-s-h-s-s-ssss'),
      },
      B: {
        lead: bars(
          'A5:8 C6:4 F5:4',
          'G5:8 E5:8',
          'F5:8 A5:4 D5:4',
          'D5:4 G5:4 B5:8',
          'C6:8 A5:4 F5:4',
          'B5:8 G5:4 E5:4',
          'F5:4 A5:4 G5:4 D5:4',
          'E5:4 G5:4 C6:8',
        ),
        harm: bars(
          arp('F4 A4 C5 A4', 4),
          arp('E4 G4 C5 G4', 4),
          arp('D4 F4 A4 F4', 4),
          arp('D4 G4 B4 G4', 4),
          arp('F4 A4 C5 A4', 4),
          arp('E4 G4 B4 G4', 4),
          `${arp('D4 F4', 4, 8)} ${arp('D4 G4', 4, 8)}`,
          arp('E4 G4 C5 G4', 4),
        ),
        bass: bars(
          hold('F2'), hold('E2'), hold('D2'), hold('G2'),
          hold('F2'), hold('E2'), 'D2:8 G2:8', hold('C3'),
        ),
        drums: drums(dr('k-------h-------', 7), 'k-------h---s-ss'),
      },
    },
  },
  ...ACT2_TRACKS,
};
