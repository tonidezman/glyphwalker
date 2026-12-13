import { arp, bars, dr, drums, walk } from '../patterns';
import type { TrackDef } from '../score';

/*
 * The Tally Shore: A major, 112 bpm, lightly swung. The hook counts: one note on the first beat,
 * two on the second, three, then four (and back down again as the tide goes out). The kick counts
 * 3 + 2 + 3, and a swell of surf washes over every fourth bar line.
 */
export const shore: TrackDef = {
  bpm: 112,
  swing: 0.12,
  lead: { duty: 25, vol: 0.46, gate: 0.8, vib: 5, echo: 0.25 },
  harm: { duty: 50, vol: 0.12, gate: 0.5, echo: 0.2 },
  bass: { vol: 0.58, gate: 0.8 },
  drumVol: 0.28,
  echoFeedback: 0.3,
  order: ['A', 'B'],
  sections: {
    A: {
      lead: bars(
        'E5:4 A5:2 B5:2 C#6:1 B5:1 A5:2 C#6:1 D6:1 E6:1 C#6:1',
        'E6:1 D6:1 C#6:1 B5:1 C#6:1 B5:1 A5:2 G5:2 E5:2 C#5:4',
        'D5:6 F#5:2 A5:8',
        'A5:6 G5:2 F5:4 D5:4',
        'A5:4 C#6:2 D6:2 E6:1 D6:1 C#6:2 E6:1 F#6:1 G6:1 E6:1',
        'A6:1 G#6:1 F#6:1 E6:1 F#6:1 E6:1 C#6:2 A5:2 E5:2 F#5:4',
        'D6:6 C#6:2 B5:4 A5:4',
        'A5:6 B5:2 G#5:4 E5:4',
      ),
      harm: bars(
        arp('E4 C#5 A4 C#5', 2),
        arp('E4 C#5 G4 C#5', 2),
        arp('D4 A4 F#4 A4', 2),
        arp('D4 A4 F4 A4', 2),
        arp('E4 A4 C#5 A4', 2),
        arp('F#4 C#5 A4 C#5', 2),
        arp('D4 A4 F#4 A4', 2),
        `${arp('E4 B4 A4 B4', 2, 8)} ${arp('E4 B4 G#4 D5', 2, 8)}`,
      ),
      bass: bars(
        walk('A2', 'E3'),
        walk('G2', 'E3'),
        walk('F#2', 'A2'),
        walk('F2', 'A2'),
        walk('E2', 'A2'),
        walk('F#2', 'C#3'),
        walk('B2', 'F#2'),
        walk('E2', 'B2'),
      ),
      drums: drums(
        dr('k-h-s-k-h-k-s-h-', 3),
        'k-h-s-k-h-k-w---',
        dr('k-h-s-k-h-k-s-h-', 3),
        'k-h-s-k-h-k-w---',
      ),
    },
    B: {
      lead: bars(
        'F#6:8 E6:4 C#6:4',
        'E6:8 C#6:4 G#5:4',
        'D6:6 C#6:2 B5:4 F#5:4',
        'E5:12 -:4',
        'A5:4 B5:2 C#6:2 D6:1 E6:1 F#6:2 A6:1 F#6:1 E6:1 D6:1',
        'G#6:1 F#6:1 E6:1 D6:1 E6:1 D6:1 B5:2 G#5:2 E5:2 B5:4',
        'C#6:6 A5:2 F#5:4 E5:4',
        'E6:4 D6:4 B5:4 G#5:4',
      ),
      harm: bars(
        arp('F#4 C#5 A4 C#5', 2),
        arp('E4 B4 G#4 B4', 2),
        arp('D4 A4 F#4 A4', 2),
        arp('C#4 A4 E4 A4', 2),
        arp('F#4 C#5 A4 C#5', 2),
        arp('E4 B4 G#4 B4', 2),
        arp('F#4 C#5 A4 C#5', 2),
        arp('E4 B4 G#4 D5', 2),
      ),
      bass: bars(
        walk('D3', 'A2'),
        walk('C#3', 'G#2'),
        walk('B2', 'F#2'),
        walk('C#3', 'E3'),
        walk('D3', 'A2'),
        walk('E2', 'B2'),
        walk('F#2', 'C#3'),
        'E2:6 E2:2 G#2:4 B2:4',
      ),
      drums: drums(
        dr('k-h-s-k-h-k-s-hh', 3),
        'k-h-s-k-h-k-w---',
        dr('k-h-s-k-h-k-s-hh', 3),
        'k-h-s-k-h-ssw---',
      ),
    },
  },
};
