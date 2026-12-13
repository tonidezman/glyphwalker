/**
 * Small readability rules from the playtest: text to type is not a key to press, and key lists in prose read as
 * keys.
 */
import { describe, expect, it } from 'vitest';
import { fitStage, MIN_SHARE } from '../src/battle/stage';
import { rich } from '../src/core/util';
import { boonText } from '../src/modes/gauntlet/view';

describe('game text', () => {
  it('a backtick span is a keycap, but one with a space in it is code to type', () => {
    expect(rich('Press `3l`.')).toBe('Press <kbd>3l</kbd>.');
    expect(rich('Each signpost needs an arrow ` -->` at its end.')).toBe('Each signpost needs an arrow <code> --&gt;</code> at its end.');
    expect(rich('Start every line with `- [ ] `.')).toContain('<code>- [ ] </code>');
  });

  it("a gloss's key list reads as keys, its prose stays prose", () => {
    const html = boonText('Repeating a find or a search (; , n N) costs no keys.');
    expect(html.match(/<kbd/g)).toHaveLength(4);
    expect(html).toContain('<kbd class="">;</kbd>');
    expect(boonText('The delete operator d costs no key (its motion still does).')).not.toContain('<kbd');
    expect(boonText("Marks and the jump list (m ' ` <C-o>) cost no key.").match(/<kbd/g)).toHaveLength(4);
  });
});

describe('the battle stage', () => {
  // a 1280x720 canvas: the hero at 30% across, the enemy at 66%
  const hero = { x: 384, w: 160, h: 160, rise: 5 };
  const enemy = { x: 845, w: 200, h: 200, rise: 12 };
  const plates = [
    { left: 26, right: 285, top: 21, bottom: 112 },
    { left: 995, right: 1254, top: 21, bottom: 98 },
  ];

  it('keeps the usual spot and size when the plates and the panel leave room', () => {
    expect(fitStage(277, 360, plates, [hero, enemy], 9)).toEqual({ base: 277, k: [1, 1] });
  });

  it('stands the fighters on a panel that climbs, and shrinks them to fit under the top of the screen', () => {
    const fit = fitStage(277, 180, plates, [hero, enemy], 9);
    expect(fit.base).toBe(171);
    expect(fit.k[0]).toBeCloseTo((171 - 9) / 165);
    expect(fit.base - (hero.h + hero.rise) * fit.k[0]).toBeGreaterThanOrEqual(9);
    expect(fit.base - (enemy.h + enemy.rise) * fit.k[1]).toBeGreaterThanOrEqual(9);
  });

  it('never lets a plate cover a fighter that stands under it', () => {
    const wide = [{ left: 26, right: 421, top: 26, bottom: 135 }, plates[1]];
    const fit = fitStage(277, 300, wide, [hero, enemy], 9);
    const top = fit.base - (hero.h + hero.rise) * fit.k[0];
    expect(top).toBeGreaterThanOrEqual(135 + 9);
    // the other fighter is not under that plate, so it keeps its size
    expect(fit.k[1]).toBe(1);
  });

  it('draws a fighter no smaller than a minimum share, however cramped', () => {
    expect(fitStage(277, 40, plates, [hero], 9).k[0]).toBe(MIN_SHARE);
  });
});
