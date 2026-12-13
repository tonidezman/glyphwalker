import { bars, bounce, canon, drums, walk } from '../patterns';
import type { TrackDef } from '../score';

/*
 * The Echo Vale: E minor, 96 bpm, by moonlight. In A the lead calls and the vale answers: the
 * harmony voice is the lead itself one bar later and an octave down, so every call comes back
 * while the caller holds a note. In B the two voices sing a canon a beat apart.
 */
const callA = bars(
  'B5:3 G5:1 B5:4 E6:6 D6:2',
  'G5:14 -:2',
  'C6:3 G5:1 C6:4 E6:6 D6:2',
  'E6:14 -:2',
  'A5:3 E5:1 A5:4 C6:6 B5:2',
  'A5:14 -:2',
  'B5:3 F#5:1 B5:4 D#6:6 C#6:2',
  'B5:14 -:2',
);

// a leading line that agrees with itself one beat later: each beat moves by a consonant leap
// and each bar ends on the note the next bar begins with
const roundB = bars(
  'D6:4 B5:4 G5:4 B5:4',
  'B5:4 G5:4 E5:4 G5:4',
  'G5:4 C6:4 E6:4 C6:4',
  'C6:8 E5:4 A5:4',
  'A5:4 F#5:4 D5:4 F#5:4',
  'F#5:4 B5:4 D6:4 B5:4',
  'B5:4 G5:4 E5:4 B5:4',
  'B5:4 F#5:4 D#5:4 A5:4',
);

export const vale: TrackDef = {
  bpm: 96,
  lead: { duty: 25, vol: 0.42, gate: 0.85, vib: 7, echo: 0.5 },
  harm: { duty: 12, vol: 0.26, gate: 0.8, vib: 5, echo: 0.45 },
  bass: { vol: 0.55, gate: 0.85 },
  drumVol: 0.22,
  echoFeedback: 0.45,
  order: ['A', 'B'],
  sections: {
    A: {
      lead: callA,
      harm: canon(callA, 16, -12),
      bass: bars(
        walk('E2', 'B2'),
        walk('E2', 'B2'),
        walk('C3', 'G2'),
        walk('C3', 'G2'),
        walk('A2', 'E2'),
        walk('A2', 'E2'),
        walk('B2', 'F#2'),
        walk('B2', 'F#2'),
      ),
      drums: drums(
        'k---h-----k-h---',
        'k---h-------h-h-',
        'k---h-----k-h---',
        'k---h-------h-h-',
        'k---h-----k-h---',
        'k---h-------h-h-',
        'k---h-----k-h---',
        'k---h-----h-h-h-',
      ),
    },
    B: {
      lead: roundB,
      harm: canon(roundB, 4, -12),
      bass: bars(
        bounce('G2', 'D3'),
        bounce('E2', 'B2'),
        bounce('C3', 'G2'),
        bounce('A2', 'E2'),
        bounce('D3', 'A2'),
        bounce('B2', 'F#2'),
        bounce('C3', 'G2'),
        bounce('B2', 'F#2'),
      ),
      drums: drums(
        'k--hs---k-h-s--h',
        'k--hs---k-h-s---',
        'k--hs---k-h-s--h',
        'k--hs---k-h-s-h-',
        'k--hs---k-h-s--h',
        'k--hs---k-h-s---',
        'k--hs---k-h-s--h',
        'k--hs---k-h-s-ss',
      ),
    },
  },
};
