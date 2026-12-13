import { playNoise, playTone, type Core } from './engine';
import { noteFreq } from './notes';

type WaveName = 'sine' | 'triangle' | 'square' | 'sawtooth' | 'p50' | 'p25' | 'p12';

interface T {
  /** Waveform (default p25). */
  w?: WaveName;
  /** Frequency in Hz or a note name. */
  f: number | string;
  /** Slide target (Hz or note name). */
  to?: number | string;
  /** Start offset in seconds. */
  at?: number;
  d: number;
  v: number;
  a?: number;
  /** 'decay' (default) or 'hold'. */
  env?: 'decay' | 'hold';
  echo?: number;
  vib?: number;
  lp?: number;
  detune?: number;
}

interface N {
  at?: number;
  d: number;
  v: number;
  type?: BiquadFilterType;
  f: number;
  to?: number;
  q?: number;
  a?: number;
  swell?: boolean;
  echo?: number;
}

/** Tiny drawing kit handed to each effect; applies the caller's pitch/volume. */
export interface Kit {
  tone(o: T): void;
  noise(o: N): void;
  /** Play `notes` one after another, `gap` seconds apart. */
  run(notes: (number | string)[], gap: number, o: Omit<T, 'f'>): void;
}

export interface SfxDef {
  play(k: Kit): void;
  /** Duck the music for this many seconds (jingles). */
  duck?: number;
  /** Minimum seconds between triggers. */
  minGap?: number;
}

const hz = (f: number | string): number => (typeof f === 'string' ? noteFreq(f) : f);
export const jitter = (amount: number): number => 1 + (Math.random() * 2 - 1) * amount;

export function makeKit(core: Core, pitch: number, volume: number): Kit {
  const t0 = core.ctx.currentTime + 0.005;
  const waveOf = (w: WaveName): OscillatorType | PeriodicWave =>
    w === 'p50' ? core.p50 : w === 'p25' ? core.p25 : w === 'p12' ? core.p12 : w;
  const kit: Kit = {
    tone(o) {
      playTone(core.ctx, core.sfxOut, {
        wave: waveOf(o.w ?? 'p25'),
        freq: hz(o.f) * pitch,
        slideTo: o.to === undefined ? undefined : hz(o.to) * pitch,
        t: t0 + (o.at ?? 0),
        dur: o.d,
        vol: o.v * volume,
        attack: o.a ?? 0.004,
        env: o.env ?? 'decay',
        release: 0.05,
        vibRate: o.vib ? 6 : undefined,
        vibDepth: o.vib,
        vibDelay: 0.08,
        lp: o.lp,
        detune: o.detune,
        send: core.sfxEcho,
        sendLevel: o.echo ?? 0,
      });
    },
    noise(o) {
      playNoise(core, core.sfxOut, {
        t: t0 + (o.at ?? 0),
        dur: o.d,
        vol: o.v * volume,
        filter: o.type ?? 'bandpass',
        freq: o.f * pitch,
        freqTo: o.to === undefined ? undefined : o.to * pitch,
        q: o.q,
        attack: o.a,
        env: o.swell ? 'swell' : 'decay',
        send: core.sfxEcho,
        sendLevel: o.echo ?? 0,
      });
    },
    run(notes, gap, o) {
      notes.forEach((f, i) => kit.tone({ ...o, f, at: (o.at ?? 0) + i * gap }));
    },
  };
  return kit;
}
