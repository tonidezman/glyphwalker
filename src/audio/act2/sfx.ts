import { jitter, type Kit, type SfxDef } from '../kit';

/** Sounds for Act II: world runes, mechanisms, macros, and a cry for each new bug family. */
export type Act2SfxName =
  | 'mark' | 'jump' | 'search' | 'lever' | 'portcullis' | 'seal' | 'record' | 'replay'
  | 'crab' | 'cricket' | 'eel' | 'wasp' | 'owl';

/** One hoot with a falling inflection and a little breath. */
function hoot(k: Kit, at: number, f: string, to: string, d: number): void {
  k.tone({ w: 'sine', f, to, at, d, v: 0.21, a: 0.04, env: 'hold' });
  k.tone({ w: 'triangle', f, to, at, d, v: 0.04, a: 0.04, env: 'hold' });
  k.noise({ at, d, v: 0.03, f: 650, q: 1.5, a: 0.04 });
}

export const ACT2_SFX: Record<Act2SfxName, SfxDef> = {
  // --- world runes: a mark's ping (A6) is the same note a jump arrives on ----
  mark: {
    minGap: 0.06,
    play(k) {
      k.noise({ d: 0.03, v: 0.28, f: 2600, q: 1.6 });
      k.tone({ w: 'sine', f: 140, to: 80, d: 0.07, v: 0.36 });
      k.tone({ w: 'triangle', f: 'A6', at: 0.04, d: 0.22, v: 0.2, echo: 0.45 });
      k.tone({ w: 'sine', f: 'E7', at: 0.1, d: 0.25, v: 0.08, echo: 0.5 });
    },
  },
  jump: {
    minGap: 0.05,
    play(k) {
      k.noise({ d: 0.12, v: 0.28, f: 4200, to: 900, q: 1.3, a: 0.01 });
      k.tone({ w: 'sine', f: 'E6', to: 'E5', d: 0.1, v: 0.22 });
      k.tone({ w: 'triangle', f: 'A5', at: 0.11, d: 0.08, v: 0.2 });
      k.tone({ w: 'triangle', f: 'A6', at: 0.15, d: 0.2, v: 0.17, echo: 0.45 });
    },
  },
  search: {
    minGap: 0.05,
    play(k) {
      // a lantern beam sweeps, then two pings: found
      k.tone({ w: 'sine', f: 900, to: 2200, d: 0.16, v: 0.08, a: 0.03 });
      k.noise({ d: 0.16, v: 0.08, f: 1500, to: 5000, q: 2.5, a: 0.04 });
      k.run(['B5', 'E6'], 0.07, { w: 'p25', at: 0.14, d: 0.12, v: 0.13, env: 'hold', echo: 0.5 });
    },
  },

  // --- mechanisms -----------------------------------------------------------
  lever: {
    play(k) {
      for (let i = 0; i < 4; i++) k.noise({ at: i * 0.035, d: 0.02, v: 0.16, f: 3000 - i * 300, q: 3 });
      k.noise({ at: 0.15, d: 0.06, v: 0.4, type: 'lowpass', f: 900 });
      k.tone({ w: 'square', f: 220, to: 110, at: 0.15, d: 0.06, v: 0.12 });
      k.tone({ w: 'triangle', f: 130, to: 70, at: 0.15, d: 0.14, v: 0.4 });
    },
  },
  portcullis: {
    play(k) {
      // the grind of the winch, chain links rattling past, a clank at the top
      k.tone({ w: 'sawtooth', f: 55, to: 82, d: 0.8, v: 0.22, lp: 420, env: 'hold', a: 0.06, vib: 35 });
      k.noise({ d: 0.8, v: 0.42, type: 'lowpass', f: 260, to: 420, a: 0.06 });
      for (let i = 0; i < 9; i++) {
        k.noise({ at: 0.05 + i * 0.085, d: 0.03, v: 0.18, type: 'highpass', f: 4200 * jitter(0.15) });
      }
      k.noise({ at: 0.82, d: 0.1, v: 0.5, f: 1300, q: 1.4 });
      k.tone({ w: 'triangle', f: 160, to: 90, at: 0.82, d: 0.14, v: 0.45 });
    },
  },
  seal: {
    duck: 0.9,
    play(k) {
      // a crack, a boom, and shards of light falling out of it
      k.noise({ d: 0.06, v: 0.45, type: 'highpass', f: 2200 });
      k.tone({ w: 'square', f: 1800, to: 300, d: 0.05, v: 0.06 });
      k.tone({ w: 'sine', f: 95, to: 38, d: 0.45, v: 0.45 });
      k.noise({ at: 0.04, d: 0.6, v: 0.18, f: 2800, to: 500, q: 0.9 });
      k.run(['B6', 'F#6', 'D#6', 'B5', 'F#5'], 0.07, { w: 'triangle', at: 0.12, d: 0.3, v: 0.12, echo: 0.55 });
      k.tone({ w: 'p50', f: 'B4', at: 0.2, d: 0.5, v: 0.08, env: 'hold', vib: 8 });
    },
  },

  // --- macros: replay plays back the notes record started with, twice ------
  record: {
    play(k) {
      k.noise({ d: 0.03, v: 0.3, type: 'lowpass', f: 700 });
      k.tone({ w: 'p12', f: 'E5', at: 0.03, d: 0.06, v: 0.17, env: 'hold' });
      k.tone({ w: 'p12', f: 'B5', at: 0.1, d: 0.12, v: 0.17, env: 'hold' });
      k.tone({ w: 'sine', f: 'B6', at: 0.1, d: 0.25, v: 0.05, echo: 0.4 });
    },
  },
  replay: {
    minGap: 0.05,
    play(k) {
      k.run(['E5', 'B5', 'E6', 'E5', 'B5', 'E6'], 0.04, { w: 'p12', d: 0.05, v: 0.15, env: 'hold' });
      k.noise({ d: 0.24, v: 0.12, f: 1200, to: 4000, q: 1.5, a: 0.05 });
      k.tone({ w: 'triangle', f: 'B6', at: 0.24, d: 0.18, v: 0.15, echo: 0.45 });
    },
  },

  // --- cries of the Act II families ------------------------------------------
  crab: {
    play(k) {
      // three claw clicks, counting up, then a snap
      ['G5', 'B5', 'D6'].forEach((n, i) => {
        k.noise({ at: i * 0.09, d: 0.025, v: 0.6, f: 3200 + i * 400, q: 4 });
        k.tone({ w: 'square', f: n, at: i * 0.09, d: 0.03, v: 0.14, env: 'hold' });
      });
      k.tone({ w: 'triangle', f: 180, to: 120, at: 0.27, d: 0.08, v: 0.4 });
      k.noise({ at: 0.27, d: 0.04, v: 0.45, f: 2400, q: 2 });
    },
  },
  cricket: {
    play(k) {
      // a four-pulse chirp, then the same chirp again, softer: it repeats itself
      for (const [at, v] of [[0, 0.11], [0.22, 0.06]] as const) {
        for (let i = 0; i < 4; i++) k.tone({ w: 'sine', f: 4300, at: at + i * 0.028, d: 0.018, v, env: 'hold', a: 0.002 });
      }
    },
  },
  eel: {
    play(k) {
      k.tone({ w: 'sine', f: 260, to: 640, d: 0.3, v: 0.3, vib: 80, a: 0.02 });
      k.tone({ w: 'sawtooth', f: 130, to: 320, d: 0.3, v: 0.09, lp: 900, vib: 80, a: 0.02 });
      k.noise({ d: 0.3, v: 0.14, f: 500, to: 2600, q: 5, a: 0.03 });
      k.noise({ at: 0.26, d: 0.05, v: 0.22, type: 'highpass', f: 3800 });
    },
  },
  wasp: {
    play(k) {
      // the same buzz twice; two oscillators a few hertz apart make it beat
      for (const at of [0, 0.2]) {
        k.tone({ w: 'sawtooth', f: 210, to: 250, at, d: 0.16, v: 0.22, lp: 2200, env: 'hold', a: 0.01 });
        k.tone({ w: 'square', f: 214, to: 255, at, d: 0.16, v: 0.09, lp: 1600, env: 'hold', a: 0.01 });
      }
      k.noise({ d: 0.36, v: 0.08, f: 1800, q: 3 });
    },
  },
  owl: {
    play(k) {
      hoot(k, 0, 'D4', 'C#4', 0.24);
      hoot(k, 0.34, 'B3', 'Bb3', 0.12);
      hoot(k, 0.5, 'B3', 'A3', 0.24);
    },
  },
};
