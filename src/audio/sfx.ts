import { ACT2_SFX, type Act2SfxName } from './act2/sfx';
import { ACT3_SFX, type Act3SfxName } from './act3/sfx';
import { jitter, type Kit, type SfxDef } from './kit';

export { makeKit, type Kit } from './kit';

export type SfxName =
  | 'step' | 'leap' | 'land' | 'dash' | 'bump' | 'locked' | 'warp'
  | 'slash' | 'cut'
  | 'chest' | 'rune' | 'pickup' | 'heal' | 'gate' | 'save'
  | 'dialogBlip' | 'dialogNext' | 'pageTurn'
  | 'menuMove' | 'menuSelect' | 'menuBack'
  | 'type' | 'modeInsert' | 'modeNormal' | 'bell'
  | 'encounter' | 'hit' | 'crit' | 'hurt' | 'enemyAttack' | 'enemyDie' | 'timerTick'
  | 'victory' | 'defeat'
  | 'golfDone' | 'medalBronze' | 'medalSilver' | 'medalGold' | 'medalAce' | 'achievement'
  | 'bossRoar' | 'finale'
  | Act2SfxName
  | Act3SfxName;

/** Shared impact used by hit / crit. */
function impact(k: Kit, v: number): void {
  k.noise({ d: 0.11, v: 0.55 * v, type: 'lowpass', f: 2600, to: 300 });
  k.tone({ w: 'square', f: 230, to: 70, d: 0.1, v: 0.3 * v });
  k.tone({ w: 'sine', f: 120, to: 45, d: 0.14, v: 0.5 * v });
}

export const SFX: Record<SfxName, SfxDef> = {
  // --- overworld movement -------------------------------------------------
  step: {
    minGap: 0.03,
    play(k) {
      const j = jitter(0.14);
      k.noise({ d: 0.04, v: 0.1, f: 1100 * j, q: 1.2 });
      k.tone({ w: 'sine', f: 175 * j, to: 110, d: 0.04, v: 0.1 });
    },
  },
  leap: {
    play(k) {
      k.tone({ w: 'p25', f: 260, to: 740, d: 0.17, v: 0.2, a: 0.01 });
      k.tone({ w: 'sine', f: 180, to: 520, d: 0.17, v: 0.25, a: 0.01 });
      k.noise({ d: 0.16, v: 0.08, f: 900, to: 3200, q: 1.5, a: 0.03 });
    },
  },
  land: {
    play(k) {
      k.tone({ w: 'sine', f: 150, to: 58, d: 0.1, v: 0.45 });
      k.noise({ d: 0.06, v: 0.16, type: 'lowpass', f: 500 });
    },
  },
  dash: {
    play(k) {
      k.noise({ d: 0.22, v: 0.4, f: 500, to: 3600, q: 1.6, a: 0.02 });
      k.tone({ w: 'p12', f: 330, to: 990, d: 0.16, v: 0.08, a: 0.02 });
    },
  },
  bump: {
    minGap: 0.05,
    play(k) {
      k.tone({ w: 'triangle', f: 115, to: 68, d: 0.09, v: 0.45 });
      k.tone({ w: 'p50', f: 88, d: 0.05, v: 0.07 });
    },
  },
  locked: {
    minGap: 0.08,
    play(k) {
      k.tone({ w: 'p12', f: 196, d: 0.09, v: 0.22, env: 'hold' });
      k.tone({ w: 'p12', f: 147, at: 0.11, d: 0.15, v: 0.22, env: 'hold' });
    },
  },
  warp: {
    play(k) {
      k.tone({ w: 'sine', f: 300, to: 2400, d: 0.42, v: 0.16, a: 0.05, echo: 0.5 });
      k.tone({ w: 'sine', f: 450, to: 3600, d: 0.42, v: 0.08, a: 0.05, echo: 0.5 });
      k.run(['C5', 'G5', 'C6', 'G6', 'C7'], 0.055, { w: 'triangle', d: 0.14, v: 0.16, echo: 0.6 });
      k.noise({ d: 0.4, v: 0.06, type: 'highpass', f: 5000, swell: true });
    },
  },
  slash: {
    play(k) {
      k.noise({ d: 0.1, v: 0.34, f: 2400, to: 6500, q: 1.4, a: 0.01 });
      k.tone({ w: 'p12', f: 1400, to: 500, d: 0.07, v: 0.07 });
    },
  },
  cut: {
    play(k) {
      k.noise({ d: 0.06, v: 0.3, f: 1900, q: 0.9 });
      k.noise({ at: 0.04, d: 0.1, v: 0.22, f: 750, q: 0.8 });
      k.tone({ w: 'triangle', f: 320, to: 140, d: 0.08, v: 0.2 });
    },
  },

  // --- items / world ------------------------------------------------------
  chest: {
    play(k) {
      k.tone({ w: 'sawtooth', f: 85, to: 150, d: 0.26, v: 0.16, lp: 900, env: 'hold', a: 0.03, vib: 30 });
      k.noise({ d: 0.05, v: 0.2, type: 'lowpass', f: 700 });
      k.run(['E6', 'G6', 'B6', 'E7'], 0.06, { w: 'triangle', at: 0.3, d: 0.2, v: 0.18, echo: 0.5 });
    },
  },
  rune: {
    duck: 1.4,
    play(k) {
      k.run(['D5', 'G5', 'B5', 'D6'], 0.09, { w: 'p25', d: 0.11, v: 0.22, env: 'hold' });
      k.run(['E6', 'F#6'], 0.12, { w: 'p25', at: 0.36, d: 0.11, v: 0.22, env: 'hold' });
      k.tone({ w: 'p25', f: 'G6', at: 0.6, d: 0.6, v: 0.24, env: 'hold', vib: 9, echo: 0.4 });
      for (const n of ['G5', 'B5', 'D6']) {
        k.tone({ w: 'p50', f: n, at: 0.6, d: 0.6, v: 0.09, env: 'hold' });
      }
      k.tone({ w: 'triangle', f: 'G3', d: 0.34, v: 0.3, env: 'hold' });
      k.tone({ w: 'triangle', f: 'C3', at: 0.36, d: 0.22, v: 0.3, env: 'hold' });
      k.tone({ w: 'triangle', f: 'G2', at: 0.6, d: 0.6, v: 0.34, env: 'hold' });
      k.run(['G7', 'D7', 'G7'], 0.11, { w: 'sine', at: 0.72, d: 0.18, v: 0.08, echo: 0.7 });
    },
  },
  pickup: {
    play(k) {
      k.tone({ w: 'p25', f: 'B5', d: 0.06, v: 0.18, env: 'hold' });
      k.tone({ w: 'p25', f: 'E6', at: 0.06, d: 0.22, v: 0.18, echo: 0.3 });
    },
  },
  heal: {
    play(k) {
      k.run(['C5', 'E5', 'G5', 'C6'], 0.075, { w: 'triangle', d: 0.26, v: 0.22, echo: 0.5 });
      k.tone({ w: 'sine', f: 'E6', at: 0.3, d: 0.4, v: 0.1, echo: 0.5 });
    },
  },
  gate: {
    play(k) {
      k.noise({ d: 0.95, v: 0.5, type: 'lowpass', f: 140, to: 90, a: 0.08 });
      k.tone({ w: 'sine', f: 58, to: 40, d: 0.95, v: 0.4, a: 0.05 });
      k.tone({ w: 'sawtooth', f: 46, to: 36, d: 0.9, v: 0.12, lp: 300, a: 0.05, vib: 40 });
      k.noise({ d: 0.06, v: 0.3, type: 'lowpass', f: 420 });
      k.noise({ at: 0.86, d: 0.14, v: 0.42, type: 'lowpass', f: 380 });
      k.tone({ w: 'sine', f: 90, to: 45, at: 0.86, d: 0.16, v: 0.4 });
    },
  },
  save: {
    play(k) {
      k.tone({ w: 'triangle', f: 'E5', d: 0.14, v: 0.22 });
      k.tone({ w: 'triangle', f: 'A5', at: 0.11, d: 0.3, v: 0.22, echo: 0.4 });
    },
  },

  // --- dialog / menu ------------------------------------------------------
  dialogBlip: {
    minGap: 0.035,
    play(k) {
      k.tone({ w: 'p25', f: 640 * jitter(0.08), d: 0.028, v: 0.07, env: 'hold', a: 0.003 });
    },
  },
  dialogNext: {
    play(k) {
      k.tone({ w: 'p25', f: 'A5', d: 0.05, v: 0.12, env: 'hold' });
      k.tone({ w: 'p25', f: 'D6', at: 0.05, d: 0.1, v: 0.12 });
    },
  },
  pageTurn: {
    minGap: 0.05,
    play(k) {
      // the sweep of the page, then the soft slap of it settling
      k.noise({ d: 0.15, v: 0.2, f: 1600, to: 5200, q: 0.7, swell: true });
      k.noise({ at: 0.12, d: 0.05, v: 0.14, type: 'lowpass', f: 1100 });
    },
  },
  menuMove: {
    minGap: 0.02,
    play(k) {
      k.tone({ w: 'p25', f: 520, d: 0.04, v: 0.12, env: 'hold' });
    },
  },
  menuSelect: {
    play(k) {
      k.tone({ w: 'p25', f: 'E5', d: 0.05, v: 0.16, env: 'hold' });
      k.tone({ w: 'p25', f: 'B5', at: 0.055, d: 0.16, v: 0.16, echo: 0.3 });
    },
  },
  menuBack: {
    play(k) {
      k.tone({ w: 'p25', f: 'A4', d: 0.05, v: 0.14, env: 'hold' });
      k.tone({ w: 'p25', f: 'E4', at: 0.055, d: 0.1, v: 0.14 });
    },
  },

  // --- editor -------------------------------------------------------------
  type: {
    minGap: 0.012,
    play(k) {
      const j = jitter(0.12);
      k.noise({ d: 0.014, v: 0.07, type: 'highpass', f: 3200 * j });
      k.tone({ w: 'sine', f: 1150 * j, to: 700, d: 0.018, v: 0.035 });
    },
  },
  modeInsert: {
    play(k) {
      k.tone({ w: 'triangle', f: 680, to: 1020, d: 0.06, v: 0.13 });
    },
  },
  modeNormal: {
    play(k) {
      k.tone({ w: 'triangle', f: 820, to: 510, d: 0.06, v: 0.13 });
    },
  },
  bell: {
    minGap: 0.05,
    play(k) {
      k.tone({ w: 'triangle', f: 150, to: 120, d: 0.1, v: 0.32 });
      k.tone({ w: 'p12', f: 110, d: 0.06, v: 0.07, env: 'hold' });
    },
  },

  // --- battle -------------------------------------------------------------
  encounter: {
    duck: 0.9,
    play(k) {
      for (let i = 0; i < 10; i++) {
        const semis = i * 2 + (i % 2 ? 6 : 0);
        k.tone({ w: 'p12', f: 220 * Math.pow(2, semis / 12), at: i * 0.05, d: 0.055, v: 0.18, env: 'hold' });
      }
      k.noise({ d: 0.52, v: 0.22, f: 400, to: 5200, q: 2, a: 0.25 });
      k.tone({ w: 'p50', f: 'E3', at: 0.52, d: 0.24, v: 0.26, env: 'hold' });
      k.tone({ w: 'triangle', f: 'E2', at: 0.52, d: 0.3, v: 0.4, env: 'hold' });
      k.noise({ at: 0.52, d: 0.22, v: 0.4, type: 'lowpass', f: 2400, to: 300 });
    },
  },
  hit: {
    play(k) {
      impact(k, 1);
    },
  },
  crit: {
    play(k) {
      impact(k, 1.25);
      k.noise({ d: 0.2, v: 0.2, type: 'highpass', f: 4500 });
      k.run(['E6', 'B6', 'E7', 'B7'], 0.045, { w: 'p25', at: 0.05, d: 0.14, v: 0.16, echo: 0.5 });
    },
  },
  hurt: {
    play(k) {
      k.run(['A4', 'F4', 'D4'], 0.065, { w: 'p50', d: 0.07, v: 0.26, env: 'hold' });
      k.tone({ w: 'p50', f: 'D4', to: 'D3', at: 0.2, d: 0.16, v: 0.22 });
      k.noise({ d: 0.12, v: 0.3, type: 'lowpass', f: 1500, to: 300 });
    },
  },
  enemyAttack: {
    play(k) {
      k.tone({ w: 'sawtooth', f: 80, to: 320, d: 0.24, v: 0.2, lp: 1400, env: 'hold', a: 0.1 });
      k.noise({ d: 0.24, v: 0.12, f: 300, to: 1800, q: 2, a: 0.15 });
      k.noise({ at: 0.24, d: 0.18, v: 0.42, type: 'lowpass', f: 3000, to: 250 });
      k.tone({ w: 'square', f: 300, to: 60, at: 0.24, d: 0.16, v: 0.22 });
    },
  },
  enemyDie: {
    play(k) {
      k.tone({ w: 'p25', f: 620, to: 60, d: 0.5, v: 0.2, a: 0.01 });
      for (let i = 0; i < 6; i++) {
        k.noise({ at: i * 0.08, d: 0.09, v: 0.3 - i * 0.035, f: 2600 * Math.pow(0.68, i), q: 1.2 });
      }
      k.tone({ w: 'sine', f: 110, to: 38, at: 0.4, d: 0.25, v: 0.3 });
    },
  },
  timerTick: {
    minGap: 0.05,
    play(k) {
      k.tone({ w: 'p12', f: 1050, d: 0.03, v: 0.15, env: 'hold', a: 0.002 });
      k.tone({ w: 'sine', f: 2100, d: 0.025, v: 0.05 });
    },
  },
  victory: {
    duck: 1.7,
    play(k) {
      k.run(['E5', 'G5', 'C6'], 0.1, { w: 'p25', d: 0.1, v: 0.22, env: 'hold' });
      k.tone({ w: 'p25', f: 'D6', at: 0.35, d: 0.14, v: 0.22, env: 'hold' });
      k.tone({ w: 'p25', f: 'B5', at: 0.5, d: 0.14, v: 0.22, env: 'hold' });
      k.tone({ w: 'p25', f: 'C6', at: 0.65, d: 0.7, v: 0.24, env: 'hold', vib: 9, echo: 0.4 });
      k.tone({ w: 'p50', f: 'E5', at: 0.65, d: 0.7, v: 0.1, env: 'hold' });
      k.tone({ w: 'p50', f: 'G5', at: 0.65, d: 0.7, v: 0.1, env: 'hold' });
      k.tone({ w: 'triangle', f: 'C3', d: 0.33, v: 0.32, env: 'hold' });
      k.tone({ w: 'triangle', f: 'G2', at: 0.35, d: 0.28, v: 0.32, env: 'hold' });
      k.tone({ w: 'triangle', f: 'C3', at: 0.65, d: 0.7, v: 0.34, env: 'hold' });
    },
  },
  defeat: {
    duck: 1.8,
    play(k) {
      const mel: [string, number, number][] = [
        ['E5', 0, 0.2], ['D5', 0.22, 0.2], ['C5', 0.44, 0.2], ['B4', 0.66, 0.26], ['A4', 0.95, 0.75],
      ];
      for (const [n, at, d] of mel) {
        k.tone({ w: 'p50', f: n, at, d, v: 0.18, env: 'hold', vib: n === 'A4' ? 12 : 0, a: 0.015, echo: 0.3 });
      }
      k.tone({ w: 'triangle', f: 'C3', d: 0.42, v: 0.28, env: 'hold' });
      k.tone({ w: 'triangle', f: 'G2', at: 0.44, d: 0.48, v: 0.28, env: 'hold' });
      k.tone({ w: 'triangle', f: 'A2', at: 0.95, d: 0.75, v: 0.3, env: 'hold' });
      k.tone({ w: 'p50', f: 'C5', at: 0.95, d: 0.75, v: 0.07, env: 'hold' });
    },
  },

  // --- golf ---------------------------------------------------------------
  golfDone: {
    play(k) {
      k.tone({ w: 'triangle', f: 'G5', d: 0.5, v: 0.2, echo: 0.5 });
      k.tone({ w: 'sine', f: 'D6', at: 0.1, d: 0.6, v: 0.18, echo: 0.5 });
    },
  },
  medalBronze: {
    play(k) {
      k.run(['C5', 'G5'], 0.1, { w: 'triangle', d: 0.3, v: 0.24, echo: 0.3 });
    },
  },
  medalSilver: {
    play(k) {
      k.run(['C5', 'E5', 'G5', 'C6'], 0.08, { w: 'p25', d: 0.24, v: 0.18, echo: 0.4 });
      k.tone({ w: 'triangle', f: 'C4', d: 0.5, v: 0.2 });
    },
  },
  medalGold: {
    play(k) {
      k.run(['C5', 'E5', 'G5', 'C6', 'E6', 'G6'], 0.07, { w: 'p25', d: 0.26, v: 0.18, echo: 0.5 });
      k.tone({ w: 'triangle', f: 'C4', d: 0.7, v: 0.22 });
      k.tone({ w: 'sine', f: 'C7', at: 0.44, d: 0.5, v: 0.1, echo: 0.6 });
      k.noise({ at: 0.4, d: 0.35, v: 0.07, type: 'highpass', f: 7000 });
    },
  },
  medalAce: {
    play(k) {
      k.run(['C5', 'E5', 'G5', 'B5', 'C6', 'E6', 'G6', 'B6', 'C7'], 0.055, {
        w: 'p25', d: 0.24, v: 0.17, echo: 0.55,
      });
      for (const n of ['C5', 'E5', 'G5', 'C6']) {
        k.tone({ w: 'p50', f: n, at: 0.52, d: 0.7, v: 0.08, env: 'hold', echo: 0.3 });
      }
      k.tone({ w: 'triangle', f: 'C3', d: 0.5, v: 0.26, env: 'hold' });
      k.tone({ w: 'triangle', f: 'C4', at: 0.52, d: 0.7, v: 0.24, env: 'hold' });
      k.run(['G7', 'E7', 'G7', 'C8'], 0.09, { w: 'sine', at: 0.6, d: 0.2, v: 0.07, echo: 0.7 });
      k.noise({ at: 0.5, d: 0.6, v: 0.09, type: 'highpass', f: 7500 });
    },
  },

  // --- profile ------------------------------------------------------------
  achievement: {
    duck: 1.3,
    play(k) {
      // three steps up to a held, glinting chord: short, and proud
      k.run(['G5', 'C6', 'E6'], 0.075, { w: 'p25', d: 0.1, v: 0.18, env: 'hold' });
      k.tone({ w: 'p25', f: 'G6', at: 0.23, d: 0.55, v: 0.2, env: 'hold', vib: 9, echo: 0.45 });
      for (const n of ['C6', 'E6']) k.tone({ w: 'p50', f: n, at: 0.23, d: 0.55, v: 0.08, env: 'hold' });
      k.tone({ w: 'triangle', f: 'C3', d: 0.2, v: 0.28, env: 'hold' });
      k.tone({ w: 'triangle', f: 'C3', at: 0.23, d: 0.55, v: 0.3, env: 'hold' });
      k.run(['G7', 'C8'], 0.08, { w: 'sine', at: 0.3, d: 0.3, v: 0.06, echo: 0.6 });
    },
  },

  // --- boss / ending ------------------------------------------------------
  bossRoar: {
    play(k) {
      k.tone({ w: 'sawtooth', f: 72, to: 44, d: 0.95, v: 0.3, lp: 520, env: 'hold', a: 0.06, vib: 45 });
      k.tone({ w: 'sawtooth', f: 76, to: 47, d: 0.95, v: 0.26, lp: 420, env: 'hold', a: 0.06 });
      k.tone({ w: 'p12', f: 41, to: 30, d: 0.9, v: 0.14, env: 'hold', a: 0.08 });
      k.noise({ d: 0.95, v: 0.4, type: 'lowpass', f: 380, to: 160, a: 0.1 });
    },
  },
  finale: {
    duck: 2.8,
    play(k) {
      const chord = (notes: string[], top: string, at: number, d: number): void => {
        for (const n of notes) k.tone({ w: 'p50', f: n, at, d, v: 0.1, env: 'hold' });
        k.tone({ w: 'p25', f: top, at, d, v: 0.22, env: 'hold', vib: d > 1 ? 9 : 0, echo: 0.35 });
      };
      chord(['F4', 'A4', 'C5'], 'F5', 0, 0.32);
      chord(['G4', 'B4', 'D5'], 'G5', 0.35, 0.32);
      k.run(['A5', 'B5'], 0.1, { w: 'p25', at: 0.7, d: 0.09, v: 0.22, env: 'hold' });
      chord(['C5', 'E5', 'G5'], 'C6', 0.9, 1.5);
      k.tone({ w: 'triangle', f: 'F2', d: 0.32, v: 0.34, env: 'hold' });
      k.tone({ w: 'triangle', f: 'G2', at: 0.35, d: 0.5, v: 0.34, env: 'hold' });
      k.tone({ w: 'triangle', f: 'C3', at: 0.9, d: 1.5, v: 0.36, env: 'hold' });
      k.tone({ w: 'triangle', f: 'C2', at: 0.9, d: 1.5, v: 0.22, env: 'hold' });
      for (const at of [0.7, 0.76, 0.82]) k.noise({ at, d: 0.06, v: 0.25, f: 1800, q: 0.8 });
      k.tone({ w: 'sine', f: 130, to: 45, at: 0.9, d: 0.3, v: 0.5 });
      k.noise({ at: 0.9, d: 1.3, v: 0.16, type: 'highpass', f: 3500 });
      k.run(['C6', 'E6', 'G6', 'C7', 'E7', 'G7', 'C8'], 0.09, {
        w: 'triangle', at: 1.05, d: 0.3, v: 0.12, echo: 0.6,
      });
    },
  },

  // --- Act II: world runes, mechanisms, macros, family cries (act2/sfx.ts) --
  ...ACT2_SFX,

  // --- Act III: the land edited, rooms, family cries (act3/sfx.ts) ----------
  ...ACT3_SFX,
};

