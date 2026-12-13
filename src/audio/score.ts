import { midiToNote, noteToMidi } from './notes';

/*
 * The step sequencer's notation. One step = a 16th note, 16 steps per bar.
 *
 * Melodic channel notation (whitespace separated tokens):
 *   C5        note, default length
 *   C5:4      note lasting 4 steps
 *   C4+E4:2   chord (all notes sound together)
 *   -  / -:4  rest
 *   /2        set the default length for the rest of this bar
 *   |         bar line (every bar must total exactly 16 steps; default length resets to 1)
 *
 * Drum channel notation: one character per step, `|` between bars.
 *   k kick · s snare · h closed hat · o open hat · w soft noise swell · - rest
 */

export const STEPS_PER_BAR = 16;

export interface VoiceCfg {
  /** Pulse duty cycle in percent. */
  duty: 50 | 25 | 12;
  vol: number;
  /** Fraction of the note length that is actually held (staccato < 1). */
  gate: number;
  attack?: number;
  /** Vibrato depth in cents, applied to longer notes. */
  vib?: number;
  /** Echo send level 0..1. */
  echo?: number;
  /** Adds a second, slightly detuned oscillator (cents) for warmth. */
  detune?: number;
}

export interface SectionDef {
  lead: string;
  harm: string;
  bass: string;
  drums: string;
}

export interface TrackDef {
  bpm: number;
  /** 8th-note swing amount, 0..0.3 (fraction of an 8th). */
  swing?: number;
  lead: VoiceCfg;
  harm: VoiceCfg;
  bass: { vol: number; gate: number };
  drumVol: number;
  echoFeedback?: number;
  sections: Record<string, SectionDef>;
  order: string[];
}

export interface NoteEvent {
  midi: number[];
  len: number;
}

export interface StepEvents {
  lead?: NoteEvent;
  harm?: NoteEvent;
  bass?: NoteEvent;
  drum?: string;
}

export interface CompiledTrack {
  steps: StepEvents[];
  length: number;
}

const DRUM_CHARS = 'kshow-';

/** Parse a melodic channel into one slot per step. Collects errors instead of throwing. */
export function parseMelodic(src: string, errors: string[], where: string): (NoteEvent | null)[] {
  const steps: (NoteEvent | null)[] = [];
  let barStart = 0;
  let barNo = 1;
  let defLen = 1;
  const closeBar = (): void => {
    const n = steps.length - barStart;
    if (n !== STEPS_PER_BAR) errors.push(`${where}: bar ${barNo} has ${n} steps (expected ${STEPS_PER_BAR})`);
    barStart = steps.length;
    barNo++;
    defLen = 1;
  };
  for (const tok of src.split(/\s+/)) {
    if (!tok) continue;
    if (tok === '|') {
      closeBar();
      continue;
    }
    if (tok[0] === '/') {
      const n = parseInt(tok.slice(1), 10);
      if (!(n > 0)) errors.push(`${where}: bad length directive "${tok}"`);
      else defLen = n;
      continue;
    }
    const [head, lenStr] = tok.split(':');
    const len = lenStr === undefined ? defLen : parseInt(lenStr, 10);
    if (!(len > 0)) {
      errors.push(`${where}: bad length in "${tok}"`);
      continue;
    }
    let ev: NoteEvent | null = null;
    if (head !== '-') {
      try {
        ev = { midi: head.split('+').map(noteToMidi), len };
      } catch (e) {
        errors.push(`${where}: ${(e as Error).message}`);
      }
    }
    steps.push(ev);
    for (let i = 1; i < len; i++) steps.push(null);
  }
  if (steps.length > barStart) closeBar();
  return steps;
}

/**
 * Write per-step slots back as notation (the inverse of parseMelodic). A note is cut where the
 * next note starts or at the bar line, whichever comes first; what it loses becomes rest.
 */
export function formatMelodic(steps: readonly (NoteEvent | null)[]): string {
  const bars: string[] = [];
  for (let start = 0; start < steps.length; start += STEPS_PER_BAR) {
    const end = Math.min(start + STEPS_PER_BAR, steps.length);
    const toks: string[] = [];
    let i = start;
    while (i < end) {
      let next = i + 1;
      while (next < end && !steps[next]) next++;
      const ev = steps[i];
      if (ev) {
        const len = Math.min(ev.len, next - i);
        toks.push(`${ev.midi.map(midiToNote).join('+')}:${len}`);
        i += len;
      } else {
        toks.push(`-:${next - i}`);
        i = next;
      }
    }
    bars.push(toks.join(' '));
  }
  return bars.join(' | ');
}

export function parseDrums(src: string, errors: string[], where: string): string[] {
  const steps: string[] = [];
  src
    .replace(/\s+/g, '')
    .split('|')
    .forEach((bar, i) => {
      if (bar.length !== STEPS_PER_BAR) {
        errors.push(`${where}: bar ${i + 1} has ${bar.length} steps (expected ${STEPS_PER_BAR})`);
      }
      for (const ch of bar) {
        if (!DRUM_CHARS.includes(ch)) errors.push(`${where}: unknown drum "${ch}"`);
        steps.push(ch);
      }
    });
  return steps;
}

/** Compile a track into per-step events. `errors` receives any data problems. */
export function compileTrack(def: TrackDef, errors: string[] = [], name = 'track'): CompiledTrack {
  const steps: StepEvents[] = [];
  for (const key of def.order) {
    const sec = def.sections[key];
    if (!sec) {
      errors.push(`${name}: unknown section "${key}"`);
      continue;
    }
    const where = `${name}.${key}`;
    const lead = parseMelodic(sec.lead, errors, `${where}.lead`);
    const harm = parseMelodic(sec.harm, errors, `${where}.harm`);
    const bass = parseMelodic(sec.bass, errors, `${where}.bass`);
    const drm = parseDrums(sec.drums, errors, `${where}.drums`);
    const n = lead.length;
    if (harm.length !== n || bass.length !== n || drm.length !== n) {
      errors.push(
        `${where}: channel lengths differ (lead ${lead.length}, harm ${harm.length}, bass ${bass.length}, drums ${drm.length})`,
      );
    }
    const len = Math.max(lead.length, harm.length, bass.length, drm.length);
    for (let i = 0; i < len; i++) {
      const ev: StepEvents = {};
      if (lead[i]) ev.lead = lead[i]!;
      if (harm[i]) ev.harm = harm[i]!;
      if (bass[i]) ev.bass = bass[i]!;
      if (drm[i] && drm[i] !== '-') ev.drum = drm[i];
      steps.push(ev);
    }
  }
  return { steps, length: steps.length };
}

/** Returns a list of problems with a track's data (empty when valid). */
export function validateTrack(name: string, def: TrackDef): string[] {
  const errors: string[] = [];
  const compiled = compileTrack(def, errors, name);
  if (compiled.length === 0) errors.push(`${name}: empty track`);
  if (compiled.length % STEPS_PER_BAR !== 0) errors.push(`${name}: length is not a whole number of bars`);
  const range = (ch: 'lead' | 'harm' | 'bass', lo: number, hi: number): void => {
    compiled.steps.forEach((s, i) => {
      for (const m of s[ch]?.midi ?? []) {
        if (m < lo || m > hi) errors.push(`${name}: ${ch} note ${m} out of range at step ${i}`);
      }
    });
  };
  range('lead', 60, 93); // C4..A6
  range('harm', 55, 89); // G3..F6
  range('bass', 36, 55); // C2..G3
  return errors;
}
