/**
 * Two tabs on one save: a tab holding an older copy of the adventure must never write it over the progress
 * another tab saved since, and the App is told so it can say what happened.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSave, isStale, loadSave, newSave, SAVE_KEY, watchSave, whenStale, writeSave, type SaveData } from '../src/core/save';
import { installDom } from './platform-dom';

beforeEach(() => {
  installDom();
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 12, 9));
});
afterEach(() => {
  whenStale(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A tab pressing Continue: its own copy of the stored adventure. */
const openTab = () => loadSave()!;
const later = (ms = 1000) => vi.advanceTimersByTime(ms);

describe('a stale tab', () => {
  it('closing an idle second tab no longer wipes the progress made in the first', () => {
    writeSave(newSave('medium'));
    const b = openTab(); // tab B: Continue, then idle in the world
    later();
    const a = openTab(); // tab A: Continue, find runes and a chest, :w
    a.runes.push('w', 'b', 'e');
    a.chests.push('hamlet.c');
    expect(writeSave(a)).toBe(true);
    later();
    // tab B closes: its pagehide writes the copy it loaded
    expect(writeSave(b)).toBe(false);
    expect(loadSave()!.runes).toEqual(['w', 'b', 'e']);
    expect(loadSave()!.chests).toEqual(['hamlet.c']);
  });

  it('even when both tabs opened the same copy in the same millisecond', () => {
    writeSave(newSave('medium'));
    const a = openTab();
    const b = openTab();
    a.flags.push('from-a');
    expect(writeSave(a)).toBe(true);
    expect(writeSave(b)).toBe(false);
    expect(loadSave()!.flags).toContain('from-a');
  });

  it('a tab keeps saving its own progress, as often as it likes, even within one millisecond', () => {
    writeSave(newSave('medium'));
    const a = openTab();
    for (let i = 0; i < 5; i++) {
      a.stats.steps = i;
      expect(writeSave(a)).toBe(true);
    }
    expect(loadSave()!.stats.steps).toBe(4);
    expect(isStale(a)).toBe(false);
  });

  it('a new adventure begun in another tab is not overwritten by the old one', () => {
    writeSave(newSave('medium'));
    const old = openTab();
    old.stats.steps = 50;
    writeSave(old);
    later();
    // the other tab: New Adventure
    clearSave();
    const fresh = newSave('hard');
    writeSave(fresh);
    old.stats.steps = 51;
    expect(writeSave(old)).toBe(false);
    expect(loadSave()!.difficulty).toBe('hard');
  });

  it('a save from before revisions is protected the same way', () => {
    const { rev: _rev, ...legacy } = newSave('easy');
    localStorage.setItem(SAVE_KEY, JSON.stringify(legacy));
    const a = openTab();
    const b = openTab();
    expect(writeSave(a)).toBe(true);
    expect(writeSave(b)).toBe(false);
  });

  it('a clock turned back does not let an old copy win', () => {
    writeSave(newSave('medium'));
    const b = openTab();
    const a = openTab();
    expect(writeSave(a)).toBe(true);
    vi.setSystemTime(Date.UTC(2020, 0, 1));
    expect(writeSave(a)).toBe(true);
    expect(writeSave(b)).toBe(false);
  });

  it('a refused write is reported', () => {
    const told = vi.fn();
    whenStale(told);
    writeSave(newSave('medium'));
    const b = openTab();
    const a = openTab();
    writeSave(a);
    writeSave(b);
    expect(told).toHaveBeenCalledTimes(1);
  });
});

describe('watching the other tabs', () => {
  const storageEvent = (key: string | null) => (window as unknown as { dispatch(t: string, e: object): void }).dispatch('storage', { key });

  it('tells the tab whose adventure went on elsewhere, once its copy is out of date', () => {
    writeSave(newSave('medium'));
    let live: SaveData | null = openTab();
    const stale = vi.fn();
    const stop = watchSave(() => live, stale);
    // this tab's own write, or another key changing, is nothing to worry about
    writeSave(live);
    storageEvent(SAVE_KEY);
    storageEvent('glyphwalker.settings');
    expect(stale).not.toHaveBeenCalled();
    // the other tab saves
    later();
    const other = openTab();
    writeSave(other);
    storageEvent(SAVE_KEY);
    expect(stale).toHaveBeenCalledTimes(1);
    // no adventure open here (the title): nothing to say
    live = null;
    storageEvent(SAVE_KEY);
    expect(stale).toHaveBeenCalledTimes(1);
    stop();
  });
});
