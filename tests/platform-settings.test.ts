/**
 * Display and input settings: calm mode follows the system's reduced-motion preference until the player sets it,
 * the colour palette and key repeat are kept, and the page carries them for the stylesheets.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installDom, MemoryStorage } from './platform-dom';

const REDUCE = '(prefers-reduced-motion: reduce)';

let rules: typeof import('../src/rules');
let display: typeof import('../src/rules/display');

/** A fresh page (and a freshly loaded settings module) with this system preference and these stored settings. */
async function boot(opts: { reduce?: boolean; stored?: object | string } = {}) {
  const storage = new MemoryStorage();
  if (opts.stored !== undefined) storage.setItem('glyphwalker.settings', typeof opts.stored === 'string' ? opts.stored : JSON.stringify(opts.stored));
  installDom({ media: { [REDUCE]: !!opts.reduce }, storage });
  vi.resetModules();
  rules = await import('../src/rules');
  display = await import('../src/rules/display');
  return storage;
}

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe('calm mode', () => {
  it('is on by default when the system asks for reduced motion', async () => {
    await boot({ reduce: true });
    expect(rules.getSettings().calm).toBe(true);
    display.applySettings();
    expect(document.documentElement.classList.contains('calm')).toBe(true);
  });

  it('is off by default otherwise', async () => {
    await boot({ reduce: false });
    expect(rules.getSettings().calm).toBe(false);
  });

  it('once the player sets it, their choice wins over the system, both ways', async () => {
    let storage = await boot({ reduce: true });
    display.changeSettings({ calm: false });
    storage = await boot({ reduce: true, stored: storage.getItem('glyphwalker.settings')! });
    expect(rules.getSettings().calm).toBe(false);
    display.changeSettings({ calm: true });
    await boot({ reduce: false, stored: storage.getItem('glyphwalker.settings')! });
    expect(rules.getSettings().calm).toBe(true);
  });

  it('changing another setting does not pin calm mode', async () => {
    const storage = await boot({ reduce: false });
    display.changeSettings({ textScale: 125 });
    expect(JSON.parse(storage.getItem('glyphwalker.settings')!)).toEqual({ textScale: 125 });
    await boot({ reduce: true, stored: storage.getItem('glyphwalker.settings')! });
    expect(rules.getSettings()).toMatchObject({ textScale: 125, calm: true });
  });

  it('works with no matchMedia at all', async () => {
    await boot();
    vi.stubGlobal('window', {});
    expect(rules.reloadSettings().calm).toBe(false);
  });
});

describe('the colour palette and key repeat', () => {
  it('default to the standard palette and fast repeat', async () => {
    await boot();
    expect(rules.getSettings()).toMatchObject({ palette: 'standard', keyRepeat: 'fast' });
  });

  it('are kept, and the palette is put on the page for palette.css', async () => {
    const storage = await boot();
    display.changeSettings({ palette: 'cb', keyRepeat: 'slow' });
    expect(document.documentElement.dataset.palette).toBe('cb');
    await boot({ stored: storage.getItem('glyphwalker.settings')! });
    expect(rules.getSettings()).toMatchObject({ palette: 'cb', keyRepeat: 'slow' });
    display.applySettings();
    expect(document.documentElement.dataset.palette).toBe('cb');
  });

  it('ignore stored values they do not know, and a damaged record', async () => {
    await boot({ stored: { palette: 'neon', keyRepeat: 'turbo', textScale: 175, calm: 'yes' } });
    expect(rules.getSettings()).toEqual({ textScale: 100, calm: false, keyRepeat: 'fast', palette: 'standard' });
    await boot({ stored: '{oops' });
    expect(rules.getSettings()).toEqual({ textScale: 100, calm: false, keyRepeat: 'fast', palette: 'standard' });
  });

  it('the Options lists every choice', async () => {
    await boot();
    expect(rules.KEY_REPEATS).toEqual(['off', 'slow', 'normal', 'fast']);
    expect(rules.PALETTES).toEqual(['standard', 'cb']);
    const { KEY_REPEAT } = await import('../src/core/game');
    for (const k of rules.KEY_REPEATS) expect(k in KEY_REPEAT, k).toBe(true);
    expect(KEY_REPEAT.off).toBeNull();
    expect(KEY_REPEAT.normal!.delay).toBeGreaterThanOrEqual(450);
    expect(KEY_REPEAT.slow!.delay).toBeGreaterThan(KEY_REPEAT.normal!.delay);
    // Fast, the default, keeps held walking responsive
    expect(KEY_REPEAT.fast!.delay).toBeLessThan(KEY_REPEAT.normal!.delay);
    expect(KEY_REPEAT.fast!.delay).toBeLessThanOrEqual(300);
  });
});
