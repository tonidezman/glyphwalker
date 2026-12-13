import { arp, bars, drums, hold } from '../patterns';
import type { TrackDef } from '../score';

/*
 * Lantern Lake: D-flat major, 80 bpm, at dusk. A searching melody asks the same question higher
 * each time and stops on the ninth, the sharp eleventh or the suspended fourth instead of home;
 * the harmony ripples like lamplight on still water, and the surf only laps.
 */
export const lake: TrackDef = {
  bpm: 80,
  lead: { duty: 50, vol: 0.3, gate: 0.92, attack: 0.03, vib: 8, echo: 0.5 },
  harm: { duty: 25, vol: 0.09, gate: 0.45, echo: 0.55 },
  bass: { vol: 0.55, gate: 0.95 },
  drumVol: 0.16,
  echoFeedback: 0.48,
  order: ['A', 'B'],
  sections: {
    A: {
      lead: bars(
        'Ab5:4 Bb5:2 C6:2 Eb6:8',
        'Db6:6 C6:2 Bb5:8',
        'Ab5:4 Bb5:2 C6:2 F6:8',
        'Eb6:6 Db6:2 Bb5:8',
        'F5:4 Ab5:2 Bb5:2 Db6:8',
        'C6:6 Bb5:2 F5:8',
        'Gb5:4 Ab5:2 Bb5:2 Db6:4 Eb6:4',
        'Db6:12 -:4',
      ),
      harm: bars(
        arp('Db4 Ab4 C5 F5 C5 Ab4', 2),
        arp('Bb3 Db4 F4 Bb4 F4 Db4', 2),
        arp('Db4 Ab4 C5 F5 C5 Ab4', 2),
        arp('Eb4 Bb4 Db5 Gb5 Db5 Bb4', 2),
        arp('Db4 F4 Ab4 Db5 Ab4 F4', 2),
        arp('Bb3 Db4 F4 Bb4 F4 Db4', 2),
        arp('Eb4 Gb4 Bb4 Db5 Bb4 Gb4', 2),
        arp('Eb4 Ab4 Db5 Gb5 Db5 Ab4', 2),
      ),
      bass: bars(
        'Db3:8 Ab2:8',
        'Gb2:8 Db3:8',
        'Db3:8 Ab2:8',
        'Eb2:8 Bb2:8',
        'Bb2:8 F2:8',
        'Gb2:8 Db3:8',
        'Eb2:8 Bb2:8',
        'Ab2:8 Eb2:8',
      ),
      drums: drums(
        'w-------h-------',
        'k-------h-----h-',
        'w-------h-------',
        'k-------h-----h-',
        'w-------h-------',
        'k-------h-----h-',
        'w-------h-------',
        'k-------h---h-h-',
      ),
    },
    B: {
      lead: bars(
        '/2 Bb5 Db6 F6:4 Eb6 Db6 Bb5:4',
        '/2 Ab5 C6 Eb6:4 Db6 C6 Ab5:4',
        '/2 Gb5 Bb5 Db6:4 C6 Bb5 Gb5:4',
        'F5:12 -:4',
        '/2 Bb5 Db6 F6:4 Ab6:6 Gb6',
        'F6:6 Eb6:2 C6:8',
        'Db6:4 C6:2 Bb5:2 F5:4 Ab5:4',
        'Bb5:4 Db6:4 C6:4 Eb6:4',
      ),
      harm: bars(
        arp('Bb3 Db4 F4 Bb4 F4 Db4', 2),
        arp('C4 F4 Ab4 Eb5 Ab4 F4', 2),
        arp('Bb3 Eb4 Gb4 Db5 Gb4 Eb4', 2),
        arp('Db4 F4 Ab4 Db5 Ab4 F4', 2),
        arp('Bb3 Db4 F4 Bb4 F4 Db4', 2),
        arp('C4 Eb4 Ab4 C5 Ab4 Eb4', 2),
        arp('Db4 F4 Bb4 Db5 Bb4 F4', 2),
        `${arp('Db4 Eb4 Ab4 Eb4', 2, 8)} ${arp('C4 Eb4 Gb4 Eb4', 2, 8)}`,
      ),
      bass: bars(
        'Gb2:8 Db3:8',
        'F2:8 Ab2:8',
        'Eb2:8 Bb2:8',
        'F2:8 Ab2:8',
        'Gb2:8 Db3:8',
        'Ab2:8 Eb2:8',
        'Bb2:8 F2:8',
        hold('Ab2'),
      ),
      drums: drums(
        'w-------h---h---',
        'k-------h-----h-',
        'k-------h---h---',
        'k-------h-----h-',
        'w-------h---h---',
        'k-------h-----h-',
        'k-------h---h---',
        'k-------h---w---',
      ),
    },
  },
};
