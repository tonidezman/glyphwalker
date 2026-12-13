import { midiToNote, noteToMidi } from '../notes';
import { bars, dr, drive, drums, pump } from '../patterns';
import type { TrackDef } from '../score';

/*
 * The Foundry: C-sharp minor, 138 bpm, hammers on anvils. The harmony is a press that stamps
 * three times and rests, and every bar it runs the same keys on its own chord (fifth below,
 * seventh, root, then down from the third), as :normal runs one command on every line: the same
 * edit, a different result each time. The lead counts its repeats too, three strikes and a
 * phrase, and the Neapolitan D major glows in the furnace before every return.
 */
type Shape = readonly [number, number, number, number, number, number];
/** Semitones from the root of each note the press strikes. */
const MINOR: Shape = [-5, -2, 0, 3, 2, 0];
const MAJOR: Shape = [-5, -1, 0, 4, 2, 0];
const DOM7: Shape = [-5, -2, 0, 4, 2, 0];

/** One bar of the press on `root`; a bar that changes chord halfway takes its second half from `then`. */
function stamp(root: string, shape: Shape, then: readonly [string, Shape] = [root, shape]): string {
  const at = (r: string, s: Shape, i: number): string => midiToNote(noteToMidi(r) + s[i]);
  const [a, b] = [at(root, shape, 0), at(root, shape, 1)];
  const [c, d1, d2, d3] = [2, 3, 4, 5].map((i) => at(then[0], then[1], i));
  return `${a}:1 ${a}:1 ${a}:1 -:1 ${b}:1 ${b}:1 ${b}:1 -:1 ${c}:1 ${c}:1 ${c}:1 -:1 ${d1}:1 ${d2}:1 ${d3}:1 -:1`;
}

export const normal: TrackDef = {
  bpm: 138,
  lead: { duty: 25, vol: 0.46, gate: 0.85, vib: 5, echo: 0.25, detune: 8 },
  harm: { duty: 12, vol: 0.2, gate: 0.55, echo: 0.15 },
  bass: { vol: 0.6, gate: 0.6 },
  drumVol: 0.32,
  echoFeedback: 0.3,
  order: ['A', 'B'],
  sections: {
    A: {
      lead: bars(
        'G#5:3 G#5:3 G#5:2 C#6:4 B5:4',
        'A5:3 A5:3 A5:2 E6:4 C#6:4',
        'F#5:3 F#5:3 F#5:2 C#6:4 A5:4',
        'D#6:6 C6:2 G#5:8',
        'G#5:3 G#5:3 G#5:2 E6:4 D#6:4',
        'C#6:3 C#6:3 C#6:2 A6:4 G#6:4',
        'F#6:3 F#6:3 F#6:2 E6:4 D#6:4',
        'D6:4 A5:4 C6:4 G#5:4',
      ),
      harm: bars(
        stamp('C#5', MINOR),
        stamp('A4', MAJOR),
        stamp('F#4', MINOR),
        stamp('G#4', DOM7),
        stamp('C#5', MINOR),
        stamp('A4', MAJOR),
        stamp('B4', DOM7),
        stamp('D5', MAJOR, ['G#4', DOM7]),
      ),
      bass: bars(
        drive('C#2', 'C#3'),
        drive('A2', 'E2'),
        drive('F#2', 'F#3'),
        drive('G#2', 'D#2'),
        drive('C#2', 'C#3'),
        drive('A2', 'E2'),
        drive('B2', 'F#2'),
        'D2:2 D2:2 D3:2 D2:2 G#2:2 G#2:2 D#2:2 G#2:2',
      ),
      drums: drums(dr('k-h-s-h-k-hks-h-', 3), 'k-h-s-h-k-hks-ho', dr('k-h-s-h-k-hks-h-', 3), 'k-h-s-hkk-ksssso'),
    },
    B: {
      lead: bars(
        'E6:12 C#6:4',
        'D#6:12 B5:4',
        'D#6:8 B5:4 G#5:4',
        'C#6:3 C#6:3 C#6:2 E6:8',
        'A6:8 G#6:4 F#6:4',
        'F#6:8 D#6:4 B5:4',
        'F#6:3 F#6:3 F#6:2 A6:4 F#6:4',
        'G#6:6 F#6:2 D#6:4 C6:4',
      ),
      harm: bars(
        stamp('A4', MAJOR),
        stamp('B4', DOM7),
        stamp('G#4', MINOR),
        stamp('C#5', MINOR),
        stamp('F#4', MINOR),
        stamp('B4', DOM7),
        stamp('D5', MAJOR),
        stamp('G#4', DOM7),
      ),
      bass: bars(
        pump('A2', 'E2'),
        pump('B2', 'F#2'),
        pump('G#2', 'D#2'),
        pump('C#2', 'C#3'),
        pump('F#2', 'C#3'),
        pump('B2', 'F#2'),
        pump('D2', 'D3'),
        pump('G#2', 'D#2'),
      ),
      drums: drums(dr('k-hhs-hhk-hks-hh', 3), 'k-hhs-hhk-hks-ho', dr('k-hhs-hhk-hks-hh', 3), 'k-hhs-hhkkkssss-'),
    },
  },
};
