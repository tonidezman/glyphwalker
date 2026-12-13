/*
 * Glyphwalker audio — fully synthesized chiptune music + sound effects (WebAudio only).
 *
 *   audio.unlock()            call from a user gesture
 *   audio.sfx('hit')          one-shot effect
 *   audio.music('hamlet')     looping track with crossfade (null stops)
 *
 * Importing this module has no side effects and is safe without `window`/`AudioContext`.
 */
import { createCore, setBusVolumes, TrackPlayer, type Core } from './engine';
import { makeKit, SFX, type SfxName } from './sfx';
import { compileTrack, loadTrack, trackDef, type CompiledTrack, type MusicName } from './tracks';

export type { SfxName } from './sfx';
export type { MusicName } from './tracks';

const STORAGE_KEY = 'glyphwalker.audio';
const CROSSFADE = 0.6;
const TICK_MS = 30;

let core: Core | null = null;
let coreFailed = false;
/** True between a resume() call and its completion, so sounds from that same gesture still play. */
let resuming = false;
let player: TrackPlayer | null = null;
/** The track the game asked for (may be ahead of what is audible before unlock). */
let wanted: MusicName | null = null;
/** The track the player is hearing; it lags `wanted` while an Act III track is still loading. */
let playing: MusicName | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let userDuck = 1;
let musicVolume = 0.7;
let sfxVolume = 0.8;
let settingsLoaded = false;
const compiled: Partial<Record<MusicName, CompiledTrack>> = {};
const lastPlayed: Partial<Record<SfxName, number>> = {};

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function loadSettings(): void {
  if (settingsLoaded) return;
  settingsLoaded = true;
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw) as { music?: unknown; sfx?: unknown };
    if (typeof data.music === 'number') musicVolume = clamp01(data.music);
    if (typeof data.sfx === 'number') sfxVolume = clamp01(data.sfx);
  } catch {
    /* corrupt or unavailable storage: keep defaults */
  }
}

function saveSettings(): void {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify({ music: musicVolume, sfx: sfxVolume }));
  } catch {
    /* storage full or blocked: volumes just won't persist */
  }
}

function isHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden;
}

function tick(): void {
  if (!core || !player) return;
  // background tabs throttle timers to ~1s, so look further ahead there
  player.schedule(core.ctx.currentTime + (isHidden() ? 1.6 : 0.2));
}

function startTrack(): void {
  if (!core) return;
  const name = wanted;
  // asked for again before an Act III track it was waiting on arrived: it never stopped
  if (player && name === playing) return;
  const def = name ? trackDef(name) : undefined;
  if (name && !def) {
    // its chunk is still on the way: the current track plays on until it arrives
    loadTrack(name).then(
      () => {
        if (wanted === name && playing !== name) startTrack();
      },
      () => undefined,
    );
    return;
  }
  if (player) {
    player.stop(CROSSFADE);
    player = null;
  }
  playing = name;
  if (name && def) {
    const data = (compiled[name] ??= compileTrack(def, [], name));
    player = new TrackPlayer(core, def, data, core.ctx.currentTime + 0.08, CROSSFADE);
    tick();
  }
  if (player && timer === null) {
    timer = setInterval(tick, TICK_MS);
  } else if (!player && timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

function applyDuck(level: number, at: number, timeConstant: number): void {
  if (!core) return;
  const g = core.duckGain.gain;
  g.cancelScheduledValues(at);
  g.setTargetAtTime(level, at, timeConstant);
}

export const audio = {
  /** Must be called from a user gesture (keydown). Creates/resumes the AudioContext. Safe to call repeatedly. */
  unlock(): void {
    if (!core) {
      if (coreFailed) return;
      loadSettings();
      core = createCore(musicVolume, sfxVolume);
      if (!core) {
        coreFailed = true;
        return;
      }
      core.duckGain.gain.value = userDuck;
      if (wanted) startTrack();
    }
    if (core.ctx.state === 'suspended' && !resuming) {
      resuming = true;
      core.ctx
        .resume()
        .catch(() => undefined)
        .finally(() => {
          resuming = false;
        });
    }
  },

  sfx(name: SfxName, opts?: { volume?: number; pitch?: number }): void {
    if (!core || (core.ctx.state !== 'running' && !resuming)) return;
    const def = SFX[name];
    if (!def) return;
    const now = core.ctx.currentTime;
    if (def.minGap !== undefined) {
      const last = lastPlayed[name];
      if (last !== undefined && now - last < def.minGap) return;
    }
    lastPlayed[name] = now;
    def.play(makeKit(core, opts?.pitch ?? 1, opts?.volume ?? 1));
    if (def.duck) {
      // jingles: pull the music down, then let it return to the caller's duck level
      applyDuck(userDuck * 0.25, now, 0.03);
      core.duckGain.gain.setTargetAtTime(userDuck, now + def.duck, 0.25);
    }
  },

  /** Switch looping background track with a ~0.6s crossfade. null stops music. */
  music(name: MusicName | null): void {
    if (name === wanted) return;
    wanted = name;
    if (core) startTrack();
  },

  /** Temporarily lower music (e.g. during dialog), 0..1 multiplier with short ramp. */
  duck(amount: number): void {
    userDuck = clamp01(amount);
    if (core) applyDuck(userDuck, core.ctx.currentTime, 0.08);
  },

  setMusicVolume(v: number): void {
    loadSettings();
    musicVolume = clamp01(v);
    if (core) setBusVolumes(core, musicVolume, sfxVolume);
    saveSettings();
  },

  setSfxVolume(v: number): void {
    loadSettings();
    sfxVolume = clamp01(v);
    if (core) setBusVolumes(core, musicVolume, sfxVolume);
    saveSettings();
  },

  getMusicVolume(): number {
    loadSettings();
    return musicVolume;
  },

  getSfxVolume(): number {
    loadSettings();
    return sfxVolume;
  },
};
