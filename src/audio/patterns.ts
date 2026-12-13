import { formatMelodic, parseMelodic, STEPS_PER_BAR, type NoteEvent } from './score';

/* Shorthand for writing track channels (see score.ts for the notation). */

export const bars = (...b: string[]): string => b.join(' | ');
export const rep = (s: string, n: number): string => Array<string>(n).fill(s).join(' ');
export const drums = (...b: string[]): string => b.join('|');
export const dr = (pattern: string, n: number): string => Array<string>(n).fill(pattern).join('|');

/** Cycle through `notes`, `each` steps per note, for `len` steps. */
export function arp(notes: string, each = 1, len = STEPS_PER_BAR): string {
  const ns = notes.split(' ');
  const out: string[] = [];
  for (let i = 0; i < len / each; i++) out.push(`${ns[i % ns.length]}:${each}`);
  return out.join(' ');
}

/** Offbeat chord stabs: rest, stab, rest, stab … (8ths). */
export const stabs = (chord: string, len = STEPS_PER_BAR): string => rep(`-:2 ${chord}:2`, len / 4);
/** Offbeat single-note plucks alternating two chord tones (8ths). */
export const plucks = (a: string, b: string): string => rep(`-:2 ${a}:2 -:2 ${b}:2`, 2);

// Bass figures (all 16 steps)
export const walk = (r: string, f: string): string => `${r}:6 ${r}:2 ${f}:4 ${r}:4`;
export const oom = (r: string, f: string): string => rep(`${r}:2 -:2 ${f}:2 -:2`, 2);
export const bounce = (r: string, f: string): string =>
  `${r}:2 -:2 ${r}:2 ${f}:2 -:2 ${r}:2 ${f}:2 ${r}:2`;
export const eighths = (r: string, o: string): string => `${rep(`${r}:2`, 6)} ${o}:2 ${r}:2`;
export const drive = (r: string, o: string): string =>
  `${r}:2 ${r}:2 ${o}:2 ${r}:2 ${r}:2 ${o}:2 ${r}:2 ${o}:2`;
export const pump = (r: string, o: string): string => rep(`${r}:1 ${r}:1 ${o}:1 ${r}:1`, 4);
export const hold = (r: string): string => `${r}:14 -:2`;

/** A six-step cog (long, short, short, long) turning inside the bar: 6 + 6 + 4. */
export const cog = (r: string, o: string): string =>
  `${r}:2 ${o}:1 ${r}:1 ${o}:2 ${r}:2 ${o}:1 ${r}:1 ${o}:2 ${r}:2 ${o}:2`;

/** A chord pushed in a 3 + 3 + 2 rhythm, twice per bar. */
export const push = (chord: string): string => rep(`${chord}:3 ${chord}:3 ${chord}:2`, 2);

/**
 * The following voice of a canon: `leader` delayed by `delay` steps and moved by `semis` semitones.
 * The delay wraps around the end, so a canon that loops stays seamless; notes are cut at bar lines.
 * Problems in `leader` are not reported here: it is a channel itself, and validateTrack checks it.
 */
export function canon(leader: string, delay: number, semis = 0): string {
  const steps = parseMelodic(leader, [], 'canon');
  const n = steps.length;
  const out = Array<NoteEvent | null>(n).fill(null);
  steps.forEach((ev, i) => {
    if (!ev) return;
    const j = (((i + delay) % n) + n) % n;
    out[j] = { midi: ev.midi.map((m) => m + semis), len: Math.min(ev.len, n - j) };
  });
  return formatMelodic(out);
}
