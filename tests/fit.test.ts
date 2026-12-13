/**
 * The card a phone, a keyboardless tablet or a tiny window sees before the game (src/ui/fit.ts): never on a laptop
 * or a desktop, dismissed by a key the game then never sees, and gone by itself once a window grows big enough.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitHtml, fitIssue, MIN_HEIGHT, MIN_WIDTH, whenPlayable, type Device } from '../src/ui/fit';
import { installDom } from './platform-dom';

const desk = (width: number, height: number): Device => ({ width, height, finePointer: true, coarsePointer: false });

describe('who sees the card', () => {
  it('never a laptop or a desktop, whatever its everyday window', () => {
    for (const [w, h] of [
      [1280, 720],
      [1920, 1080],
      [1366, 657], // a 1366 x 768 laptop, less the browser's bars and the taskbar
      [1280, 600],
      [1440, 790],
      [960, 1000], // half of a wide screen
      [2560, 1300],
    ])
      expect(fitIssue(desk(w, h)), `${w}x${h}`).toBeNull();
    // a touchscreen laptop and a tablet with a trackpad have a precise pointer too
    expect(fitIssue({ width: 1366, height: 700, finePointer: true, coarsePointer: true })).toBeNull();
    // a browser that knows no pointer media features is judged by its size alone
    expect(fitIssue({ width: 1280, height: 700, finePointer: false, coarsePointer: false })).toBeNull();
  });

  it('a phone or a tablet with only fingers to point with, whatever its size', () => {
    for (const [w, h] of [
      [390, 664],
      [750, 342],
      [834, 1194],
      [1366, 1024],
    ])
      expect(fitIssue({ width: w, height: h, finePointer: false, coarsePointer: true }), `${w}x${h}`).toBe('touch');
  });

  it('a window smaller than the game is laid out for', () => {
    expect(fitIssue(desk(MIN_WIDTH, MIN_HEIGHT))).toBeNull();
    expect(fitIssue(desk(MIN_WIDTH - 1, 900))).toBe('small');
    expect(fitIssue(desk(1600, MIN_HEIGHT - 1))).toBe('small');
    expect(fitIssue(desk(640, 420))).toBe('small');
  });

  it('says why, and how to play anyway', () => {
    expect(fitHtml('touch')).toContain('played with a keyboard');
    expect(fitHtml('touch')).toMatch(/connect a keyboard/);
    expect(fitHtml('small')).toMatch(/zoom out/);
    for (const issue of ['touch', 'small'] as const) expect(fitHtml(issue)).toContain('Play anyway');
  });
});

/** A page of this size and pointer, with the card's promise watched. */
function page(width: number, height: number, touch = false) {
  const dom = installDom({ media: { '(any-pointer: fine)': !touch, '(any-pointer: coarse)': touch } });
  dom.window.innerWidth = width;
  dom.window.innerHeight = height;
  let started = false;
  void whenPlayable().then(() => (started = true));
  const card = () => dom.document.body.children.find((c) => c.className === 'fit') ?? null;
  const key = (key: string, mods: { ctrlKey?: boolean; metaKey?: boolean } = {}) => {
    const e = { key, ctrlKey: false, metaKey: false, altKey: false, ...mods, stopped: false, prevented: false, stopPropagation() { this.stopped = true; }, preventDefault() { this.prevented = true; } };
    dom.window.dispatch('keydown', e);
    return e;
  };
  return { dom, card, key, started: () => started };
}

const settle = () => new Promise((ok) => setTimeout(ok, 0));

describe('the card', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is not put up at all on a desktop: the game starts at once', async () => {
    const p = page(1280, 720);
    await settle();
    expect(p.card()).toBeNull();
    expect(p.started()).toBe(true);
  });

  it('on a phone, waits; Enter plays anyway, and the game never sees that Enter', async () => {
    const p = page(390, 664, true);
    await settle();
    expect(p.card()).not.toBeNull();
    expect(p.started()).toBe(false);
    // the browser's zoom keys are the browser's
    p.key('-', { ctrlKey: true });
    p.key('x');
    await settle();
    expect(p.started()).toBe(false);
    const enter = p.key('Enter');
    expect(enter.stopped).toBe(true);
    expect(enter.prevented).toBe(true);
    await settle();
    expect(p.started()).toBe(true);
    expect(p.card()).toBeNull();
    // the card's listeners went with it
    expect(p.dom.window.listeners('keydown')).toBe(0);
    expect(p.dom.window.listeners('resize')).toBe(0);
  });

  it('in a small desktop window, goes by itself once the window is made big enough', async () => {
    const p = page(640, 420);
    await settle();
    expect(p.card()).not.toBeNull();
    p.dom.window.innerWidth = 700;
    p.dom.window.dispatch('resize');
    await settle();
    expect(p.started()).toBe(false);
    p.dom.window.innerWidth = 1280;
    p.dom.window.innerHeight = 720;
    p.dom.window.dispatch('resize');
    await settle();
    expect(p.started()).toBe(true);
    expect(p.card()).toBeNull();
  });
});
