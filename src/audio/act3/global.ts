import { bars, drums } from '../patterns';
import type { TrackDef } from '../score';

/*
 * The Glob Marsh: E-flat major, 88 bpm, wide and warm and a little damp. The harmony holds broad
 * open chords and, every other bar, sweeps up through them into the next one, the way :g passes
 * over every line at once. The lead sings in wide leaps; the bass croaks (a long-short double
 * note, a fifth, a long root). B rises from B-flat by a semitone to B major, then by whole steps
 * through D-flat to E-flat: the whole marsh lifting.
 */
const croak = (r: string, f: string): string => `${r}:3 ${r}:1 -:2 ${f}:2 ${r}:6 -:2`;

export const glob: TrackDef = {
  bpm: 88,
  lead: { duty: 25, vol: 0.44, gate: 0.92, attack: 0.02, vib: 8, echo: 0.45 },
  harm: { duty: 50, vol: 0.17, gate: 0.97, attack: 0.04, echo: 0.35 },
  bass: { vol: 0.62, gate: 0.65 },
  drumVol: 0.22,
  echoFeedback: 0.42,
  order: ['A', 'B'],
  sections: {
    A: {
      lead: bars(
        'G5:4 Bb5:4 F6:8',
        'Eb6:6 D6:2 C6:8',
        'D6:4 F6:4 Bb5:8',
        'Eb5:4 G5:4 D6:8',
        'C6:4 Eb6:4 G6:8',
        'F6:6 D6:2 Bb5:8',
        'Bb5:6 A5:2 G5:4 E5:4',
        'C6:4 Ab5:4 F5:4 Bb5:4',
      ),
      harm: bars(
        'G3+D4+Bb4+F5:16',
        'G3+C4+Eb4+Bb4:12 C5:1 D5:1 G5:1 Bb5:1',
        'G3+D4+F4+Bb4:16',
        'Bb3+Eb4+G4+C5:12 Eb5:1 G5:1 Bb5:1 D6:1',
        'G3+C4+Eb4+Bb4:16',
        'Ab3+D4+F4+Bb4:12 D5:1 F5:1 Bb5:1 D6:1',
        'G3+D4+F4+Bb4:8 Bb3+E4+G4+C5:8',
        'Ab3+C4+Eb4+F4:8 Ab3+Eb4+F4+Bb4:4 C5:1 Eb5:1 F5:1 Bb5:1',
      ),
      bass: bars(
        croak('Eb2', 'Bb2'),
        croak('Ab2', 'Eb2'),
        croak('G2', 'D3'),
        croak('C3', 'G2'),
        croak('Ab2', 'Eb2'),
        croak('Ab2', 'Bb2'),
        'G2:3 G2:1 -:2 D3:2 C3:6 -:2',
        'F2:3 F2:1 -:2 C3:2 Bb2:6 -:2',
      ),
      drums: drums(
        'k-----h---k---h-',
        'w-----h-------h-',
        'k-----h---k---h-',
        'w-----h-----h-h-',
        'k-----h---k---h-',
        'w-----h-------h-',
        'k-----h---k---h-',
        'w-----h---h-h-h-',
      ),
    },
    B: {
      lead: bars(
        '/2 G5 Bb5 D6 Eb6 D6:8',
        '/2 Eb6 C6 Ab5 C6 G6:8',
        'F6:4 Eb6:4 Bb5:8',
        'C6:4 Eb6:4 D6:4 F6:4',
        'D#6:6 F#6:2 B5:8',
        'F6:6 Ab6:2 Db6:8',
        'G6:8 Eb6:4 Bb5:4',
        'Ab5:4 C6:4 D6:4 Bb5:4',
      ),
      harm: bars(
        'Bb3+G4+C5+Eb5:16',
        'Ab3+C4+Eb4+Bb4:12 C5:1 Eb5:1 G5:1 Bb5:1',
        'G3+Eb4+Bb4+Eb5:16',
        'Ab3+C4+Eb4+G4:8 Bb3+D4+F4+Bb4:4 D5:1 F5:1 Bb5:1 D6:1',
        'B3+D#4+F#4+B4:12 D#5:1 F#5:1 B5:1 D#6:1',
        'Ab3+F4+Ab4+Db5:16',
        'G3+Bb3+Eb4+G4:12 Bb4:1 Eb5:1 G5:1 Bb5:1',
        'Ab3+C4+Eb4+F4:8 Ab3+D4+F4+Bb4:4 D5:1 F5:1 Ab5:1 Bb5:1',
      ),
      bass: bars(
        croak('C3', 'G2'),
        croak('Ab2', 'Eb2'),
        croak('G2', 'Eb2'),
        'Ab2:3 Ab2:1 -:2 Eb2:2 Bb2:6 -:2',
        croak('B2', 'F#2'),
        croak('Db3', 'Ab2'),
        croak('Eb2', 'Bb2'),
        'F2:3 F2:1 -:2 C3:2 Bb2:6 -:2',
      ),
      drums: drums(
        'k---h-h-k---h-h-',
        'k---h-h-k-k-h---',
        'k---h-h-k---h-h-',
        'w-------k-k-h-h-',
        'k---h-h-k---h-h-',
        'k---h-h-k-k-h---',
        'k---h-h-k---h-h-',
        'w-------k-h-h-hh',
      ),
    },
  },
};
