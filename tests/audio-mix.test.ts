import { describe, expect, it, vi } from 'vitest';
import { ACT2_TRACKS } from '../src/audio/act2';
import { ACT3_TRACKS } from '../src/audio/act3';
import { noteFreq } from '../src/audio/notes';
import { SFX, type Kit } from '../src/audio/sfx';
import { compileTrack, TRACKS, type TrackDef, type VoiceCfg } from '../src/audio/tracks';

const ACT1 = (Object.keys(TRACKS) as (keyof typeof TRACKS)[]).filter((n) => !(n in ACT2_TRACKS));
const ALL: Record<string, TrackDef> = { ...TRACKS, ...ACT3_TRACKS };

/*
 * A static loudness estimate: the energy of every note (its pulse wave's RMS, chord and detune
 * voices, echo tail and held length) plus rough per-hit drum energies, per second, in dB.
 * Calibrated against offline renders through the real engine (K-weighted, after the compressor),
 * it lands within a decibel of the measured loudness for all sixteen tracks.
 */
const PULSE_RMS = { 50: 1, 25: Math.sqrt(1 / 3), 12: Math.sqrt(1 / 7) } as const;
const DRUM_ENERGY: Record<string, number> = { k: 0.015, s: 0.004, h: 0.0003, o: 0.0012, w: 0.004 };

function loudness(def: TrackDef): number {
  const c = compileTrack(def);
  const step = 60 / def.bpm / 4;
  const fb = def.echoFeedback ?? 0.3;
  const voice = (cfg: VoiceCfg, len: number): number => {
    const amp = cfg.vol * PULSE_RMS[cfg.duty] * 0.75;
    const echo = (0.6 * (cfg.echo ?? 0) ** 2) / (1 - fb * fb);
    return amp * amp * (1 + (cfg.detune ? 0.2 : 0) + echo) * len * cfg.gate * step;
  };
  let energy = 0;
  for (const s of c.steps) {
    if (s.lead) energy += voice(def.lead, s.lead.len);
    if (s.harm) energy += voice(def.harm, s.harm.len);
    if (s.bass) energy += (def.bass.vol * 0.5) ** 2 * s.bass.len * def.bass.gate * step;
    if (s.drum) energy += (DRUM_ENERGY[s.drum] ?? 0) * def.drumVol ** 2 * (s.drum === 'w' ? 14 * step : 1);
  }
  return 10 * Math.log10(energy / (c.length * step));
}

/** How busy a section is: notes and drum hits started per second. */
function onsetRate(def: TrackDef, section: string): number {
  const c = compileTrack({ ...def, order: [section] });
  let n = 0;
  for (const s of c.steps) n += [s.lead, s.harm, s.bass, s.drum].filter(Boolean).length;
  return n / ((c.length * 60) / def.bpm / 4);
}

describe('mix', () => {
  for (const [name, def] of Object.entries(ALL)) {
    it(`${name}: tempo, gains and feedback stay in range`, () => {
      expect(def.bpm).toBeGreaterThanOrEqual(60);
      expect(def.bpm).toBeLessThanOrEqual(180);
      expect(def.swing ?? 0).toBeLessThanOrEqual(0.3);
      for (const cfg of [def.lead, def.harm]) {
        expect(cfg.vol).toBeGreaterThan(0);
        expect(cfg.vol).toBeLessThanOrEqual(0.6);
        expect(cfg.gate).toBeGreaterThan(0);
        expect(cfg.gate).toBeLessThanOrEqual(1);
        expect(cfg.attack ?? 0).toBeLessThanOrEqual(0.05);
        expect(cfg.vib ?? 0).toBeLessThanOrEqual(12);
        expect(cfg.echo ?? 0).toBeLessThanOrEqual(0.7);
        expect(cfg.detune ?? 0).toBeLessThanOrEqual(20);
      }
      expect(def.bass.vol).toBeGreaterThan(0);
      expect(def.bass.vol).toBeLessThanOrEqual(0.65);
      expect(def.bass.gate).toBeLessThanOrEqual(1);
      expect(def.drumVol).toBeGreaterThan(0);
      expect(def.drumVol).toBeLessThanOrEqual(0.4);
      // the echo loop must die away on its own
      expect(def.echoFeedback ?? 0.3).toBeLessThanOrEqual(0.55);
    });

    it(`${name}: loops without dead air`, () => {
      // the longest stretch (wrapping around the loop point) where nothing sounds at all
      const c = compileTrack(def);
      const busy = Array<boolean>(c.length).fill(false);
      c.steps.forEach((s, i) => {
        if (s.drum) busy[i] = true;
        for (const ev of [s.lead, s.harm, s.bass]) {
          for (let j = 0; ev && j < ev.len; j++) busy[(i + j) % c.length] = true;
        }
      });
      let gap = 0;
      let worst = 0;
      for (let i = 0; i < 2 * c.length; i++) {
        gap = busy[i % c.length] ? 0 : gap + 1;
        worst = Math.max(worst, gap);
      }
      expect(worst).toBeLessThan(8);
    });
  }

  it('Act II tracks are as loud as Act I tracks', () => {
    const act1 = ACT1.map((n) => loudness(TRACKS[n]));
    const lo = Math.min(...act1) - 1;
    const hi = Math.max(...act1) + 1;
    for (const [name, def] of Object.entries(ACT2_TRACKS)) {
      const db = loudness(def);
      expect(db, name).toBeGreaterThanOrEqual(lo);
      expect(db, name).toBeLessThanOrEqual(hi);
    }
  });

  it('Act III tracks sit inside the loudness range Acts I and II already span', () => {
    const old = Object.values(TRACKS).map(loudness);
    for (const [name, def] of Object.entries(ACT3_TRACKS)) {
      const db = loudness(def);
      expect(db, name).toBeGreaterThanOrEqual(Math.min(...old));
      expect(db, name).toBeLessThanOrEqual(Math.max(...old));
    }
  });

  it('the Overwriter is the most intense track: the fastest, and its climax the busiest passage in the game', () => {
    const boss = ACT3_TRACKS.overwriter;
    const climax = onsetRate(boss, boss.order[boss.order.length - 1]);
    for (const [name, def] of Object.entries(ALL)) {
      if (def === boss) continue;
      expect(boss.bpm, name).toBeGreaterThan(def.bpm);
      for (const key of Object.keys(def.sections)) expect(climax, `${name}.${key}`).toBeGreaterThan(onsetRate(def, key));
    }
  });

  it('the Overwriter builds: every section at least as busy as the one before', () => {
    const boss = ACT3_TRACKS.overwriter;
    const rates = boss.order.map((key) => onsetRate(boss, key));
    expect(rates.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < rates.length; i++) expect(rates[i], boss.order[i]).toBeGreaterThanOrEqual(rates[i - 1]);
    expect(rates[rates.length - 1]).toBeGreaterThan(2 * rates[0]);
  });
});

describe('sound effects', () => {
  type Tone = Parameters<Kit['tone']>[0];
  type Noise = Parameters<Kit['noise']>[0];

  /** Plays an effect into a kit that records every voice instead of making sound. */
  function record(name: keyof typeof SFX): { tones: Tone[]; noises: Noise[] } {
    const tones: Tone[] = [];
    const noises: Noise[] = [];
    const kit: Kit = {
      tone: (o) => void tones.push(o),
      noise: (o) => void noises.push(o),
      run: (notes, gap, o) => notes.forEach((f, i) => tones.push({ ...o, f, at: (o.at ?? 0) + i * gap })),
    };
    SFX[name].play(kit);
    return { tones, noises };
  }

  const hz = (f: number | string): number => (typeof f === 'string' ? noteFreq(f) : f);

  for (const name of Object.keys(SFX) as (keyof typeof SFX)[]) {
    it(`${name}: every voice has a real pitch, a level and a length`, () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.99);
      const { tones, noises } = record(name);
      vi.restoreAllMocks();
      expect(tones.length + noises.length).toBeGreaterThan(0);
      let end = 0;
      for (const t of tones) {
        for (const f of [t.f, t.to ?? t.f]) {
          expect(hz(f)).toBeGreaterThanOrEqual(20);
          expect(hz(f)).toBeLessThanOrEqual(12000);
        }
        expect(t.v).toBeGreaterThan(0);
        expect(t.v).toBeLessThanOrEqual(0.7);
        expect(t.d).toBeGreaterThan(0);
        expect(t.at ?? 0).toBeGreaterThanOrEqual(0);
        end = Math.max(end, (t.at ?? 0) + t.d);
      }
      for (const n of noises) {
        for (const f of [n.f, n.to ?? n.f]) {
          expect(f).toBeGreaterThanOrEqual(20);
          expect(f).toBeLessThanOrEqual(12000);
        }
        expect(n.v).toBeGreaterThan(0);
        expect(n.v).toBeLessThanOrEqual(0.7);
        expect(n.d).toBeGreaterThan(0);
        expect(n.at ?? 0).toBeGreaterThanOrEqual(0);
        end = Math.max(end, (n.at ?? 0) + n.d);
      }
      expect(end).toBeLessThanOrEqual(3);
    });
  }

  it('family cries and the achievement chime are short', () => {
    const length = (name: keyof typeof SFX): number => {
      const { tones, noises } = record(name);
      return Math.max(...[...tones, ...noises].map((v) => (v.at ?? 0) + v.d));
    };
    for (const cry of ['crab', 'cricket', 'eel', 'wasp', 'owl'] as const) expect(length(cry), cry).toBeLessThanOrEqual(0.8);
    for (const cry of ['spider', 'mole', 'shifter', 'toad', 'automaton', 'overwriter'] as const) {
      expect(length(cry), cry).toBeLessThanOrEqual(0.8);
    }
    expect(length('achievement')).toBeLessThanOrEqual(1.2);
    expect(length('roomSolved')).toBeLessThanOrEqual(1.2);
  });

  it('a solved room is a jingle: the music ducks under it; the world sounds do not duck', () => {
    expect(SFX.roomSolved.duck).toBeGreaterThan(0);
    for (const name of ['raise', 'lower', 'rowMove', 'substitute', 'sweep', 'clank', 'lectern', 'doorOpen'] as const) {
      expect(SFX[name].duck, name).toBeUndefined();
    }
  });

  it('what one command can set off on many rows at once never piles up', () => {
    for (const name of ['raise', 'lower', 'rowMove', 'substitute', 'sweep', 'clank'] as const) {
      expect(SFX[name].minGap, name).toBeGreaterThan(0);
    }
  });
});
