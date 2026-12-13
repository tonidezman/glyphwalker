import { arp, bars, drums } from '../patterns';
import type { TrackDef } from '../score';

/*
 * The Undertext: C, 76 bpm, the hum beneath the world. A low C is held like an organ pedal while
 * the chords above it change, and the lead spells its motif in note names: F A C A D E, the
 * facade the world was. A reads it again in a stranger light (the same shape over A-flat, the
 * borrowed chord of wonder); B walks out from under the pedal; in C the facade sinks into the
 * bass and is read from below. The hub is visited often, so A comes round twice.
 */
export const undertext: TrackDef = {
  bpm: 76,
  lead: { duty: 50, vol: 0.28, gate: 0.94, attack: 0.03, vib: 7, echo: 0.5 },
  harm: { duty: 12, vol: 0.14, gate: 0.6, echo: 0.55 },
  bass: { vol: 0.56, gate: 0.96 },
  drumVol: 0.2,
  echoFeedback: 0.45,
  order: ['A', 'B', 'A', 'C'],
  sections: {
    A: {
      lead: bars(
        'F5:2 A5:2 C6:4 A5:2 D6:2 E6:4',
        'D6:6 C6:2 G5:8',
        'Eb5:2 G5:2 Bb5:4 G5:2 C6:2 D6:4',
        'C6:6 Bb5:2 F5:8',
        'F5:2 A5:2 C6:4 A5:2 D6:2 E6:2 G6:2',
        'A6:6 G6:2 E6:4 C6:4',
        'C6:4 Eb6:4 D6:4 Bb5:4',
        'C6:8 G5:4 E5:4',
      ),
      harm: bars(
        arp('C4 F4 A4 E5', 2),
        arp('C4 G4 D5 E5', 2),
        arp('Eb4 Ab4 C5 G5', 2),
        arp('D4 F4 Bb4 C5', 2),
        arp('C4 F4 A4 E5', 2),
        arp('C4 G4 A4 E5', 2),
        `${arp('Eb4 Ab4 C5 G5', 2, 8)} ${arp('D4 F4 Bb4 D5', 2, 8)}`,
        `${arp('C4 F4 G4 D5', 2, 8)} ${arp('C4 E4 G4 D5', 2, 8)}`,
      ),
      bass: bars('C2:16', 'C2:12 G2:4', 'C2:16', 'C2:12 Bb2:4', 'C2:16', 'C2:12 G2:4', 'C2:16', 'C2:8 G2:8'),
      drums: drums(
        'w---------h-----',
        'k-----k---h-----',
        'w---------h-----',
        'k-----k---h---h-',
        'w---------h-----',
        'k-----k---h-----',
        'w---------h-----',
        'k-----k---h-h-h-',
      ),
    },
    B: {
      lead: bars(
        '/2 E5 A5 C6 E6:4 D6 C6 A5',
        'B5:6 A5:2 E5:8',
        '/2 F5 A5 C6 E6:4 F6 E6 C6',
        'D6:6 C6:2 B5:8',
        '/2 G5 B5 D6 G6:4 F#6 E6 D6',
        'E6:6 C6:2 A5:4 B5:4',
        'A5:4 D6:4 E6:4 F6:4',
        'G6:6 F6:2 D6:4 G5:4',
      ),
      harm: bars(
        arp('A3 E4 G4 C5', 2),
        arp('A3 C4 E4 B4', 2),
        arp('F4 A4 C5 E5', 2),
        `${arp('G3 C4 D4 G4', 2, 8)} ${arp('G3 B3 D4 G4', 2, 8)}`,
        arp('G3 B3 D4 F#4', 2),
        arp('G3 C4 E4 B4', 2),
        arp('A3 D4 F4 E5', 2),
        `${arp('G3 C4 F4 D5', 2, 8)} ${arp('G3 B3 F4 D5', 2, 8)}`,
      ),
      bass: bars('A2:8 E2:8', 'F2:8 C3:8', 'D2:8 A2:8', 'G2:8 D2:8', 'E2:8 B2:8', 'A2:8 E2:8', 'Bb2:8 F2:8', 'G2:12 D2:4'),
      drums: drums(
        'k-----k---h---h-',
        'k---------h---h-',
        'k-----k---h---h-',
        'w---------h-h---',
        'k-----k---h---h-',
        'k---------h---h-',
        'k-----k---h---h-',
        'w---------h-h-h-',
      ),
    },
    C: {
      lead: bars('A5:12 C6:4', 'E6:12 D6:4', 'D6:12 Bb5:4', 'C6:8 D6:4 E6:4', 'F6:12 E6:4', 'D6:12 A5:4', 'C6:8 D6:8', 'C6:8 B5:4 G5:4'),
      harm: bars(
        arp('A4 C5 E5 G5', 2),
        arp('F4 A4 C5 E5', 2),
        arp('G4 Bb4 D5 F5', 2),
        `${arp('G4 C5 D5 G5', 2, 8)} ${arp('G4 C5 E5 G5', 2, 8)}`,
        arp('A4 C5 E5 G5', 2),
        arp('F4 A4 C5 E5', 2),
        `${arp('Ab4 C5 Eb5 G5', 2, 8)} ${arp('Bb4 D5 F5 A5', 2, 8)}`,
        `${arp('G4 C5 F5 D5', 2, 8)} ${arp('G4 B4 F5 D5', 2, 8)}`,
      ),
      // the facade read from below: F A C, A D E, then the same shape from E-flat
      bass: bars(
        'F2:4 A2:4 C3:8',
        'A2:4 D3:4 E3:8',
        'Eb2:4 G2:4 Bb2:8',
        'G2:4 C3:4 D3:8',
        'F2:4 A2:4 C3:8',
        'A2:4 D3:4 E3:8',
        'Ab2:8 Bb2:8',
        'G2:12 D2:4',
      ),
      drums: drums(
        'w---------------',
        '--------h-------',
        'w---------------',
        '--------h---h---',
        'w---------------',
        '--------h-------',
        'w---------------',
        'k-----k---h-h-h-',
      ),
    },
  },
};
