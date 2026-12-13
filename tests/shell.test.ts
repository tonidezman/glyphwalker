import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSave, loadSave, newSave, writeSave } from '../src/core/save';
import { getDifficulty, getSettings, rules, setDifficulty, setSettings } from '../src/rules';
import { applySettings, changeSettings } from '../src/rules/display';
import { NewGameSetup, type SetupEvent } from '../src/rules/newgame';
import { adoptFreePlay, enterFreePlay, freePlayDifficulty, howToSeen, markHowToSeen, setFreePlayDifficulty } from '../src/rules/prefs';

/** Stands in for the browser's localStorage. */
class MemoryStorage {
  private m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
}

let storage: MemoryStorage;
beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
  setDifficulty('medium');
});
afterEach(() => vi.unstubAllGlobals());

/** Feed keys; return the event of each. */
const press = (s: NewGameSetup, ...keys: string[]): SetupEvent[] => keys.map((k) => s.key(k));

describe('New Adventure setup', () => {
  it('starts on the difficulty cards with Medium chosen', () => {
    const s = new NewGameSetup({ hasSave: false, showHowTo: false });
    expect(s.step).toBe('difficulty');
    expect(s.difficulty).toBe('medium');
    expect(s.stepNumber).toBe(1);
  });

  it('asks before erasing a saved adventure', () => {
    const no = new NewGameSetup({ hasSave: true, showHowTo: false });
    expect(no.step).toBe('overwrite');
    expect(no.stepNumber).toBe(0);
    expect(press(no, 'x', 'n')).toEqual(['none', 'cancel']);
    const yes = new NewGameSetup({ hasSave: true, showHowTo: false });
    expect(press(yes, 'y')).toEqual(['next']);
    expect(yes.step).toBe('difficulty');
  });

  it('moves along the cards with h/l and j/k, stops at the ends, and jumps with 0 and $', () => {
    const s = new NewGameSetup({ hasSave: false, showHowTo: false });
    expect(press(s, 'l')).toEqual(['move']);
    expect(s.difficulty).toBe('hard');
    expect(press(s, 'j', 'l', '<Right>')).toEqual(['move', 'none', 'none']);
    expect(s.difficulty).toBe('hardcore');
    expect(press(s, '0')).toEqual(['move']);
    expect(s.difficulty).toBe('easy');
    expect(press(s, 'h', 'k', '<Up>')).toEqual(['none', 'none', 'none']);
    expect(press(s, '$', '<Left>')).toEqual(['move', 'move']);
    expect(s.difficulty).toBe('hard');
  });

  it('goes back to the title from the cards with Esc or q', () => {
    for (const k of ['<Esc>', 'q', '<C-[>']) {
      expect(press(new NewGameSetup({ hasSave: false, showHowTo: false }), k), k).toEqual(['cancel']);
    }
  });

  it('walks difficulty, familiarity and confirm, keeping choices when stepping back', () => {
    const s = new NewGameSetup({ hasSave: false, showHowTo: false });
    expect(press(s, 'l', 'l', '<CR>')).toEqual(['move', 'move', 'next']);
    expect(s.step).toBe('familiarity');
    expect(s.stepNumber).toBe(2);
    expect(s.familiarity).toBe('new');
    expect(press(s, 'j', 'j', 'j')).toEqual(['move', 'move', 'none']);
    expect(s.familiarity).toBe('home');
    expect(press(s, '<CR>')).toEqual(['next']);
    expect(s.step).toBe('confirm');
    expect(s.stepNumber).toBe(3);
    expect(press(s, '<Esc>', 'k', '<Esc>')).toEqual(['back', 'move', 'back']);
    expect(s.step).toBe('difficulty');
    expect(s.difficulty).toBe('hardcore');
    expect(press(s, '<CR>', 'l', 'x', '<CR>')).toEqual(['next', 'next', 'none', 'start']);
    expect([s.difficulty, s.familiarity]).toEqual(['hardcore', 'basics']);
  });

  it('shows the how-to card before starting when asked to, and counts it among the steps', () => {
    const s = new NewGameSetup({ hasSave: false, showHowTo: true });
    expect([s.stepNumber, s.stepCount]).toEqual([1, 4]);
    expect(press(s, '<CR>', '<CR>')).toEqual(['next', 'next']);
    // the confirm card is not the last one: Enter goes on to how to play, which is 4 / 4
    expect([s.step, s.stepNumber, s.begins]).toEqual(['confirm', 3, false]);
    expect(press(s, '<CR>')).toEqual(['next']);
    expect([s.step, s.stepNumber, s.stepCount, s.begins]).toEqual(['howto', 4, 4, true]);
    const once = new NewGameSetup({ hasSave: false, showHowTo: false });
    press(once, '<CR>', '<CR>');
    expect([once.step, once.stepNumber, once.stepCount, once.begins]).toEqual(['confirm', 3, 3, true]);
    expect(press(s, 'q', ' ')).toEqual(['back', 'next']);
    expect(press(s, 'j', '<CR>')).toEqual(['none', 'start']);
  });
});

describe('free play difficulty (Arena and Golf Dojo)', () => {
  it('pins the mode in effect the first time the title is shown', () => {
    setDifficulty('hard');
    expect(enterFreePlay()).toBe('hard');
    setDifficulty('easy'); // an adventure on Easy
    expect(enterFreePlay()).toBe('hard');
    expect(getDifficulty()).toBe('hard');
  });

  it('is changed from the options and survives an adventure in another mode', () => {
    setFreePlayDifficulty('hardcore');
    expect(getDifficulty()).toBe('hardcore');
    expect(rules().arena.hearts).toBe(rules('hardcore').arena.hearts);
    setDifficulty('easy');
    expect(freePlayDifficulty()).toBe('hardcore');
    enterFreePlay();
    expect(getDifficulty()).toBe('hardcore');
  });

  it('follows a new adventure\'s mode until one is picked in Options', () => {
    setDifficulty('medium');
    expect(enterFreePlay()).toBe('medium');
    adoptFreePlay('easy'); // a learner starts an Easy adventure: the Daily and the Arena follow
    expect(enterFreePlay()).toBe('easy');
    setFreePlayDifficulty('hard');
    adoptFreePlay('easy');
    expect(enterFreePlay()).toBe('hard');
  });

  it('ignores a damaged preference', () => {
    storage.setItem('glyphwalker.freeplay', 'nightmare');
    setDifficulty('hard');
    expect(freePlayDifficulty()).toBe('hard');
  });

  it('shows the how-to card once', () => {
    expect(howToSeen()).toBe(false);
    markHowToSeen();
    expect(howToSeen()).toBe(true);
  });
});

describe('saves', () => {
  it('round-trip with their difficulty', () => {
    writeSave(newSave('hard', { familiarity: 'basics' }));
    const s = loadSave()!;
    expect(s.difficulty).toBe('hard');
    expect(s.runes).toContain('$');
  });

  it('carry an adventure from before modes over as Medium', () => {
    const { difficulty: _d, ...rest } = newSave('medium');
    storage.setItem('glyphwalker.save.v1', JSON.stringify({ ...rest, version: 1, map: 'wordwood', runes: ['w', 'b', 'e'] }));
    const s = loadSave()!;
    expect(s.version).toBe(2);
    expect(s.difficulty).toBe('medium');
    expect(s.map).toBe('wordwood');
    expect(s.runes).toEqual(['w', 'b', 'e']);
    clearSave();
    expect(loadSave()).toBeNull();
  });

  it('fall back to Medium when the stored mode is unknown', () => {
    storage.setItem('glyphwalker.save.v2', JSON.stringify({ ...newSave('easy'), difficulty: 'nightmare' }));
    expect(loadSave()!.difficulty).toBe('medium');
  });

  it('ignore other versions and garbage', () => {
    storage.setItem('glyphwalker.save.v2', JSON.stringify({ ...newSave('easy'), version: 3 }));
    expect(loadSave()).toBeNull();
    storage.setItem('glyphwalker.save.v2', '{oops');
    expect(loadSave()).toBeNull();
  });
});

describe('accessibility settings on the page', () => {
  const fakeRoot = () => {
    const props = new Map<string, string>();
    const classes = new Set<string>();
    const root = {
      style: { setProperty: (k: string, v: string) => props.set(k, v) },
      dataset: {} as Record<string, string>,
      classList: { toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) },
    };
    return { root, props, classes };
  };

  afterEach(() => setSettings({ textScale: 100, calm: false }));

  it('scale the interface unit and flag calm mode', () => {
    const { root, props, classes } = fakeRoot();
    setSettings({ textScale: 150, calm: true });
    applySettings(root as unknown as HTMLElement);
    expect(props.get('--text-scale')).toBe('1.5');
    expect(root.dataset.textScale).toBe('150');
    expect(classes.has('calm')).toBe(true);
    setSettings({ textScale: 125, calm: false });
    applySettings(root as unknown as HTMLElement);
    expect(props.get('--text-scale')).toBe('1.25');
    expect(classes.has('calm')).toBe(false);
  });

  it('are stored when changed, even with no page to show them on', () => {
    changeSettings({ textScale: 125 });
    expect(getSettings().textScale).toBe(125);
    expect(JSON.parse(storage.getItem('glyphwalker.settings')!)).toMatchObject({ textScale: 125 });
  });
});
