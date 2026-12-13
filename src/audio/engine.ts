import { midiToFreq } from './notes';
import type { CompiledTrack, NoteEvent, TrackDef, VoiceCfg } from './tracks';

/** Base bus levels; user volumes (0..1) multiply these. */
const MUSIC_BASE = 0.26;
const SFX_BASE = 0.5;

export interface Core {
  ctx: AudioContext;
  master: GainNode;
  /** Track players connect here. */
  musicIn: GainNode;
  duckGain: GainNode;
  musicVol: GainNode;
  /** SFX voices connect here. */
  sfxOut: GainNode;
  /** Send input for the short SFX echo. */
  sfxEcho: GainNode;
  noise: AudioBuffer;
  p50: PeriodicWave;
  p25: PeriodicWave;
  p12: PeriodicWave;
}

/** Band-limited pulse wave with a slightly softened top end. */
function pulseWave(ctx: AudioContext, duty: number, harmonics = 28): PeriodicWave {
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) {
    const soften = 1 / (1 + 0.8 * (n / harmonics) ** 2);
    real[n] = (2 / (n * Math.PI)) * Math.sin(2 * Math.PI * n * duty) * soften;
    imag[n] = (2 / (n * Math.PI)) * (1 - Math.cos(2 * Math.PI * n * duty)) * soften;
  }
  return ctx.createPeriodicWave(real, imag);
}

export function createCore(musicVolume: number, sfxVolume: number): Core | null {
  const g = globalThis as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  if (!Ctor) return null;
  let ctx: AudioContext;
  try {
    ctx = new Ctor({ latencyHint: 'interactive' });
  } catch {
    return null;
  }

  // master: limiter-style compressor -> destination
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 8;
  comp.ratio.value = 10;
  comp.attack.value = 0.003;
  comp.release.value = 0.18;
  comp.connect(ctx.destination);
  const master = ctx.createGain();
  // the compressor adds several dB of automatic make-up gain; compensate before it
  master.gain.value = 0.5;
  master.connect(comp);

  // music: musicIn -> gentle lowpass -> duck -> volume -> master
  const musicIn = ctx.createGain();
  const musicLp = ctx.createBiquadFilter();
  musicLp.type = 'lowpass';
  musicLp.frequency.value = 8500;
  musicLp.Q.value = 0.3;
  const duckGain = ctx.createGain();
  const musicVol = ctx.createGain();
  musicVol.gain.value = MUSIC_BASE * musicVolume;
  musicIn.connect(musicLp).connect(duckGain).connect(musicVol).connect(master);

  // sfx: sfxOut -> lowpass -> master, plus a short echo send
  const sfxOut = ctx.createGain();
  sfxOut.gain.value = SFX_BASE * sfxVolume;
  const sfxLp = ctx.createBiquadFilter();
  sfxLp.type = 'lowpass';
  sfxLp.frequency.value = 11000;
  sfxLp.Q.value = 0.3;
  sfxOut.connect(sfxLp).connect(master);

  const sfxEcho = ctx.createGain();
  const delay = ctx.createDelay(0.5);
  delay.delayTime.value = 0.13;
  const fb = ctx.createGain();
  fb.gain.value = 0.32;
  const echoLp = ctx.createBiquadFilter();
  echoLp.type = 'lowpass';
  echoLp.frequency.value = 3200;
  sfxEcho.connect(delay);
  delay.connect(echoLp);
  echoLp.connect(fb).connect(delay);
  echoLp.connect(sfxOut);

  // 2s of white noise shared by every noise voice
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  return {
    ctx,
    master,
    musicIn,
    duckGain,
    musicVol,
    sfxOut,
    sfxEcho,
    noise,
    p50: pulseWave(ctx, 0.5),
    p25: pulseWave(ctx, 0.25),
    p12: pulseWave(ctx, 0.125),
  };
}

export function setBusVolumes(core: Core, musicVolume: number, sfxVolume: number): void {
  const t = core.ctx.currentTime;
  core.musicVol.gain.setTargetAtTime(MUSIC_BASE * musicVolume, t, 0.03);
  core.sfxOut.gain.setTargetAtTime(SFX_BASE * sfxVolume, t, 0.03);
}

// ---------------------------------------------------------------------------
// Voices
// ---------------------------------------------------------------------------

export interface ToneOpts {
  wave: OscillatorType | PeriodicWave;
  freq: number;
  t: number;
  dur: number;
  vol: number;
  attack?: number;
  release?: number;
  /** 'hold' = sustain then release (default); 'decay' = exponential fade across dur. */
  env?: 'hold' | 'decay';
  /** hold only: sustain level relative to vol, reached after a short decay. */
  sustain?: number;
  slideTo?: number;
  slideTime?: number;
  detune?: number;
  vibRate?: number;
  /** Vibrato depth in cents. */
  vibDepth?: number;
  vibDelay?: number;
  /** Optional lowpass cutoff applied to this voice. */
  lp?: number;
  send?: AudioNode;
  sendLevel?: number;
}

export function playTone(ctx: AudioContext, dest: AudioNode, o: ToneOpts): void {
  const t = Math.max(o.t, ctx.currentTime);
  const dur = Math.max(o.dur, 0.01);
  const vol = Math.max(o.vol, 0);
  if (vol <= 0) return;
  const nodes: AudioNode[] = [];

  const osc = ctx.createOscillator();
  if (typeof o.wave === 'string') osc.type = o.wave as OscillatorType;
  else osc.setPeriodicWave(o.wave);
  osc.frequency.setValueAtTime(Math.max(o.freq, 1), t);
  if (o.slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(o.slideTo, 1), t + (o.slideTime ?? dur));
  }
  if (o.detune) osc.detune.setValueAtTime(o.detune, t);
  nodes.push(osc);

  const gain = ctx.createGain();
  nodes.push(gain);
  const a = Math.min(o.attack ?? 0.005, dur * 0.5);
  const g = gain.gain;
  g.setValueAtTime(0, t);
  g.linearRampToValueAtTime(vol, t + a);
  let end: number;
  if (o.env === 'decay') {
    g.exponentialRampToValueAtTime(Math.max(vol * 0.002, 1e-5), t + dur);
    g.linearRampToValueAtTime(0, t + dur + 0.012);
    end = t + dur + 0.03;
  } else {
    const r = o.release ?? 0.03;
    const s = vol * (o.sustain ?? 1);
    if (s !== vol) g.linearRampToValueAtTime(s, t + a + Math.min(0.07, (dur - a) * 0.5));
    g.setValueAtTime(s, t + dur);
    g.linearRampToValueAtTime(0, t + dur + r);
    end = t + dur + r + 0.02;
  }

  let lfo: OscillatorNode | null = null;
  if (o.vibDepth && o.vibRate) {
    lfo = ctx.createOscillator();
    lfo.frequency.value = o.vibRate;
    const lg = ctx.createGain();
    const vd = t + (o.vibDelay ?? 0);
    lg.gain.setValueAtTime(0, t);
    lg.gain.setValueAtTime(0, vd);
    lg.gain.linearRampToValueAtTime(o.vibDepth, vd + 0.12);
    lfo.connect(lg).connect(osc.detune);
    lfo.start(t);
    lfo.stop(end);
    nodes.push(lfo, lg);
  }

  if (o.lp) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.lp;
    osc.connect(f).connect(gain);
    nodes.push(f);
  } else {
    osc.connect(gain);
  }
  gain.connect(dest);
  if (o.send && o.sendLevel) {
    const sg = ctx.createGain();
    sg.gain.value = o.sendLevel;
    gain.connect(sg).connect(o.send);
    nodes.push(sg);
  }

  osc.onended = () => {
    for (const n of nodes) n.disconnect();
  };
  osc.start(t);
  osc.stop(end);
}

export interface NoiseOpts {
  t: number;
  dur: number;
  vol: number;
  filter: BiquadFilterType;
  freq: number;
  freqTo?: number;
  q?: number;
  attack?: number;
  /** 'decay' (default) = hit then exponential fade; 'swell' = fade in then out. */
  env?: 'decay' | 'swell';
  send?: AudioNode;
  sendLevel?: number;
}

export function playNoise(core: Core, dest: AudioNode, o: NoiseOpts): void {
  const { ctx } = core;
  const t = Math.max(o.t, ctx.currentTime);
  const dur = Math.max(o.dur, 0.008);
  if (o.vol <= 0) return;
  const nodes: AudioNode[] = [];

  const src = ctx.createBufferSource();
  src.buffer = core.noise;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = o.filter;
  filter.frequency.setValueAtTime(Math.max(o.freq, 10), t);
  if (o.freqTo !== undefined) {
    if (o.env === 'swell') {
      filter.frequency.exponentialRampToValueAtTime(Math.max(o.freqTo, 10), t + dur * 0.5);
      filter.frequency.exponentialRampToValueAtTime(Math.max(o.freq, 10), t + dur);
    } else {
      filter.frequency.exponentialRampToValueAtTime(Math.max(o.freqTo, 10), t + dur);
    }
  }
  filter.Q.value = o.q ?? 0.7;
  const gain = ctx.createGain();
  const g = gain.gain;
  g.setValueAtTime(0, t);
  if (o.env === 'swell') {
    g.linearRampToValueAtTime(o.vol, t + dur * 0.5);
    g.linearRampToValueAtTime(0, t + dur);
  } else {
    const a = Math.min(o.attack ?? 0.002, dur * 0.5);
    g.linearRampToValueAtTime(o.vol, t + a);
    g.exponentialRampToValueAtTime(Math.max(o.vol * 0.002, 1e-5), t + dur);
    g.linearRampToValueAtTime(0, t + dur + 0.012);
  }
  src.connect(filter).connect(gain).connect(dest);
  nodes.push(src, filter, gain);
  if (o.send && o.sendLevel) {
    const sg = ctx.createGain();
    sg.gain.value = o.sendLevel;
    gain.connect(sg).connect(o.send);
    nodes.push(sg);
  }
  src.onended = () => {
    for (const n of nodes) n.disconnect();
  };
  src.start(t, Math.random() * 1.5);
  src.stop(t + dur + 0.03);
}

// ---------------------------------------------------------------------------
// Step sequencer
// ---------------------------------------------------------------------------

function wave(core: Core, duty: 50 | 25 | 12): PeriodicWave {
  return duty === 50 ? core.p50 : duty === 25 ? core.p25 : core.p12;
}

/** Plays one compiled track in a loop on its own fader. */
export class TrackPlayer {
  private readonly out: GainNode;
  private readonly echoIn: GainNode;
  private readonly graph: AudioNode[] = [];
  private readonly stepDur: number;
  private step = 0;
  private nextTime: number;
  private stopped = false;

  constructor(
    private readonly core: Core,
    private readonly def: TrackDef,
    private readonly data: CompiledTrack,
    startAt: number,
    fadeIn: number,
  ) {
    const { ctx } = core;
    this.stepDur = 60 / def.bpm / 4;
    this.nextTime = startAt;

    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0, ctx.currentTime);
    this.out.gain.setValueAtTime(0, startAt);
    this.out.gain.linearRampToValueAtTime(1, startAt + fadeIn);
    this.out.connect(core.musicIn);

    // tempo-synced echo (dotted 8th)
    this.echoIn = ctx.createGain();
    const delay = ctx.createDelay(1.5);
    delay.delayTime.value = Math.min(this.stepDur * 3, 1.4);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    const fb = ctx.createGain();
    fb.gain.value = def.echoFeedback ?? 0.3;
    this.echoIn.connect(delay);
    delay.connect(lp);
    lp.connect(fb).connect(delay);
    lp.connect(this.out);
    this.graph.push(this.out, this.echoIn, delay, lp, fb);
  }

  /** Schedule every step that starts before `horizon` (AudioContext time). */
  schedule(horizon: number): void {
    if (this.stopped || this.data.length === 0) return;
    const now = this.core.ctx.currentTime;
    if (this.nextTime < now - 0.02) {
      // fell behind (throttled tab): skip the missed steps rather than bursting them
      const missed = Math.ceil((now - this.nextTime) / this.stepDur);
      this.step = (this.step + missed) % this.data.length;
      this.nextTime += missed * this.stepDur;
    }
    while (this.nextTime < horizon) {
      this.playStep(this.step, this.nextTime);
      this.step = (this.step + 1) % this.data.length;
      this.nextTime += this.stepDur;
    }
  }

  stop(fade: number): void {
    if (this.stopped) return;
    this.stopped = true;
    const { ctx } = this.core;
    const t = ctx.currentTime;
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0, t, fade / 4);
    const graph = this.graph;
    setTimeout(() => {
      for (const n of graph) n.disconnect();
    }, (fade + 1.5) * 1000);
  }

  private playStep(i: number, time: number): void {
    const ev = this.data.steps[i];
    const { def } = this;
    let t = time;
    if (def.swing) {
      const pos = i % 4;
      if (pos === 2) t += def.swing * 2 * this.stepDur;
      else if (pos === 3) t += def.swing * this.stepDur;
    }
    if (ev.lead) this.pulse(ev.lead, def.lead, t);
    if (ev.harm) this.pulse(ev.harm, def.harm, t);
    if (ev.bass) this.bass(ev.bass, t);
    if (ev.drum) this.drum(ev.drum, t);
  }

  private pulse(ev: NoteEvent, cfg: VoiceCfg, t: number): void {
    const { core } = this;
    const full = ev.len * this.stepDur;
    const dur = Math.max(full * cfg.gate, 0.04);
    const vol = cfg.vol / Math.sqrt(ev.midi.length);
    const vib = cfg.vib && dur > 0.28 ? cfg.vib : 0;
    for (const m of ev.midi) {
      const base: ToneOpts = {
        wave: wave(core, cfg.duty),
        freq: midiToFreq(m),
        t,
        dur,
        vol,
        attack: cfg.attack ?? 0.006,
        release: Math.min(0.06, full * 0.3),
        sustain: 0.72,
        vibRate: vib ? 5.5 : undefined,
        vibDepth: vib || undefined,
        vibDelay: 0.16,
        send: this.echoIn,
        sendLevel: cfg.echo ?? 0,
      };
      playTone(core.ctx, this.out, base);
      if (cfg.detune) {
        playTone(core.ctx, this.out, {
          ...base,
          vol: vol * 0.45,
          detune: cfg.detune,
          vibRate: undefined,
          vibDepth: undefined,
          sendLevel: 0,
        });
      }
    }
  }

  private bass(ev: NoteEvent, t: number): void {
    const { core, def } = this;
    const full = ev.len * this.stepDur;
    const dur = Math.max(full * def.bass.gate, 0.05);
    for (const m of ev.midi) {
      const freq = midiToFreq(m);
      playTone(core.ctx, this.out, {
        wave: 'triangle',
        freq,
        t,
        dur,
        vol: def.bass.vol,
        attack: 0.006,
        release: Math.min(0.05, full * 0.3),
        sustain: 0.85,
      });
      // a touch of pulse so the bass still reads on small speakers
      playTone(core.ctx, this.out, {
        wave: core.p25,
        freq,
        t,
        dur,
        vol: def.bass.vol * 0.1,
        attack: 0.006,
        release: Math.min(0.05, full * 0.3),
        sustain: 0.6,
      });
    }
  }

  private drum(ch: string, t: number): void {
    const { core, def } = this;
    const v = def.drumVol;
    const out = this.out;
    switch (ch) {
      case 'k':
        playTone(core.ctx, out, {
          wave: 'sine', freq: 150, slideTo: 46, slideTime: 0.1, t, dur: 0.16, vol: v * 1.5,
          env: 'decay', attack: 0.002,
        });
        playNoise(core, out, { t, dur: 0.02, vol: v * 0.35, filter: 'lowpass', freq: 1400 });
        break;
      case 's':
        playNoise(core, out, { t, dur: 0.13, vol: v * 0.9, filter: 'bandpass', freq: 1900, q: 0.8 });
        playTone(core.ctx, out, {
          wave: 'triangle', freq: 200, slideTo: 140, t, dur: 0.07, vol: v * 0.6, env: 'decay',
          attack: 0.002,
        });
        break;
      case 'h':
        playNoise(core, out, { t, dur: 0.035, vol: v * 0.4, filter: 'highpass', freq: 7000 });
        break;
      case 'o':
        playNoise(core, out, { t, dur: 0.16, vol: v * 0.36, filter: 'highpass', freq: 6500 });
        break;
      case 'w':
        playNoise(core, out, {
          t, dur: this.stepDur * 14, vol: v * 0.7, filter: 'lowpass', freq: 220, freqTo: 1000,
          q: 1.2, env: 'swell', send: this.echoIn, sendLevel: 0.3,
        });
        break;
    }
  }
}
