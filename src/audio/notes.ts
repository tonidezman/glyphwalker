const SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

/** "C4" -> 60, "F#5" -> 78, "Bb2" -> 46. Throws on malformed names. */
export function noteToMidi(name: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`Bad note name: "${name}"`);
  const accidental = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return SEMITONE[m[1]] + accidental + (parseInt(m[3], 10) + 1) * 12;
}

/** 60 -> "C4", 70 -> "Bb4": the inverse of noteToMidi, spelling black keys as C# Eb F# Ab Bb. */
export function midiToNote(midi: number): string {
  return `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function noteFreq(name: string): number {
  return midiToFreq(noteToMidi(name));
}
