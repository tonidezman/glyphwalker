import { midiToNote, noteToMidi } from '../notes';
import { formatMelodic, parseMelodic, type NoteEvent } from '../score';

/* Figures for Act III's tracks; they load with those tracks, in their own chunk. */

function mapNotes(src: string, f: (midi: number) => number): string {
  const move = (ev: NoteEvent | null): NoteEvent | null => ev && { midi: ev.midi.map(f), len: ev.len };
  return formatMelodic(parseMelodic(src, [], 'figure').map(move));
}

/** `src` moved by `semis` semitones. */
export function transpose(src: string, semis: number): string {
  return mapNotes(src, (m) => m + semis);
}

/**
 * `src` moved by `degrees` steps of a scale (semitones above `tonic`): a second voice that keeps
 * the first one's shape inside the key, the way a block selection edits every row alike.
 * A note outside the scale is a mistake in the track, so it throws.
 */
export function shadow(src: string, degrees: number, tonic: string, scale: readonly number[]): string {
  const root = noteToMidi(tonic);
  const n = scale.length;
  return mapNotes(src, (m) => {
    const rel = m - root;
    const degree = scale.indexOf(((rel % 12) + 12) % 12);
    if (degree < 0) throw new Error(`shadow: ${midiToNote(m)} is outside the scale`);
    const t = degree + degrees;
    const octave = Math.floor(rel / 12) + Math.floor(t / n);
    return root + octave * 12 + scale[((t % n) + n) % n];
  });
}

/** Eight notes on the off-sixteenths, cycling through `cell`: the second thread of a weave. */
export function thread(cell: string): string {
  const notes = cell.split(' ');
  return Array.from({ length: 8 }, (_, i) => `-:1 ${notes[i % notes.length]}:1`).join(' ');
}
