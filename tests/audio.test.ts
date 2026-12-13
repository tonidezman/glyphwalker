import { describe, expect, it } from 'vitest';
import { audio } from '../src/audio';
import { ACT3_TRACKS } from '../src/audio/act3';
import { midiToNote, noteFreq, noteToMidi } from '../src/audio/notes';
import { SFX } from '../src/audio/sfx';
import { ACT3_MUSIC, compileTrack, loadTrack, STEPS_PER_BAR, trackDef, TRACKS, validateTrack } from '../src/audio/tracks';

const ACT1_TRACKS = ['battle', 'boss', 'ending', 'forest', 'golf', 'hamlet', 'mire', 'peaks', 'title'];
const ACT2_TRACKS = ['archive', 'archivist', 'hive', 'lake', 'scriptorium', 'shore', 'vale'];
const ACT3_TRACK_NAMES = ['global', 'normal', 'overwriter', 'range', 'select', 'substitute', 'undertext'];

const ACT1_SFX = [
  'step', 'leap', 'land', 'dash', 'bump', 'locked', 'warp', 'slash', 'cut',
  'chest', 'rune', 'pickup', 'heal', 'gate', 'save', 'dialogBlip', 'dialogNext',
  'menuMove', 'menuSelect', 'menuBack', 'type', 'modeInsert', 'modeNormal', 'bell',
  'encounter', 'hit', 'crit', 'hurt', 'enemyAttack', 'enemyDie', 'timerTick', 'victory', 'defeat',
  'golfDone', 'medalBronze', 'medalSilver', 'medalGold', 'medalAce', 'bossRoar', 'finale',
];
const PHASE3_SFX = [
  'mark', 'jump', 'search', 'lever', 'portcullis', 'seal', 'pageTurn', 'achievement', 'record', 'replay',
  'crab', 'cricket', 'eel', 'wasp', 'owl',
];
const ACT3_SFX = [
  'raise', 'lower', 'rowMove', 'substitute', 'sweep', 'clank', 'lectern', 'roomSolved', 'doorOpen',
  'spider', 'mole', 'shifter', 'toad', 'automaton', 'overwriter',
];

describe('audio module without an AudioContext', () => {
  it('is a safe no-op', () => {
    expect(() => {
      audio.sfx('hit');
      audio.music('title');
      audio.unlock();
      audio.sfx('rune', { volume: 0.5, pitch: 1.2 });
      audio.sfx('owl');
      audio.duck(0.4);
      audio.music('battle');
      audio.music('archivist');
      audio.music('overwriter');
      audio.sfx('toad');
      audio.music(null);
      audio.setMusicVolume(0.5);
      audio.setSfxVolume(2);
    }).not.toThrow();
    expect(audio.getMusicVolume()).toBe(0.5);
    expect(audio.getSfxVolume()).toBe(1);
  });

  it('keeps its API', () => {
    expect(Object.keys(audio).sort()).toEqual(
      ['duck', 'getMusicVolume', 'getSfxVolume', 'music', 'setMusicVolume', 'setSfxVolume', 'sfx', 'unlock'].sort(),
    );
  });
});

describe('notes', () => {
  it('parses note names', () => {
    expect(noteToMidi('A4')).toBe(69);
    expect(noteToMidi('C4')).toBe(60);
    expect(noteToMidi('Bb2')).toBe(46);
    expect(noteToMidi('F#5')).toBe(78);
    expect(noteFreq('A4')).toBeCloseTo(440);
    expect(() => noteToMidi('H2')).toThrow();
  });

  it('names every MIDI note the way noteToMidi reads it back', () => {
    expect(midiToNote(60)).toBe('C4');
    expect(midiToNote(70)).toBe('Bb4');
    expect(midiToNote(78)).toBe('F#5');
    for (let m = 24; m <= 108; m++) expect(noteToMidi(midiToNote(m))).toBe(m);
  });
});

describe('track data', () => {
  const names = Object.keys(TRACKS) as (keyof typeof TRACKS)[];

  it('has the nine Act I tracks and the seven Act II tracks', () => {
    expect([...names].sort()).toEqual([...ACT1_TRACKS, ...ACT2_TRACKS].sort());
  });

  it('has the seven Act III tracks, under the names the game asks for them by', () => {
    expect(Object.keys(ACT3_TRACKS).sort()).toEqual(ACT3_TRACK_NAMES);
    expect([...ACT3_MUSIC].sort()).toEqual(ACT3_TRACK_NAMES);
  });

  for (const [name, def] of Object.entries({ ...TRACKS, ...ACT3_TRACKS })) {
    it(`${name}: bars, channel lengths, note names and ranges are valid`, () => {
      expect(validateTrack(name, def)).toEqual([]);
      const compiled = compileTrack(def);
      expect(compiled.length).toBeGreaterThanOrEqual(16 * STEPS_PER_BAR);
      expect(compiled.length).toBeLessThanOrEqual(32 * STEPS_PER_BAR);
      // every channel actually plays something
      for (const ch of ['lead', 'harm', 'bass', 'drum'] as const) {
        expect(compiled.steps.some((s) => s[ch])).toBe(true);
      }
    });
  }
});

describe('Act III music on demand', () => {
  it('is not there until asked for, then arrives whole', async () => {
    expect(trackDef('undertext')).toBeUndefined();
    expect(trackDef('title')).toBe(TRACKS.title);
    expect(await loadTrack('overwriter')).toBe(ACT3_TRACKS.overwriter);
    for (const name of ACT3_MUSIC) expect(trackDef(name), name).toBe(ACT3_TRACKS[name]);
    expect(await loadTrack('title')).toBe(TRACKS.title);
  });

  // every TypeScript file of the game, as text
  const sources = import.meta.glob<string>('../src/**/*.ts', { query: '?raw', import: 'default', eager: true });

  it("stays out of the game's first chunk: only a dynamic import reaches it", () => {
    const staticImport = /(?:from|import)\s+['"][^'"]*\/act3(?:\/index)?['"]/;
    for (const [f, src] of Object.entries(sources)) expect(src, f).not.toMatch(staticImport);
    expect(sources['../src/audio/tracks.ts']).toContain("import('./act3')");
  });
});

describe('sfx table', () => {
  it('defines every effect: the old ones, the Phase 3 ones and the Act III ones', () => {
    expect(Object.keys(SFX).sort()).toEqual([...ACT1_SFX, ...PHASE3_SFX, ...ACT3_SFX].sort());
    for (const def of Object.values(SFX)) expect(typeof def.play).toBe('function');
  });
});

describe('no audio files', () => {
  // every file under src/audio, whatever its type, as text
  const files = import.meta.glob<string>('../src/audio/**/*', { query: '?raw', import: 'default', eager: true });

  it('ships only TypeScript in src/audio', () => {
    expect(Object.keys(files).length).toBeGreaterThan(5);
    for (const f of Object.keys(files)) expect(f).toMatch(/\.ts$/);
  });

  it('never loads or decodes a sound file', () => {
    for (const [f, src] of Object.entries(files)) {
      expect(src, f).not.toMatch(/\.(mp3|ogg|wav|m4a|flac|aac)\b|new Audio\(|decodeAudioData|fetch\(/);
    }
  });
});
