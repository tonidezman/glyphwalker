import { bars, dr, drums, plucks } from '../patterns';
import type { TrackDef } from '../score';

/*
 * The Burrows: F Dorian, 104 bpm, a steady stride through the tunnels. The bass walks every
 * beat, the lead keeps a long-short digger's step, and the harmony only drips off the walls.
 * Each half ends by running a whole range of the scale, from one line to the next. B goes deeper:
 * a deceptive turn to D-flat takes the tune down into F Aeolian before C drags it back up.
 */
export const range: TrackDef = {
  bpm: 104,
  lead: { duty: 25, vol: 0.46, gate: 0.86, vib: 6, echo: 0.4, detune: 5 },
  harm: { duty: 12, vol: 0.2, gate: 0.4, echo: 0.6 },
  bass: { vol: 0.6, gate: 0.8 },
  drumVol: 0.28,
  echoFeedback: 0.42,
  order: ['A', 'B'],
  sections: {
    A: {
      lead: bars(
        'C5:6 Eb5:2 F5:4 Ab5:4',
        'G5:6 F5:2 D5:4 F5:4',
        'C5:6 Eb5:2 F5:4 C6:4',
        'Bb5:6 Ab5:2 F5:8',
        'C6:6 Bb5:2 Ab5:4 Eb5:4',
        'G5:6 F5:2 Eb5:4 Bb4:4',
        '/2 Bb4 C5 D5 Eb5 F5 G5 Ab5 Bb5',
        'C6:6 Bb5:2 G5:4 E5:4',
      ),
      harm: bars(
        plucks('Ab4', 'C5'),
        plucks('D5', 'Ab4'),
        plucks('Ab4', 'C5'),
        plucks('D5', 'Ab4'),
        plucks('Eb5', 'C5'),
        plucks('G4', 'Bb4'),
        plucks('D5', 'F4'),
        plucks('E4', 'Bb4'),
      ),
      bass: bars(
        'F2:4 Ab2:4 C3:4 Ab2:4',
        'Bb2:4 D3:4 F3:4 D3:4',
        'F2:4 Ab2:4 C3:4 Eb3:4',
        'D3:4 C3:4 Bb2:4 Ab2:4',
        'Ab2:4 C3:4 Eb3:4 C3:4',
        'Eb2:4 G2:4 Bb2:4 G2:4',
        'Bb2:4 C3:4 D3:4 Bb2:4',
        'C3:4 E2:4 G2:4 Bb2:4',
      ),
      drums: drums(dr('k-hhs-h-k-hhs-h-', 3), 'k-hhs-h-k-hhs-ss', dr('k-hhs-h-k-hhs-h-', 3), 'k-hhs-h-k-s-s-ss'),
    },
    B: {
      lead: bars(
        'F5:6 Ab5:2 Db6:4 C6:4',
        '/2 Bb5 G5 Eb5 G5 Bb5:4 Eb6:4',
        'Eb5:6 G5:2 C6:4 Bb5:4',
        'Ab5:4 G5:4 F5:8',
        'Db6:6 C6:2 Bb5:4 F5:4',
        '/2 G5 Ab5 Bb5 Db6 Eb6:4 Db6:4',
        '/2 Ab5 Bb5 C6 Eb6 Db6 C6 Bb5 Ab5',
        'G5:6 Bb5:2 E5:4 G5:4',
      ),
      harm: bars(
        plucks('F4', 'Ab4'),
        plucks('G4', 'Bb4'),
        plucks('Eb4', 'G4'),
        plucks('Ab4', 'C5'),
        plucks('F4', 'Db5'),
        plucks('G4', 'Db5'),
        '-:2 C5:2 -:2 Eb5:2 -:2 F4:2 -:2 Ab4:2',
        plucks('E4', 'Bb4'),
      ),
      bass: bars(
        'Db3:4 F2:4 Ab2:4 F2:4',
        'Eb2:4 G2:4 Bb2:4 G2:4',
        'C3:4 G2:4 Eb2:4 G2:4',
        'F2:4 C3:4 Ab2:4 C3:4',
        'Bb2:4 Db3:4 F3:4 Db3:4',
        'Eb3:4 Bb2:4 G2:4 Bb2:4',
        'Ab2:4 C3:4 Db3:4 F2:4',
        'C3:4 G2:4 E2:4 G2:4',
      ),
      drums: drums(dr('k-hhs-hkk-hhs-h-', 3), 'k-hhs-hkk-hhs-ss', dr('k-hhs-hkk-hhs-h-', 3), 'k-hhs-hkk-s-ssss'),
    },
  },
};
