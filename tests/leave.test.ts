/**
 * Where Ctrl-W closes browser tabs (Windows, Linux, ChromeOS), a Vim reflex must not end the session: during play,
 * closing the tab asks first (src/core/leave.ts). On the title, under a card, and on a Mac, nothing is asked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closesTabOnCtrlW, guardTabClose } from '../src/core/leave';
import { installDom } from './platform-dom';

/** A window that keeps its listeners. */
function fakeWindow() {
  const map = new Map<string, ((e: unknown) => void)[]>();
  return {
    addEventListener: (t: string, fn: (e: unknown) => void) => map.set(t, [...(map.get(t) ?? []), fn]),
    removeEventListener: (t: string, fn: (e: unknown) => void) => map.set(t, (map.get(t) ?? []).filter((f) => f !== fn)),
    listeners: (t: string) => (map.get(t) ?? []).length,
    /** Closing the tab: did the page ask first? */
    close() {
      const e = { asked: false, returnValue: undefined as unknown, preventDefault() { this.asked = true; } };
      for (const fn of map.get('beforeunload') ?? []) fn(e);
      return e;
    },
  };
}

describe('closing the tab', () => {
  it('is guarded only where Ctrl-W closes tabs', () => {
    for (const p of ['Win32', 'Windows', 'Linux x86_64', 'Linux', 'Chrome OS', 'CrOS x86_64']) expect(closesTabOnCtrlW(p), p).toBe(true);
    for (const p of ['MacIntel', 'macOS', 'iPhone', 'iPad']) expect(closesTabOnCtrlW(p), p).toBe(false);
  });

  it('asks only while the game is being played, and no more once the guard is lifted', () => {
    const win = fakeWindow();
    let playing = false;
    const stop = guardTabClose(() => playing, win as unknown as Window, 'Win32');
    expect(win.close().asked).toBe(false);
    playing = true;
    const e = win.close();
    expect(e.asked).toBe(true);
    expect(e.returnValue).toBe('');
    stop();
    expect(win.listeners('beforeunload')).toBe(0);
    expect(win.close().asked).toBe(false);
  });

  it('on a Mac (Cmd-W closes tabs there, and the game leaves it alone) nothing is installed', () => {
    const win = fakeWindow();
    guardTabClose(() => true, win as unknown as Window, 'MacIntel');
    expect(win.listeners('beforeunload')).toBe(0);
  });
});

// the App's scenes, as far as it needs them (as in platform-title.test.ts)
vi.mock('../src/audio', () => ({
  audio: { unlock() {}, sfx() {}, music() {}, duck() {}, getMusicVolume: () => 0.7, getSfxVolume: () => 0.8, setMusicVolume() {}, setSfxVolume() {} },
}));
vi.mock('../src/modes', () => ({ loadModes: () => Promise.resolve() }));
vi.mock('../src/gfx/sprites', () => ({ sprite: () => ({}), spriteUrl: () => '' }));
vi.mock('../src/world/scene', () => ({
  WorldScene: class {
    update() {}
    render() {}
    key() {}
  },
}));
vi.mock('../src/world/view', () => ({
  WorldView: class {
    map = { w: 10, h: 10, ents: [] };
    resize() {}
    update() {}
    follow() {}
    draw() {}
  },
}));

describe('the game is being played', () => {
  beforeEach(() => {
    installDom();
    vi.useFakeTimers();
    vi.resetModules();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('in the adventure, but not on the title, nor under a card', async () => {
    const { App } = await import('../src/app');
    const app = new App();
    app.title();
    await vi.advanceTimersByTimeAsync(1000);
    expect(app.game.halting).toBe(false);
    expect(app.playing).toBe(false);
    app.adventure(true, 'medium', 'new');
    // a new adventure waits (at most four seconds) for the achievements check the title began
    await vi.advanceTimersByTimeAsync(6000);
    expect(app.game.scene?.constructor.name).toBe('WorldScene');
    expect(app.playing).toBe(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    app.game.crash(new Error('a test crash'));
    expect(app.playing).toBe(false);
    vi.mocked(console.error).mockRestore();
  });
});
