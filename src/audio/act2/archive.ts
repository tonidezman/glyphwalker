import { bars, bounce, drums, plucks, stabs } from '../patterns';
import type { TrackDef } from '../score';

/*
 * The Cipher Archive: B minor, 92 bpm, staccato and secretive, with the Neapolitan C major as its
 * locked door. A states a cipher (tap, tap, a leap, a turn); B decodes it: upside down over D,
 * backwards over F-sharp, and at last in the clear over C. The hats tick like a combination dial.
 */
export const archive: TrackDef = {
  bpm: 92,
  swing: 0.08,
  lead: { duty: 12, vol: 0.55, gate: 0.66, vib: 5, echo: 0.35 },
  harm: { duty: 25, vol: 0.15, gate: 0.45, echo: 0.3 },
  bass: { vol: 0.62, gate: 0.72 },
  drumVol: 0.28,
  echoFeedback: 0.4,
  order: ['A', 'B'],
  sections: {
    A: {
      lead: bars(
        'F#5:1 -:1 F#5:1 -:1 B5:2 -:2 A#5:2 B5:2 D6:4',
        'C#6:2 D6:2 C#6:2 B5:2 F#5:8',
        'G5:1 -:1 G5:1 -:1 B5:2 -:2 E6:2 D6:2 B5:4',
        'A#5:2 C#6:2 E6:4 C#6:4 A#5:4',
        'E5:1 -:1 E5:1 -:1 G5:2 -:2 B5:2 A5:2 G5:4',
        'F#5:2 B5:2 D6:2 C#6:2 B5:8',
        'C6:2 E6:2 G6:4 E6:2 C6:2 G5:4',
        'A#5:2 C#6:2 F#6:4 E6:4 C#6:4',
      ),
      harm: bars(
        stabs('D4+F#4'),
        stabs('D4+F#4'),
        stabs('B3+E4'),
        stabs('A#3+E4'),
        stabs('E4+G4'),
        stabs('D4+F#4'),
        stabs('E4+G4'),
        stabs('A#3+E4'),
      ),
      bass: bars(
        bounce('B2', 'F#2'),
        bounce('A2', 'F#2'),
        bounce('G2', 'D3'),
        bounce('F#2', 'C#3'),
        bounce('E2', 'B2'),
        bounce('F#2', 'B2'),
        bounce('C3', 'G2'),
        bounce('F#2', 'C#3'),
      ),
      drums: drums(
        'k--h-hh-s--h-hh-',
        'k--h-hh-s--h-h-h',
        'k--h-hh-s--h-hh-',
        'k--h-hh-s--hkh--',
        'k--h-hh-s--h-hh-',
        'k--h-hh-s--h-h-h',
        'k--h-hh-s--h-hh-',
        'k--h-hh-s-s-shs-',
      ),
    },
    B: {
      lead: bars(
        'D6:1 -:1 D6:1 -:1 A5:2 -:2 A#5:2 A5:2 F#5:4',
        'G5:2 A5:2 B5:2 D6:2 E6:8',
        'E6:4 C#6:2 A#5:2 -:2 C#6:2 -:1 F#5:1 -:1 F#5:1',
        'D6:6 C#6:2 B5:8',
        'B5:1 -:1 B5:1 -:1 D6:2 -:2 C#6:2 D6:2 G6:4',
        'G6:2 F#6:2 E6:2 D6:2 B5:8',
        'C6:1 -:1 C6:1 -:1 G5:2 -:2 E5:2 G5:2 C6:4',
        'A#5:2 C#6:2 E6:4 C#6:4 A#5:4',
      ),
      harm: bars(
        plucks('F#4', 'A4'),
        plucks('G4', 'B4'),
        plucks('A#4', 'E4'),
        plucks('F#4', 'D4'),
        plucks('B4', 'D4'),
        plucks('G4', 'E4'),
        plucks('G4', 'E4'),
        plucks('A#4', 'E4'),
      ),
      bass: bars(
        bounce('D3', 'A2'),
        bounce('E2', 'B2'),
        bounce('F#2', 'C#3'),
        bounce('B2', 'F#2'),
        bounce('G2', 'D3'),
        bounce('E2', 'B2'),
        bounce('C3', 'G2'),
        bounce('F#2', 'C#3'),
      ),
      drums: drums(
        'k--h-hh-s--h-hh-',
        'k--h-hh-s--h-h-h',
        'k--h-hh-s--h-hh-',
        'k--h-hh-s--hkh--',
        'k--h-hh-s--h-hh-',
        'k--h-hh-s--h-h-h',
        'k--h-hh-s--h-hh-',
        'k-kh-hh-s-s-ssss',
      ),
    },
  },
};
