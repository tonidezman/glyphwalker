import { bars, dr, drums, eighths } from '../patterns';
import type { TrackDef } from '../score';
import { shadow, thread } from './figures';

/*
 * The Lattice: E major, 116 bpm, crisp and on the grid. A is a weave: the lead plucks the
 * eighths and the harmony the sixteenths between them, two threads crossing over and under,
 * while the chords flick between E and a Lydian F-sharp. B is a block selection: a second voice
 * moves with the lead a sixth below, the same shape on every row, as Ctrl-V edits a column.
 */
const blockLead = bars(
  'E6:4 D#6:2 C#6:2 B5:4 C#6:4',
  'D#6:4 C#6:2 B5:2 A#5:4 B5:4',
  'B5:4 A#5:2 G#5:2 F#5:4 G#5:4',
  'E5:4 G#5:4 B5:4 E6:4',
  'E6:4 D#6:2 C#6:2 B5:4 C#6:4',
  'F#6:4 E6:2 D#6:2 C#6:4 D#6:4',
  'G#6:4 F#6:2 E6:2 D#6:4 E6:4',
  'F#6:4 E6:2 C#6:2 D#6:4 B5:4',
);

/** E Lydian, the scale the block's lower voice keeps to. */
export const E_LYDIAN = [0, 2, 4, 6, 7, 9, 11] as const;

export const select: TrackDef = {
  bpm: 116,
  lead: { duty: 25, vol: 0.54, gate: 0.5, vib: 4, echo: 0.3 },
  harm: { duty: 12, vol: 0.26, gate: 0.6, echo: 0.2 },
  bass: { vol: 0.62, gate: 0.6 },
  drumVol: 0.3,
  echoFeedback: 0.3,
  order: ['A', 'B'],
  sections: {
    A: {
      lead: bars(
        'E6:2 B5:2 G#5:2 B5:2 E6:2 F#6:2 G#6:4',
        'F#6:2 C#6:2 A#5:2 C#6:2 F#6:2 E6:2 C#6:4',
        'B5:2 G#5:2 E5:2 G#5:2 B5:2 C#6:2 D#6:4',
        'C#6:2 A#5:2 F#5:2 A#5:2 C#6:2 E6:2 F#6:4',
        'G#6:4 E6:2 C#6:2 B5:2 C#6:2 E6:2 G#6:2',
        'G#6:4 E6:2 C#6:2 A5:2 B5:2 C#6:2 E6:2',
        'F#6:4 C#6:2 A5:2 F#5:2 A5:2 C#6:2 E6:2',
        'E6:4 F#6:2 E6:2 D#6:4 B5:4',
      ),
      harm: bars(
        thread('B4 E5 G#5 E5'),
        thread('A#4 C#5 E5 C#5'),
        thread('B4 E5 G#5 E5'),
        thread('A#4 C#5 E5 C#5 A#4 C#5 F#5 C#5'),
        thread('G#4 B4 E5 B4'),
        thread('G#4 C#5 E5 C#5'),
        thread('A4 C#5 E5 C#5'),
        thread('A4 B4 E5 B4 A4 B4 D#5 B4'),
      ),
      bass: bars(
        eighths('E2', 'B2'),
        eighths('E2', 'F#2'),
        eighths('E2', 'B2'),
        eighths('E2', 'F#2'),
        eighths('C#3', 'G#2'),
        eighths('A2', 'E2'),
        eighths('F#2', 'C#3'),
        eighths('B2', 'F#2'),
      ),
      drums: drums(dr('k-h-s-h-k-hhs-h-', 3), 'k-h-s-h-k-hhs-hh', dr('k-h-s-h-k-hhs-h-', 3), 'k-h-s-h-k-hhs-ss'),
    },
    B: {
      lead: blockLead,
      harm: shadow(blockLead, -5, 'E4', E_LYDIAN),
      bass: bars(
        eighths('A2', 'E2'),
        eighths('B2', 'F#2'),
        eighths('G#2', 'D#2'),
        eighths('C#3', 'G#2'),
        eighths('A2', 'E2'),
        eighths('B2', 'F#2'),
        'G#2:2 G#2:2 G#2:2 D#2:2 C#3:2 C#3:2 G#2:2 C#3:2',
        'F#2:2 F#2:2 F#2:2 C#3:2 B2:2 B2:2 F#2:2 B2:2',
      ),
      drums: drums(dr('khhhshhhkhhhshhh', 3), 'khhhshhhkhhhshss', dr('khhhshhhkhhhshhh', 3), 'khhhshhhkhkhssss'),
    },
  },
};
