import { bars, dr, drive, drums, push } from '../patterns';
import type { TrackDef } from '../score';

/*
 * The Archivist: C minor, 160 bpm, grand and relentless (where 'boss' is a sprint, this is a
 * procession). Organ chords are pushed 3 + 3 + 2 over a bass that descends a semitone a bar, the
 * lament of every lost file, while the lead sings long tones in wide leaps. B turns to the
 * Neapolitan D-flat before the dominant drags everything back to the start.
 */
export const archivist: TrackDef = {
  bpm: 160,
  lead: { duty: 25, vol: 0.48, gate: 0.9, vib: 8, echo: 0.25, detune: 10 },
  harm: { duty: 50, vol: 0.13, gate: 0.7, echo: 0.15 },
  bass: { vol: 0.62, gate: 0.6 },
  drumVol: 0.36,
  echoFeedback: 0.3,
  order: ['A', 'B'],
  sections: {
    A: {
      lead: bars(
        'G5:4 C6:6 D6:2 Eb6:4',
        'D6:8 B5:4 G5:4',
        'Eb6:6 D6:2 C6:4 G5:4',
        'A5:8 C6:4 F6:4',
        'Ab6:8 G6:4 F6:4',
        'Eb6:6 D6:2 C6:8',
        'C6:4 Eb6:4 Ab6:4 G6:4',
        'G6:6 F6:2 D6:4 B5:4',
      ),
      harm: bars(
        push('Eb4+G4+C5'),
        push('D4+G4+B4'),
        push('Eb4+G4+C5'),
        push('C4+F4+A4'),
        push('C4+F4+Ab4'),
        push('Eb4+G4+C5'),
        push('Eb4+Ab4+C5'),
        push('D4+F4+B4'),
      ),
      bass: bars(
        drive('C3', 'G2'),
        drive('B2', 'G2'),
        drive('Bb2', 'G2'),
        drive('A2', 'F2'),
        drive('Ab2', 'F2'),
        drive('G2', 'C3'),
        drive('Ab2', 'Eb2'),
        drive('G2', 'D2'),
      ),
      drums: drums(dr('k-hks-k-k-hks-kh', 7), 'k-hks-k-k-ssssss'),
    },
    B: {
      lead: bars(
        '/2 C6 Eb6 Ab6 G6 F6 Eb6 C6 Eb6',
        '/2 D6 F6 Bb5 D6 F6:8',
        '/2 Bb5 D6 G6 F6 D6 Bb5 G5 Bb5',
        'C6:8 Eb6:4 G6:4',
        '/2 Ab6 G6 F6 Eb6 C6:4 Eb6:4',
        '/2 F6 Eb6 D6 C6 Bb5:4 D6:4',
        'Db6:6 F6:2 Ab6:8',
        'G6:4 F6:4 D6:4 B5:4',
      ),
      harm: bars(
        push('C4+Eb4+Ab4'),
        push('D4+F4+Bb4'),
        push('D4+G4+Bb4'),
        push('Eb4+G4+C5'),
        push('C4+Eb4+Ab4'),
        push('D4+F4+Bb4'),
        push('Db4+F4+Ab4'),
        push('D4+F4+B4'),
      ),
      bass: bars(
        drive('Ab2', 'Eb2'),
        drive('Bb2', 'F2'),
        drive('G2', 'D2'),
        drive('C3', 'G2'),
        drive('Ab2', 'Eb2'),
        drive('Bb2', 'F2'),
        drive('Db3', 'Ab2'),
        drive('G2', 'D2'),
      ),
      drums: drums(dr('k-hks-k-k-hks-kh', 3), 'k-hks-k-kshks-ss', dr('k-hks-k-k-hks-kh', 3), 'k-hks-k-s-ssssss'),
    },
  },
};
