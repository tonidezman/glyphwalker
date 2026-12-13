import { arp, bars, dr, drums, eighths, pump } from '../patterns';
import type { TrackDef } from '../score';
import { transpose } from './figures';

/*
 * The Overwriter: E Phrygian (with the major third of its dominant), 176 bpm, the fastest
 * thing in the game, and it builds. Its motifs are words spelled in note names: D E F A C E,
 * then E F F A C E. A wakes in half time over a pulsing pedal; B erases at full speed, the
 * motif running in eighths over sixteenth arpeggios; C overwrites: the second word repeated a
 * semitone higher every bar for eight bars; D is the climax, the words torn into sixteenths
 * and flung up to the top of the range, until everything stops on one bar and starts again.
 */
const DEFACE = 'D5:2 E5:2 F5:4 A5:2 C6:2 E6:4';
const EFFACE = 'E5:2 F5:2 F5:2 A5:2 C6:4 E5:4';
const CLIMB = [0, 1, 2, 3, 4, 5, 6, 7];
/** Half a bar of the sixteenth-note pump. */
const half = (r: string, o: string): string => `${r}:1 ${r}:1 ${o}:1 ${r}:1 ${r}:1 ${r}:1 ${o}:1 ${r}:1`;

export const overwriter: TrackDef = {
  bpm: 176,
  lead: { duty: 25, vol: 0.5, gate: 0.85, vib: 8, echo: 0.2, detune: 12 },
  harm: { duty: 12, vol: 0.14, gate: 0.6, echo: 0.12 },
  bass: { vol: 0.62, gate: 0.62 },
  drumVol: 0.36,
  echoFeedback: 0.28,
  order: ['A', 'B', 'C', 'D'],
  sections: {
    A: {
      lead: bars(
        DEFACE,
        'F6:4 E6:2 C6:2 A5:8',
        DEFACE,
        'F6:4 D6:4 B5:4 G#5:4',
        'E5:2 F5:2 F5:4 A5:2 C6:2 E6:4',
        'F6:4 A6:4 G6:2 F6:2 E6:4',
        'G6:4 D6:4 F6:4 C6:4',
        'B5:4 G#5:4 E5:8',
      ),
      harm: bars(
        'E4+B4:8 E4+B4:8',
        'F4+A4+C5:8 F4+A4+C5:8',
        'E4+B4:8 E4+B4:8',
        'D4+F4+A4:8 E4+G#4+B4:8',
        'E4+B4:8 E4+B4:8',
        'F4+A4+C5:8 F4+A4+C5:8',
        'G4+B4+D5:8 F4+A4+C5:8',
        'E4+G#4+B4:16',
      ),
      bass: bars(
        eighths('E2', 'E3'),
        eighths('F2', 'F3'),
        eighths('E2', 'E3'),
        'D2:2 D2:2 D2:2 D3:2 E2:2 E2:2 E2:2 E3:2',
        eighths('E2', 'E3'),
        eighths('F2', 'F3'),
        'G2:2 G2:2 G2:2 G3:2 F2:2 F2:2 F2:2 F3:2',
        eighths('E2', 'B2'),
      ),
      drums: drums(dr('k---h-h-s---h-h-', 3), 'k---h-h-s---h-hh', dr('k---h-h-s---h-h-', 3), 'k---h-h-s-s-ssss'),
    },
    B: {
      lead: bars(
        '/2 D5 E5 F5 A5 C6 E6 C6 A5',
        '/2 E5 F5 A5 C6 F6 E6 C6 A5',
        '/2 D5 F5 A5 D6 F6 E6 D6 A5',
        'G#5:4 B5:4 E6:4 D6:4',
        '/2 C6 B5 A5 E5 C6 E6 A6 E6',
        '/2 A6 G6 F6 C6 A5 C6 F6 C6',
        '/2 D6 F6 A6 F6 G#6 E6 B5 G#5',
        'A5:4 C6:4 B5:4 G#5:4',
      ),
      harm: bars(
        arp('E4 B4 E5 B4'),
        arp('F4 A4 C5 A4'),
        arp('D4 F4 A4 F4'),
        arp('E4 G#4 B4 G#4'),
        arp('A4 C5 E5 C5'),
        arp('F4 A4 C5 A4'),
        `${arp('D4 F4 A4 F4', 1, 8)} ${arp('E4 G#4 B4 G#4', 1, 8)}`,
        `${arp('F4 A4 C5 A4', 1, 8)} ${arp('E4 G#4 B4 D5', 1, 8)}`,
      ),
      bass: bars(
        pump('E2', 'E3'),
        pump('F2', 'F3'),
        pump('D2', 'D3'),
        pump('E2', 'E3'),
        pump('A2', 'E2'),
        pump('F2', 'F3'),
        `${half('D2', 'D3')} ${half('E2', 'E3')}`,
        `${half('F2', 'F3')} ${half('E2', 'E3')}`,
      ),
      drums: drums(dr('k-hhs-hkk-hhs-hh', 3), 'k-hhs-hkk-hhs-ss', dr('k-hhs-hkk-hhs-hh', 3), 'k-hhs-hkk-ksssss'),
    },
    C: {
      lead: bars(...CLIMB.map((n) => transpose(EFFACE, n))),
      harm: bars(...CLIMB.map((n) => transpose(arp('E4 B4 E5 B4'), n))),
      bass: bars(
        pump('E2', 'E3'),
        pump('F2', 'F3'),
        pump('F#2', 'F#3'),
        pump('G2', 'G3'),
        pump('Ab2', 'Eb2'),
        pump('A2', 'E2'),
        pump('Bb2', 'F2'),
        pump('B2', 'F#2'),
      ),
      drums: drums(dr('kkhhs-hkk-hhs-hk', 3), 'kkhhs-hkk-hhs-ss', dr('kkhhs-hkk-hhs-hk', 3), 'kkhhs-hkk-ksssss'),
    },
    D: {
      lead: bars(
        'D5:1 E5:1 F5:1 A5:1 C6:1 E6:1 C6:1 A5:1 F5:1 E5:1 D5:1 E5:1 F5:1 A5:1 C6:1 E6:1',
        '/2 F6 E6 F6 A6 G6 F6 E6 C6',
        '/2 G6 F6 D6 B5 D6 G6 F6 D6',
        'C6:1 D6:1 E6:1 F6:1 A6:4 G6:1 F6:1 E6:1 D6:1 E6:1 F6:1 E6:1 C6:1',
        'E5:1 F5:1 F5:1 A5:1 C6:1 E6:1 C6:1 A5:1 E5:1 F5:1 F5:1 A5:1 C6:1 E6:3',
        '/2 F6 E6 D6 A5 D6 F6 A6 F6',
        'G6:1 F6:1 E6:1 C6:1 G6:1 F6:1 E6:1 C6:1 F#6:1 E6:1 D#6:1 B5:1 F#6:1 E6:1 D#6:1 B5:1',
        'E6:2 -:2 B5:2 -:2 G#5:2 -:2 E5:4',
      ),
      harm: bars(
        arp('E4 G#4 B4 E5'),
        arp('F4 A4 C5 F5'),
        arp('G4 B4 D5 G5'),
        arp('F4 A4 C5 F5'),
        arp('E4 G#4 B4 E5'),
        arp('D4 F4 A4 D5'),
        `${arp('C4 E4 G4 C5', 1, 8)} ${arp('B3 D#4 F#4 A4', 1, 8)}`,
        'E4+G#4+B4:2 -:2 E4+G#4+B4:2 -:10',
      ),
      bass: bars(
        pump('E2', 'E3'),
        pump('F2', 'F3'),
        pump('G2', 'G3'),
        pump('F2', 'F3'),
        pump('E2', 'E3'),
        pump('D2', 'D3'),
        `${half('C2', 'C3')} ${half('B2', 'F#2')}`,
        'E2:2 -:2 E2:2 -:2 E2:8',
      ),
      drums: drums(dr('kkhhs-hkk-hhs-hk', 3), 'kkhhs-hkk-khs-ss', dr('kkhhs-hkk-hhs-hk', 3), 'k---s---s-s-ssss'),
    },
  },
};
