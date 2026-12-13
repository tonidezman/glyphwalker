/**
 * The Game shell: held keys and their repeats, scene switches, and the crash guard. Runs on the fake DOM of
 * platform-dom.ts with fake timers, so "hold `l` for 2 s" is a press, two seconds of frames, and a release.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Scene } from '../src/core/game';
import { installDom, lift, press } from './platform-dom';

vi.mock('../src/audio', () => ({ audio: { unlock() {}, sfx() {}, music() {}, duck() {} } }));

/** A scene that writes down every key it hears. */
class Rec implements Scene {
  keys: string[] = [];
  repeats: string[] = [];
  ups: string[] = [];
  /** Set for a scene standing in for the world, where a held h j k l walks the hero. */
  walks = false;
  onKey?: (tok: string, repeat: boolean) => void;
  update() {}
  render() {}
  key(tok: string, repeat = false) {
    (repeat ? this.repeats : this.keys).push(tok);
    this.onKey?.(tok, repeat);
  }
  keyUp(tok: string) {
    this.ups.push(tok);
  }
  /** Keystrokes heard, typed and repeated. */
  get heard() {
    return this.keys.length + this.repeats.length;
  }
}

let Game: typeof import('../src/core/game').Game;
let rulesMod: typeof import('../src/rules');

beforeEach(async () => {
  installDom();
  vi.useFakeTimers();
  vi.resetModules();
  rulesMod = await import('../src/rules');
  ({ Game } = await import('../src/core/game'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A scene standing in for the world: held h j k l walk the hero there. */
function walker() {
  const w = new Rec();
  w.walks = true;
  return w;
}

/** A game on a page of its own, showing `scene` (switched in at once). */
function gameWith(scene: Scene) {
  installDom();
  const game = new Game();
  game.go(scene, 'none');
  return game;
}

/** Hold `key` for `ms` (frames keep running), then let go. */
function hold(key: string, ms: number) {
  press(key);
  vi.advanceTimersByTime(ms);
  lift(key);
}

describe('a held key never follows the player into the next scene', () => {
  it('a key that leaves the scene (the title choosing the Arena) does not repeat into the battle', () => {
    const title = new Rec();
    const battle = new Rec();
    const game = gameWith(title);
    title.onKey = (tok) => tok === 'l' && game.go(battle, 'shatter');
    hold('l', 2000);
    expect(title.keys).toEqual(['l']);
    expect(battle.heard).toBe(0);
  });

  it('walking into a bug and holding on: the fight opens with no keys typed', () => {
    const world = walker();
    const battle = new Rec();
    const game = gameWith(world);
    // the third step bumps the slime
    world.onKey = () => world.heard === 3 && game.go(battle, 'shatter');
    hold('l', 1800);
    expect(world.heard).toBe(3);
    expect(battle.heard).toBe(0);
  });

  it('Enter held on the title neither opens a hole in the Dojo nor types into it', () => {
    const title = new Rec();
    const dojo = new Rec();
    const hole = new Rec();
    const game = gameWith(title);
    title.onKey = (tok) => tok === '<CR>' && game.go(dojo, 'iris');
    dojo.onKey = (tok) => tok === '<CR>' && game.go(hole, 'iris');
    hold('Enter', 1500);
    expect(dojo.heard).toBe(0);
    expect(hole.heard).toBe(0);
  });

  it('a key pressed during a transition is dropped and starts no hold', () => {
    const a = new Rec();
    const b = new Rec();
    const game = gameWith(a);
    game.go(b, 'fade');
    vi.advanceTimersByTime(100);
    hold('j', 2000);
    expect(a.heard + b.heard).toBe(0);
  });

  it('a scene switched without a transition stops the hold too, and only the scene that saw the key down hears it come up', () => {
    const a = new Rec();
    const b = new Rec();
    const game = gameWith(a);
    a.onKey = (_tok, repeat) => repeat && game.go(b, 'none');
    hold('k', 2000);
    expect(a.repeats).toEqual(['k']);
    expect(b.heard).toBe(0);
    expect(a.ups).toEqual(['k']);
    expect(b.ups).toEqual([]);
  });

  it('a scene that re-enters itself (the world changing maps) keeps the hold: the hero walks on', () => {
    const world = walker();
    const game = gameWith(world);
    world.onKey = (_tok, repeat) => repeat && world.repeats.length === 3 && game.go(world, 'iris');
    press('l');
    vi.advanceTimersByTime(2000);
    // three repeats before the door, none while the iris closes and opens, and more on the other side
    expect(world.repeats.length).toBeGreaterThan(10);
    lift('l');
    expect(world.ups).toEqual(['l']);
  });

  it('within one scene a held key still repeats, and letting go stops it', () => {
    const a = new Rec();
    gameWith(a);
    hold('j', 1500);
    const n = a.heard;
    expect(a.keys).toEqual(['j']);
    expect(a.repeats.length).toBeGreaterThan(5);
    expect(a.ups).toEqual(['j']);
    vi.advanceTimersByTime(1000);
    expect(a.heard).toBe(n);
  });
});

describe('key repeat', () => {
  it('on Normal repeat, a deliberate press of up to 450 ms is one keystroke', () => {
    rulesMod.setSettings({ keyRepeat: 'normal' });
    for (const ms of [150, 250, 300, 400, 450]) {
      const a = new Rec();
      gameWith(a);
      hold('l', ms);
      expect(a.heard, `${ms} ms`).toBe(1);
    }
  });

  it('on Fast repeat (the default), a quick tap is one keystroke and a held key walks', () => {
    rulesMod.setSettings({ keyRepeat: 'fast' });
    for (const ms of [100, 150, 250]) {
      const tap = walker();
      gameWith(tap);
      hold('l', ms);
      expect(tap.heard, `${ms} ms`).toBe(1);
    }
    const walk = walker();
    gameWith(walk);
    hold('l', 800);
    expect(walk.heard).toBeGreaterThan(5);
  });

  it('on Fast, a slow, deliberate press in a battle stays one keystroke', () => {
    // the beetle's "A letter got doubled. Delete it." (par wwlx), each key held for about a third of a second
    rulesMod.setSettings({ keyRepeat: 'fast' });
    const battle = new Rec();
    gameWith(battle);
    for (const k of ['w', 'w', 'l', 'x']) hold(k, 320);
    expect(battle.keys).toEqual(['w', 'w', 'l', 'x']);
    expect(battle.repeats).toEqual([]);
    // held on past half a second, a key still repeats there (holding j to run down a file)
    hold('j', 800);
    expect(battle.repeats.length).toBeGreaterThan(3);
  });

  it('on Fast, only a held h j k l in the world repeats at once: every other key waits half a second', () => {
    rulesMod.setSettings({ keyRepeat: 'fast' });
    const world = walker();
    gameWith(world);
    for (const k of ['h', 'j', 'k', 'l']) {
      world.repeats = [];
      hold(k, 320);
      expect(world.repeats.length, k).toBeGreaterThan(0);
    }
    for (const k of ['w', 'x', 'f', '0', 'G', 'Enter']) {
      world.repeats = [];
      hold(k, 450);
      expect(world.repeats, k).toEqual([]);
    }
  });

  it('Normal and Slow never repeat sooner than they say, walking or not', () => {
    for (const keyRepeat of ['normal', 'slow'] as const) {
      rulesMod.setSettings({ keyRepeat });
      const wait = keyRepeat === 'normal' ? 450 : 750;
      for (const scene of [walker(), new Rec()]) {
        gameWith(scene);
        hold('l', wait);
        hold('x', wait);
        expect(scene.keys, `${keyRepeat}, walks: ${scene.walks}`).toEqual(['l', 'x']);
        expect(scene.repeats, `${keyRepeat}, walks: ${scene.walks}`).toEqual([]);
      }
    }
  });

  it('the Options setting turns repeats off or slows them down', () => {
    rulesMod.setSettings({ keyRepeat: 'off' });
    const off = new Rec();
    gameWith(off);
    hold('l', 3000);
    expect(off.heard).toBe(1);

    rulesMod.setSettings({ keyRepeat: 'slow' });
    const slow = new Rec();
    gameWith(slow);
    hold('l', 700);
    expect(slow.heard).toBe(1);
    hold('l', 1500);
    expect(slow.heard).toBeGreaterThan(2);

    rulesMod.setSettings({ keyRepeat: 'normal' });
    const normal = new Rec();
    gameWith(normal);
    hold('l', 1500);
    expect(normal.heard).toBeGreaterThan(2 * slow.heard);
  });

  it('the system repeats of a held key are still ignored (the game repeats it once, at its own pace)', () => {
    const a = new Rec();
    gameWith(a);
    press('l');
    for (let i = 0; i < 5; i++) press('l', { repeat: true });
    expect(a.heard).toBe(1);
    lift('l');
  });
});

describe('the crash guard', () => {
  /** A scene that throws from `where` once `armed` is set. */
  class Faulty extends Rec {
    armed = false;
    frames = 0;
    constructor(private where: 'update' | 'render' | 'key' | 'enter' | 'exit') {
      super();
    }
    private trip(here: string) {
      if (this.armed && this.where === here) throw new Error(`boom in ${here}`);
    }
    enter() {
      this.trip('enter');
    }
    exit() {
      this.trip('exit');
    }
    update() {
      this.frames++;
      this.trip('update');
    }
    render() {
      this.trip('render');
    }
    key(tok: string, repeat = false) {
      super.key(tok, repeat);
      this.trip('key');
    }
  }

  class Counting extends Rec {
    frames = 0;
    update() {
      this.frames++;
    }
  }

  const card = () => (document.getElementById('ui') as unknown as { querySelector(s: string): { innerHTML: string } | null }).querySelector('.g-halt');

  /** A game showing `scene`, whose crash card leads to a fresh `title`. */
  function guarded(scene: Scene) {
    const game = gameWith(scene);
    const title = new Counting();
    game.fallback = () => game.go(title, 'fade');
    return { game, title };
  }

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.mocked(console.error).mockRestore());

  for (const where of ['update', 'render', 'key'] as const) {
    it(`an exception in a scene's ${where} shows the card instead of freezing; Enter goes back to the title`, () => {
      const bad = new Faulty(where);
      const { game, title } = guarded(bad);
      vi.advanceTimersByTime(100);
      bad.armed = true;
      if (where === 'key') expect(() => press('x')).not.toThrow();
      vi.advanceTimersByTime(200);
      expect(card()?.innerHTML).toContain('Something went wrong. Press Enter to return to the title; your progress is saved.');
      // and, quieter, where to report it should it happen again
      expect(card()?.innerHTML).toContain('github.com/tonidezman/glyphwalker/issues');
      expect(console.error).toHaveBeenCalled();
      expect(game.errors.at(-1)).toBeInstanceOf(Error);
      // the broken scene gets no more frames or keys; other keys don't close the card
      const frames = bad.frames;
      press('j');
      vi.advanceTimersByTime(500);
      expect(bad.frames).toBe(frames);
      expect(bad.keys).not.toContain('j');
      expect(card()).not.toBeNull();
      // Enter: the card goes, the title comes up and runs
      press('Enter');
      expect(card()).toBeNull();
      vi.advanceTimersByTime(1000);
      expect(game.scene).toBe(title);
      expect(title.frames).toBeGreaterThan(10);
      press('k');
      expect(title.keys).toEqual(['k']);
    });
  }

  it('an exception as a scene enters shows the card too', () => {
    const first = new Rec();
    const { game, title } = guarded(first);
    const bad = new Faulty('enter');
    bad.armed = true;
    game.go(bad, 'fade');
    vi.advanceTimersByTime(1000);
    expect(card()).not.toBeNull();
    press('Enter');
    vi.advanceTimersByTime(1000);
    expect(game.scene).toBe(title);
  });

  it('an exception as a scene is left is logged, and the next scene still opens', () => {
    const bad = new Faulty('exit');
    const { game } = guarded(bad);
    bad.armed = true;
    const next = new Counting();
    game.go(next, 'fade');
    vi.advanceTimersByTime(1000);
    expect(card()).toBeNull();
    expect(console.error).toHaveBeenCalled();
    expect(game.scene).toBe(next);
    expect(next.frames).toBeGreaterThan(5);
  });

  it('an unhandled rejection shows the card', () => {
    const ok = new Counting();
    const { game, title } = guarded(ok);
    (window as unknown as { dispatch(t: string, e: object): void }).dispatch('unhandledrejection', { reason: new Error('chunk failed'), preventDefault() {} });
    expect(card()).not.toBeNull();
    expect(game.errors.at(-1)).toEqual(new Error('chunk failed'));
    press('Enter');
    vi.advanceTimersByTime(1000);
    expect(game.scene).toBe(title);
  });

  it('a held key stops when the card goes up', () => {
    const bad = new Faulty('update');
    guarded(bad);
    press('l');
    vi.advanceTimersByTime(100);
    bad.armed = true;
    vi.advanceTimersByTime(2000);
    expect(bad.repeats).toEqual([]);
  });

  describe('a file that would not load: a new version went up while the page was open', () => {
    const fire = (type: string, e: object) => (window as unknown as { dispatch(t: string, e: object): void }).dispatch(type, e);
    /** What Vite's loader dispatches when a file it loads on demand does not arrive. */
    const preloadError = () => fire('vite:preloadError', { payload: new Error('Failed to fetch dynamically imported module'), preventDefault() {} });

    it('offers a reload instead of the title, and keeps a card up while the page reloads', () => {
      const ok = new Counting();
      const { game, title } = guarded(ok);
      const reload = vi.fn();
      game.reload = reload;
      vi.advanceTimersByTime(100);
      preloadError();
      expect(card()?.innerHTML).toContain('Part of the game could not be loaded: most likely a new version has come out since this page was opened. Press Enter to load it; your progress is saved.');
      expect(card()?.innerHTML).toContain('github.com/tonidezman/glyphwalker/issues');
      // the failed load then reaches whoever asked for it: the crash card does not take the offer's place
      fire('unhandledrejection', { reason: new Error('chunk failed'), preventDefault() {} });
      expect(card()?.innerHTML).toContain('a new version');
      expect(card()?.innerHTML).not.toContain('Something went wrong');
      expect(game.errors.at(-1)).toEqual(new Error('chunk failed'));
      // the scene underneath waits, and other keys don't close the card
      const frames = ok.frames;
      press('j');
      vi.advanceTimersByTime(500);
      expect(ok.frames).toBe(frames);
      expect(ok.keys).toEqual([]);
      expect(reload).not.toHaveBeenCalled();
      // Enter reloads, under a card that only waits (so the tab-close guard has no game in play to ask about)
      press('Enter');
      expect(reload).toHaveBeenCalledTimes(1);
      expect(game.halting).toBe(true);
      expect(card()?.innerHTML).toContain('Loading the new version');
      expect(card()?.innerHTML).not.toContain('continue');
      vi.advanceTimersByTime(1000);
      expect(game.scene).toBe(ok);
      expect(title.frames).toBe(0);
      // should the reload be slow, Enter asks for it again
      press('Enter');
      expect(reload).toHaveBeenCalledTimes(2);
      expect(game.halting).toBe(true);
    });

    it('a scene whose files would not load leaves the offer up, not the crash card', async () => {
      const first = new Counting();
      const { game, title } = guarded(first);
      game.reload = vi.fn();
      const failed = Promise.reject(new Error('Failed to fetch dynamically imported module'));
      game.go(failed, 'fade');
      preloadError();
      await vi.advanceTimersByTimeAsync(1000);
      expect(card()?.innerHTML).toContain('a new version');
      expect(game.errors.at(-1)).toEqual(new Error('Failed to fetch dynamically imported module'));
      press('Enter');
      expect(game.reload).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1000);
      expect(game.scene).not.toBe(title);
    });

    it('offline, it puts nothing up: the screen that asked for the file says to reconnect', () => {
      vi.stubGlobal('navigator', { onLine: false });
      const { game } = guarded(new Counting());
      game.reload = vi.fn();
      preloadError();
      expect(card()).toBeNull();
      expect(game.halting).toBe(false);
    });
  });
});
