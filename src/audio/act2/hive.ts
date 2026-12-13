import { arp, bars, cog, dr, drums } from '../patterns';
import type { TrackDef } from '../score';

/*
 * The Hive: G minor, 126 bpm, all clockwork. Loops within loops: a three-note buzz cycles inside
 * every bar, the bass turns a six-step cog, and in A one recorded figure is replayed a step lower
 * on each new chord, the way a macro runs again; in B the lead turns three-step cells of its own.
 */
export const hive: TrackDef = {
  bpm: 126,
  lead: { duty: 25, vol: 0.44, gate: 0.72, vib: 4, echo: 0.15, detune: 14 },
  harm: { duty: 12, vol: 0.12, gate: 0.55, echo: 0.1 },
  bass: { vol: 0.6, gate: 0.55 },
  drumVol: 0.3,
  echoFeedback: 0.25,
  order: ['A', 'B'],
  sections: {
    A: {
      lead: bars(
        'D6:2 Bb5:1 G5:1 D6:2 Bb5:1 G5:1 C6:2 A5:2 Bb5:4',
        'G5:1 A5:1 Bb5:1 C6:1 D6:4 F6:2 D6:2 C6:4',
        'C6:2 A5:1 F5:1 C6:2 A5:1 F5:1 Bb5:2 G5:2 A5:4',
        'F5:1 G5:1 A5:1 Bb5:1 C6:4 Eb6:2 C6:2 Bb5:4',
        'Bb5:2 G5:1 Eb5:1 Bb5:2 G5:1 Eb5:1 Ab5:2 F5:2 G5:4',
        'Eb5:1 F5:1 G5:1 Ab5:1 Bb5:4 D6:2 C6:2 Bb5:4',
        'A5:2 F#5:1 D5:1 A5:2 F#5:1 D5:1 G5:2 E5:2 F#5:4',
        'D6:1 Eb6:1 D6:1 C#6:1 D6:1 Eb6:1 D6:1 C#6:1 D6:4 C6:2 A5:2',
      ),
      harm: bars(
        arp('G4 Bb4 D5'),
        arp('G4 Bb4 D5'),
        arp('F4 A4 C5'),
        arp('F4 A4 Eb5'),
        arp('Eb4 G4 Bb4'),
        arp('Eb4 G4 D5'),
        arp('D4 F#4 A4'),
        arp('D4 F#4 C5'),
      ),
      bass: bars(
        cog('G2', 'D3'),
        cog('G2', 'D3'),
        cog('F2', 'C3'),
        cog('F2', 'C3'),
        cog('Eb2', 'Bb2'),
        cog('Eb2', 'Bb2'),
        cog('D2', 'A2'),
        cog('D2', 'A2'),
      ),
      drums: drums(dr('k-hhs-hkk-hhs-hh', 7), 'k-hhs-hkk-s-ssss'),
    },
    B: {
      lead: bars(
        'G5:2 Bb5:1 G5:2 Bb5:1 G5:2 Bb5:1 G5:2 Bb5:1 Eb6:4',
        'A5:2 C6:1 A5:2 C6:1 A5:2 C6:1 A5:2 C6:1 F6:4',
        'Bb5:2 D6:1 Bb5:2 D6:1 Bb5:2 D6:1 Bb5:2 D6:1 G6:4',
        'G6:3 F6:3 D6:3 Bb5:3 A5:4',
        'Eb5:2 G5:1 Eb5:2 G5:1 Eb5:2 G5:1 Eb5:2 G5:1 C6:4',
        'F#5:2 A5:1 F#5:2 A5:1 F#5:2 A5:1 F#5:2 A5:1 D6:4',
        'G5:3 Bb5:3 D6:3 G6:3 F6:4',
        'F#6:3 D6:3 A5:3 F#5:3 C6:4',
      ),
      harm: bars(
        arp('Eb4 G4 Bb4'),
        arp('F4 A4 C5'),
        arp('G4 Bb4 D5'),
        arp('G4 Bb4 D5'),
        arp('G4 C5 Eb5'),
        arp('F#4 A4 D5'),
        arp('G4 Bb4 D5'),
        arp('F#4 A4 C5'),
      ),
      bass: bars(
        cog('Eb2', 'Bb2'),
        cog('F2', 'C3'),
        cog('G2', 'D3'),
        cog('G2', 'D3'),
        cog('C3', 'G2'),
        cog('D2', 'A2'),
        cog('G2', 'D3'),
        cog('D2', 'A2'),
      ),
      drums: drums(dr('k-hhs-hkk-hhs-hh', 3), 'k-hhs-hkk-hhsshh', dr('k-hhs-hkk-hhs-hh', 3), 'kkhhs-hkk-s-ssss'),
    },
  },
};
