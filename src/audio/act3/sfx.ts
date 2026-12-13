import { jitter, type Kit, type SfxDef } from '../kit';

/**
 * Sounds for Act III: stones and rows of the Undertext moving, :s, :g and :normal at work in the
 * world, its rooms, and a cry for each new family. (These are small, so unlike Act III's music
 * they load with the game: a sound must be ready the moment it is asked for.)
 */
export type Act3SfxName =
  | 'raise' | 'lower' | 'rowMove' | 'substitute' | 'sweep' | 'clank'
  | 'lectern' | 'roomSolved' | 'doorOpen'
  | 'spider' | 'mole' | 'shifter' | 'toad' | 'automaton' | 'overwriter';

/** Grit skittering under a moving stone: `n` tiny ticks, `gap` seconds apart. */
function grit(k: Kit, n: number, gap: number, f: number, v: number): void {
  for (let i = 0; i < n; i++) k.noise({ at: 0.03 + i * gap, d: 0.02, v, type: 'highpass', f: f * jitter(0.15) });
}

export const ACT3_SFX: Record<Act3SfxName, SfxDef> = {
  // --- the land being edited --------------------------------------------------
  raise: {
    minGap: 0.06,
    play(k) {
      // a grinding rumble that climbs, then the stone knocks home at the top
      k.noise({ d: 0.34, v: 0.36, type: 'lowpass', f: 180, to: 900, a: 0.04 });
      k.tone({ w: 'sawtooth', f: 70, to: 140, d: 0.32, v: 0.14, lp: 600, env: 'hold', a: 0.03, vib: 25 });
      grit(k, 4, 0.07, 2400, 0.12);
      k.tone({ w: 'triangle', f: 220, to: 160, at: 0.34, d: 0.08, v: 0.32 });
      k.noise({ at: 0.34, d: 0.05, v: 0.3, type: 'lowpass', f: 1200 });
    },
  },
  lower: {
    minGap: 0.06,
    play(k) {
      // the same grind running down, and a soft thud as the stone beds into the ground
      k.noise({ d: 0.36, v: 0.34, type: 'lowpass', f: 900, to: 160, a: 0.03 });
      k.tone({ w: 'sawtooth', f: 140, to: 62, d: 0.34, v: 0.13, lp: 520, env: 'hold', a: 0.03, vib: 25 });
      grit(k, 3, 0.09, 2000, 0.1);
      k.tone({ w: 'sine', f: 110, to: 45, at: 0.34, d: 0.16, v: 0.45 });
      k.noise({ at: 0.34, d: 0.08, v: 0.26, type: 'lowpass', f: 400 });
    },
  },
  rowMove: {
    minGap: 0.08,
    play(k) {
      // a whole row scraping sideways over grit, ending in a knock as it lines up
      k.noise({ d: 0.42, v: 0.36, f: 1100, to: 700, q: 0.9, swell: true });
      k.noise({ d: 0.4, v: 0.12, f: 2600, q: 0.7, swell: true });
      k.noise({ d: 0.42, v: 0.22, type: 'lowpass', f: 260, swell: true });
      grit(k, 6, 0.06, 3200, 0.14);
      k.tone({ w: 'triangle', f: 150, to: 95, at: 0.42, d: 0.1, v: 0.4 });
      k.noise({ at: 0.42, d: 0.05, v: 0.32, type: 'lowpass', f: 900 });
    },
  },
  substitute: {
    minGap: 0.06,
    play(k) {
      // a glint of the old words, a fizz as they dissolve, and the new ones with one note changed
      k.run(['E6', 'G6', 'B6'], 0.025, { w: 'triangle', d: 0.1, v: 0.14 });
      k.noise({ at: 0.06, d: 0.22, v: 0.12, type: 'highpass', f: 5000, to: 8000, swell: true });
      k.tone({ w: 'sine', f: 'B6', to: 'C7', at: 0.12, d: 0.08, v: 0.08 });
      k.run(['E6', 'G6', 'C7'], 0.03, { w: 'triangle', at: 0.2, d: 0.26, v: 0.15, echo: 0.45 });
    },
  },
  sweep: {
    minGap: 0.1,
    play(k) {
      // a broom of noise across the whole width, the rows it takes ticking away beneath it
      k.noise({ d: 0.5, v: 0.32, f: 400, to: 5200, q: 1.1, a: 0.12 });
      for (let i = 0; i < 8; i++) {
        k.tone({ w: 'p12', f: 1600 - i * 120, at: 0.04 + i * 0.05, d: 0.03, v: 0.09, env: 'hold' });
      }
      k.tone({ w: 'sine', f: 120, to: 50, at: 0.46, d: 0.14, v: 0.3 });
    },
  },
  clank: {
    minGap: 0.04,
    play(k) {
      // a press coming down on metal: a hard hit and a ring of out-of-tune overtones
      k.noise({ d: 0.04, v: 0.6, f: 3000, q: 1.2 });
      k.tone({ w: 'triangle', f: 523, d: 0.3, v: 0.4 });
      k.tone({ w: 'sine', f: 1379, d: 0.2, v: 0.24 });
      k.tone({ w: 'sine', f: 2213, d: 0.12, v: 0.14 });
      k.tone({ w: 'sine', f: 140, to: 70, d: 0.08, v: 0.3 });
    },
  },

  // --- rooms ------------------------------------------------------------------
  lectern: {
    play(k) {
      // a book falls open on its stand and a low, warm fifth answers
      k.noise({ d: 0.12, v: 0.16, f: 1400, to: 4200, q: 0.7, swell: true });
      k.noise({ at: 0.1, d: 0.04, v: 0.12, type: 'lowpass', f: 900 });
      k.tone({ w: 'triangle', f: 'D5', at: 0.08, d: 0.4, v: 0.16, echo: 0.4 });
      k.tone({ w: 'triangle', f: 'A5', at: 0.14, d: 0.4, v: 0.13, echo: 0.4 });
      k.tone({ w: 'sine', f: 'F#6', at: 0.2, d: 0.35, v: 0.06, echo: 0.5 });
    },
  },
  roomSolved: {
    duck: 1.1,
    play(k) {
      // three lines click into place, then a climb in fourths to a bright, open chord
      for (let i = 0; i < 3; i++) k.noise({ at: i * 0.06, d: 0.02, v: 0.22, f: 2600 + i * 500, q: 3 });
      k.run(['A5', 'D6', 'E6'], 0.07, { w: 'p25', at: 0.2, d: 0.08, v: 0.18, env: 'hold' });
      k.tone({ w: 'p25', f: 'A6', at: 0.41, d: 0.45, v: 0.19, env: 'hold', vib: 8, echo: 0.45 });
      for (const n of ['D6', 'E6']) k.tone({ w: 'p50', f: n, at: 0.41, d: 0.45, v: 0.07, env: 'hold' });
      k.tone({ w: 'triangle', f: 'D3', at: 0.2, d: 0.66, v: 0.28, env: 'hold' });
      k.run(['E7', 'A7'], 0.08, { w: 'sine', at: 0.48, d: 0.25, v: 0.05, echo: 0.6 });
    },
  },
  doorOpen: {
    play(k) {
      // a latch, a stone door sliding aside on a rumble, and air from the room beyond
      k.noise({ d: 0.03, v: 0.35, f: 2400, q: 2 });
      k.tone({ w: 'square', f: 300, to: 180, d: 0.04, v: 0.08 });
      k.noise({ at: 0.06, d: 0.5, v: 0.32, type: 'lowpass', f: 220, to: 420, a: 0.08 });
      k.tone({ w: 'sawtooth', f: 60, to: 75, at: 0.06, d: 0.48, v: 0.12, lp: 380, env: 'hold', a: 0.06 });
      k.noise({ at: 0.3, d: 0.4, v: 0.08, type: 'highpass', f: 3000, swell: true });
      k.run(['A4', 'E5'], 0.1, { w: 'triangle', at: 0.5, d: 0.25, v: 0.12, echo: 0.4 });
    },
  },

  // --- cries of the Act III families --------------------------------------------
  spider: {
    play(k) {
      // eight quick legs across glass, then a thin chitter
      for (let i = 0; i < 8; i++) {
        k.noise({ at: i * 0.035, d: 0.015, v: 0.4, type: 'highpass', f: (i % 2 ? 5200 : 4300) * jitter(0.05) });
      }
      k.run(['E7', 'F7', 'E7', 'F7'], 0.035, { w: 'p12', at: 0.3, d: 0.03, v: 0.1, env: 'hold' });
    },
  },
  mole: {
    play(k) {
      // two scrabbles of dirt, then a short nasal squeak
      for (const at of [0, 0.14]) k.noise({ at, d: 0.1, v: 0.42, type: 'lowpass', f: 900, to: 400, a: 0.01 });
      k.tone({ w: 'p25', f: 'G5', to: 'C6', at: 0.3, d: 0.08, v: 0.18, env: 'hold' });
      k.tone({ w: 'p25', f: 'C6', to: 'A5', at: 0.38, d: 0.1, v: 0.17 });
    },
  },
  shifter: {
    play(k) {
      // two voices sliding past each other and trading places, then a new face
      k.tone({ w: 'triangle', f: 'C5', to: 'G5', d: 0.32, v: 0.3, vib: 60, a: 0.02 });
      k.tone({ w: 'p12', f: 'G5', to: 'C5', d: 0.32, v: 0.17, vib: 60, a: 0.02 });
      k.noise({ at: 0.26, d: 0.2, v: 0.12, type: 'highpass', f: 5500, swell: true });
      k.tone({ w: 'sine', f: 'E6', at: 0.32, d: 0.2, v: 0.16, echo: 0.4 });
    },
  },
  toad: {
    play(k) {
      // a throaty two-part croak, the second lower
      for (const [at, f, d] of [[0, 120, 0.1], [0.14, 95, 0.16]] as const) {
        k.tone({ w: 'sawtooth', f, to: f * 0.8, at, d, v: 0.24, lp: 700, env: 'hold', vib: 50, a: 0.01 });
        k.tone({ w: 'p12', f: f * 2, at, d, v: 0.06, env: 'hold', a: 0.01 });
        k.noise({ at, d, v: 0.1, f: 500, q: 2 });
      }
    },
  },
  automaton: {
    play(k) {
      // a servo whirs up, two clicks, and a flat beep-beep of acknowledgement
      k.tone({ w: 'square', f: 180, to: 420, d: 0.16, v: 0.07, lp: 1500, env: 'hold', a: 0.01 });
      for (const at of [0.17, 0.22]) k.noise({ at, d: 0.015, v: 0.3, f: 3500, q: 3 });
      k.run(['B5', 'B5'], 0.1, { w: 'p50', at: 0.3, d: 0.06, v: 0.1, env: 'hold' });
    },
  },
  overwriter: {
    play(k) {
      // a vast eraser across the page: a low tritone grinding down under the hiss that wipes it
      k.tone({ w: 'sawtooth', f: 'E3', to: 'E2', d: 0.7, v: 0.22, lp: 900, env: 'hold', a: 0.03, vib: 30 });
      k.tone({ w: 'sawtooth', f: 'Bb3', to: 'Bb2', d: 0.7, v: 0.16, lp: 800, env: 'hold', a: 0.03 });
      k.noise({ d: 0.7, v: 0.3, f: 4000, to: 600, q: 0.8, a: 0.05 });
      for (let i = 0; i < 4; i++) k.noise({ at: 0.45 + i * 0.06, d: 0.03, v: 0.2, type: 'highpass', f: 3000 });
    },
  },
};
