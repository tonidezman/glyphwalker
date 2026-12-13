import { describe, expect, it } from 'vitest';
import { ACT2_TRACKS } from '../src/audio/act2';
import { ACT3_TRACKS } from '../src/audio/act3';
import { shadow, thread, transpose } from '../src/audio/act3/figures';
import { E_LYDIAN } from '../src/audio/act3/select';
import { midiToNote } from '../src/audio/notes';
import { canon } from '../src/audio/patterns';
import { formatMelodic, parseDrums, parseMelodic, STEPS_PER_BAR, type NoteEvent } from '../src/audio/score';
import { TRACKS } from '../src/audio/tracks';

describe('formatMelodic', () => {
  it('writes back what parseMelodic read', () => {
    for (const src of [
      'C5:4 -:2 E5:2 /2 G5 A5 - B5 | C4+E4+G4:16',
      '/2 D5 - F5 A5 - G5 F5 E5 | -:16',
      'Bb3:3 F#4:5 Eb5:8',
    ]) {
      const steps = parseMelodic(src, [], 'src');
      expect(parseMelodic(formatMelodic(steps), [], 'again')).toEqual(steps);
    }
  });

  it('cuts a note at the bar line and where the next note starts', () => {
    expect(formatMelodic([{ midi: [72], len: 20 }, ...Array<null>(31)])).toBe('C5:16 | -:16');
    const crowded = [{ midi: [72], len: 8 }, null, { midi: [74], len: 14 }, ...Array<null>(13)];
    expect(formatMelodic(crowded)).toBe('C5:2 D5:14');
  });
});

describe('canon', () => {
  it('delays the leader, wrapping its end around to the start', () => {
    expect(canon('C5:4 D5:4 E5:4 F5:4', 4)).toBe('F5:4 C5:4 D5:4 E5:4');
    expect(canon('C5:4 D5:4 E5:4 F5:4', 4, -12)).toBe('F4:4 C4:4 D4:4 E4:4');
  });

  it('keeps whole bars when notes cross the bar line', () => {
    const follower = canon('C5:8 D5:8 | E5:16', 4, 7);
    expect(follower).toBe('-:4 G5:8 A5:4 | -:4 B5:12');
    expect(parseMelodic(follower, [], 'f')).toHaveLength(32);
  });

  it('gives the Echo Vale its answers: the call one bar later, an octave down', () => {
    const { A, B } = ACT2_TRACKS.vale.sections;
    expect(A.harm).toBe(canon(A.lead, STEPS_PER_BAR, -12));
    expect(B.harm).toBe(canon(B.lead, 4, -12));
    const lead = parseMelodic(A.lead, [], 'lead');
    const harm = parseMelodic(A.harm, [], 'harm');
    lead.forEach((ev, i) => {
      if (ev) expect(harm[(i + STEPS_PER_BAR) % lead.length]?.midi).toEqual(ev.midi.map((m) => m - 12));
    });
  });
});

describe('every section of every track', () => {
  for (const [name, def] of Object.entries({ ...TRACKS, ...ACT3_TRACKS })) {
    it(`${name}: channels are whole bars of equal length and every note parses`, () => {
      for (const [key, sec] of Object.entries(def.sections)) {
        const errors: string[] = [];
        const lens = [
          parseMelodic(sec.lead, errors, `${key}.lead`).length,
          parseMelodic(sec.harm, errors, `${key}.harm`).length,
          parseMelodic(sec.bass, errors, `${key}.bass`).length,
          parseDrums(sec.drums, errors, `${key}.drums`).length,
        ];
        expect(errors).toEqual([]);
        expect(new Set(lens).size, `${name}.${key} lengths ${lens.join('/')}`).toBe(1);
        expect(lens[0] % STEPS_PER_BAR).toBe(0);
      }
      for (const key of def.order) expect(def.sections[key], key).toBeDefined();
    });
  }

  it('Act II and Act III tracks each have an A and a B section', () => {
    for (const def of [...Object.values(ACT2_TRACKS), ...Object.values(ACT3_TRACKS)]) {
      expect(def.order).toContain('A');
      expect(def.order).toContain('B');
    }
  });
});

describe('Act III figures', () => {
  it('transpose moves every note and keeps the rhythm', () => {
    expect(transpose('C5:4 -:4 E5+G5:8', 2)).toBe('D5:4 -:4 F#5+A5:8');
  });

  it('shadow moves a line by steps of a scale, crossing octaves, and refuses notes outside it', () => {
    const C_MAJOR = [0, 2, 4, 5, 7, 9, 11];
    expect(shadow('C5:4 D5:4 E5:4 B5:4', -2, 'C4', C_MAJOR)).toBe('A4:4 B4:4 C5:4 G5:4');
    expect(shadow('B4:8 C5:8', 1, 'C4', C_MAJOR)).toBe('C5:8 D5:8');
    expect(() => shadow('C#5:16', 1, 'C4', C_MAJOR)).toThrow(/outside the scale/);
  });

  it('thread puts eight notes on the off-sixteenths', () => {
    const steps = parseMelodic(thread('E5 B4'), [], 'thread');
    expect(steps).toHaveLength(STEPS_PER_BAR);
    steps.forEach((ev, i) => expect(ev !== null, `step ${i}`).toBe(i % 2 === 1));
  });
});

describe('Act III tracks say what they mean', () => {
  const events = (src: string): NoteEvent[] => parseMelodic(src, [], 'src').filter((e): e is NoteEvent => e !== null);
  const letters = (src: string): string[] => events(src).map((e) => midiToNote(e.midi[0]).replace(/\d/, ''));
  const barsOf = (src: string): (NoteEvent | null)[][] => {
    const steps = parseMelodic(src, [], 'src');
    return Array.from({ length: steps.length / STEPS_PER_BAR }, (_, b) => steps.slice(b * 16, b * 16 + 16));
  };
  const pitchClasses = (bar: (NoteEvent | null)[]): Set<number> =>
    new Set(bar.flatMap((e) => (e ? e.midi.map((m) => m % 12) : [])));

  it('the Undertext spells its facade, F A C A D E, in the lead and then from below in the bass', () => {
    const { A, C } = ACT3_TRACKS.undertext.sections;
    expect(letters(A.lead).slice(0, 6)).toEqual(['F', 'A', 'C', 'A', 'D', 'E']);
    expect(letters(C.bass).slice(0, 6)).toEqual(['F', 'A', 'C', 'A', 'D', 'E']);
  });

  it('the Overwriter speaks in words, D E F A C E and E F F A C E, and climbs a semitone a bar to overwrite', () => {
    const { A, C } = ACT3_TRACKS.overwriter.sections;
    expect(letters(A.lead).slice(0, 6)).toEqual(['D', 'E', 'F', 'A', 'C', 'E']);
    const climb = barsOf(C.lead);
    expect(letters(formatMelodic(climb[0]))).toEqual(['E', 'F', 'F', 'A', 'C', 'E']);
    for (let b = 1; b < climb.length; b++) {
      expect(climb[b].map((e) => e && e.midi[0] - 1)).toEqual(climb[b - 1].map((e) => e && e.midi[0]));
    }
  });

  it('the Shifting Script swaps one note of each chord for a neighbour, all the way round', () => {
    const { A, B } = ACT3_TRACKS.substitute.sections;
    const swapsOneNote = (from: Set<number>, to: Set<number>): void => {
      const gone = [...from].filter((p) => !to.has(p));
      const added = [...to].filter((p) => !from.has(p));
      expect(gone).toHaveLength(1);
      expect(added).toHaveLength(1);
      const moved = Math.abs(gone[0] - added[0]);
      expect(Math.min(moved, 12 - moved)).toBeLessThanOrEqual(2);
    };
    const chain = barsOf(A.harm).map(pitchClasses);
    chain.forEach((chord, i) => swapsOneNote(chord, chain[(i + 1) % chain.length]));
    const chainB = barsOf(B.harm).map(pitchClasses).slice(0, 7);
    for (let i = 1; i < chainB.length; i++) swapsOneNote(chainB[i - 1], chainB[i]);
  });

  it('the Shifting Script keeps its sentence: the lead changes notes, never its rhythm', () => {
    const rhythm = (bar: (NoteEvent | null)[]): string => bar.map((e) => (e ? e.len : '.')).join(' ');
    const lead = barsOf(ACT3_TRACKS.substitute.sections.A.lead);
    for (let b = 2; b < lead.length; b++) expect(rhythm(lead[b]), `bar ${b + 1}`).toBe(rhythm(lead[b - 2]));
  });

  it("the Lattice's block: in B the harmony is the lead a sixth below, in step, inside the key", () => {
    const { B } = ACT3_TRACKS.select.sections;
    expect(B.harm).toBe(shadow(B.lead, -5, 'E4', E_LYDIAN));
    const lead = parseMelodic(B.lead, [], 'lead');
    const harm = parseMelodic(B.harm, [], 'harm');
    lead.forEach((ev, i) => {
      if (!ev) return expect(harm[i]).toBeNull();
      expect([8, 9]).toContain(ev.midi[0] - harm[i]!.midi[0]);
    });
  });

  it("the Foundry's press strikes in the same rhythm on every bar, on that bar's own chord", () => {
    const { A, B } = ACT3_TRACKS.normal.sections;
    const strikes = (bar: (NoteEvent | null)[]): string => bar.map((e) => (e ? 'x' : '-')).join('');
    for (const bar of [...barsOf(A.harm), ...barsOf(B.harm)]) expect(strikes(bar)).toBe('xxx-xxx-xxx-xxx-');
  });
});
