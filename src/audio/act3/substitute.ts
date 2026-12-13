import { arp, bars, dr, drums } from '../patterns';
import type { TrackDef } from '../score';

/*
 * The Shifting Script: 100 bpm, lightly swung, and never in one key for long. Every chord swaps
 * one note of the last for its neighbour, so the harmony slides through eight keys and lands
 * where it began (A walks the octatonic P/R chain from C, B the hexatonic P/L chain from F).
 * Over it the lead says one sentence a bar and changes only the word the chord changed, as :s
 * would. In B the sentence comes back with its halves swapped, \2\1.
 */
type Triad = readonly [string, string, string];

/** The sentence: high, mid, low, mid, then the high word held and the low one to close. */
const say = ([lo, mid, hi]: Triad): string => `${hi}:3 ${mid}:1 ${lo}:2 ${mid}:2 ${hi}:4 ${lo}:4`;
/** The same sentence ending on a question: the high word held longer, then the middle one. */
const ask = ([lo, mid, hi]: Triad): string => `${hi}:3 ${mid}:1 ${lo}:2 ${mid}:2 ${hi}:6 ${mid}:2`;
/** B's sentence, and the same with its two halves swapped. */
const line = ([lo, mid, hi]: Triad): string => `${hi}:6 ${mid}:2 ${lo}:4 ${mid}:4`;
const swap = ([lo, mid, hi]: Triad): string => `${lo}:4 ${mid}:4 ${hi}:6 ${mid}:2`;
/** A pad struck on the downbeat and again just after the third beat. */
const pad = (t: Triad): string => `${t.join('+')}:10 ${t.join('+')}:6`;
/** The bass steps root, fifth, root, then comes back for the fifth after a breath. */
const step = (r: string, f: string): string => `${r}:4 ${f}:2 ${r}:2 -:2 ${r}:2 ${f}:4`;

// A: C, Cm, Eb, Ebm, Gb, F#m, A, Am (and back to C): words for the lead, a voicing for the pad
const A_WORDS: Triad[] = [
  ['G5', 'C6', 'E6'], ['G5', 'C6', 'Eb6'], ['G5', 'Bb5', 'Eb6'], ['Gb5', 'Bb5', 'Eb6'],
  ['Gb5', 'Bb5', 'Db6'], ['F#5', 'A5', 'C#6'], ['E5', 'A5', 'C#6'], ['E5', 'A5', 'C6'],
];
const A_PADS: Triad[] = [
  ['E4', 'G4', 'C5'], ['Eb4', 'G4', 'C5'], ['Eb4', 'G4', 'Bb4'], ['Eb4', 'Gb4', 'Bb4'],
  ['Db4', 'Gb4', 'Bb4'], ['C#4', 'F#4', 'A4'], ['C#4', 'E4', 'A4'], ['C4', 'E4', 'A4'],
];
// B: F, Fm, Db, C#m, A, Am, F, then G7 home to C
const B_WORDS: Triad[] = [
  ['F5', 'A5', 'C6'], ['F5', 'Ab5', 'C6'], ['F5', 'Ab5', 'Db6'], ['E5', 'G#5', 'C#6'],
  ['E5', 'A5', 'C#6'], ['E5', 'A5', 'C6'], ['F5', 'A5', 'C6'],
];
const B_CHORDS: Triad[] = [
  ['F4', 'A4', 'C5'], ['F4', 'Ab4', 'C5'], ['F4', 'Ab4', 'Db5'], ['E4', 'G#4', 'C#5'],
  ['E4', 'A4', 'C#5'], ['E4', 'A4', 'C5'], ['F4', 'A4', 'C5'],
];

export const substitute: TrackDef = {
  bpm: 100,
  swing: 0.1,
  lead: { duty: 25, vol: 0.48, gate: 0.85, vib: 6, echo: 0.35 },
  harm: { duty: 50, vol: 0.12, gate: 0.92, attack: 0.03, echo: 0.3 },
  bass: { vol: 0.58, gate: 0.8 },
  drumVol: 0.26,
  echoFeedback: 0.35,
  order: ['A', 'B'],
  sections: {
    A: {
      lead: bars(...A_WORDS.map((w, i) => (i % 2 ? ask(w) : say(w)))),
      harm: bars(...A_PADS.map(pad)),
      bass: bars(
        step('C3', 'G2'),
        step('C3', 'G2'),
        step('Eb3', 'Bb2'),
        step('Eb3', 'Bb2'),
        step('Gb2', 'Db3'),
        step('F#2', 'C#3'),
        step('A2', 'E2'),
        step('A2', 'E3'),
      ),
      drums: drums(dr('k-h-s-hhk-h-s-h-', 3), 'k-h-s-hhk-h-s-hh', dr('k-h-s-hhk-h-s-h-', 3), 'k-h-s-hhk-hss-ss'),
    },
    B: {
      lead: bars(...B_WORDS.map((w, i) => (i % 2 ? swap(w) : line(w))), 'B5:4 D6:4 G6:6 F6:2'),
      harm: bars(...B_CHORDS.map(([a, b, c]) => arp(`${a} ${b} ${c} ${b}`, 2)), arp('F4 G4 B4 D5', 2)),
      bass: bars(
        step('F2', 'C3'),
        step('F2', 'C3'),
        step('Db3', 'Ab2'),
        step('C#3', 'G#2'),
        step('A2', 'E2'),
        step('A2', 'E2'),
        step('F2', 'C3'),
        'G2:4 D3:2 G2:2 -:2 G2:2 D3:2 B2:2',
      ),
      drums: drums(dr('k--hs-hhk--hs-h-', 3), 'k--hs-hhk--hs-hh', dr('k--hs-hhk--hs-h-', 3), 'k--hs-hhk-s-s-ss'),
    },
  },
};
