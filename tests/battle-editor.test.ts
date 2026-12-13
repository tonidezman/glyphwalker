import { describe, expect, it } from 'vitest';
import { rng } from '../src/core/util';
import { lcsMask, SIDE_OFF, staticLines, viewLeft, viewTop } from '../src/ui/editor';

describe('editor scrolling', () => {
  it('shows a short buffer whole', () => {
    expect(viewTop(0, 9, 10, 14)).toBe(0);
    expect(viewTop(5, 0, 14, 14)).toBe(0);
  });

  it('keeps three lines of context as the cursor walks off an edge', () => {
    // 40 lines, 14 visible: rows 0-13, the cursor may sit down to row 10
    expect(viewTop(0, 10, 40, 14)).toBe(0);
    expect(viewTop(0, 11, 40, 14)).toBe(1);
    expect(viewTop(1, 12, 40, 14)).toBe(2);
    expect(viewTop(10, 13, 40, 14)).toBe(10);
    expect(viewTop(10, 12, 40, 14)).toBe(9);
  });

  it('recentres after a far jump, and never shows past either end', () => {
    expect(viewTop(0, 30, 40, 14)).toBe(23);
    expect(viewTop(0, 39, 40, 14)).toBe(26);
    expect(viewTop(0, 25, 60, 14)).toBe(18);
    expect(viewTop(26, 0, 40, 14)).toBe(0);
    expect(viewTop(40, 20, 60, 14)).toBe(13);
  });
});

describe('editor sideways scrolling (a line wider than the pane)', () => {
  it('never scrolls a text that fits', () => {
    expect(viewLeft(0, 40, 44, 44)).toBe(0);
    expect(viewLeft(12, 3, 30, 44)).toBe(0);
  });

  it('follows the cursor off either edge, keeping a few columns of context', () => {
    // a 55-cell line in a 44-column pane: columns 0-43 show, the cursor may go to column 39
    expect(SIDE_OFF).toBe(4);
    expect(viewLeft(0, 39, 56, 44)).toBe(0);
    expect(viewLeft(0, 40, 56, 44)).toBe(1);
    expect(viewLeft(5, 8, 56, 44)).toBe(4);
    expect(viewLeft(5, 20, 56, 44)).toBe(5);
  });

  it('recentres after a far jump ($, 0), and never scrolls past the widest line', () => {
    expect(viewLeft(0, 54, 56, 44)).toBe(12);
    expect(viewLeft(12, 0, 56, 44)).toBe(0);
    expect(viewLeft(0, 70, 120, 32)).toBe(54);
    expect(viewLeft(88, 119, 120, 32)).toBe(88);
  });
});

describe('goal window', () => {
  const text = Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n');
  const rows = (html: string) => [...html.matchAll(/<span class="tx">(.*?)<\/span><\/div>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));
  const gutter = (html: string) => [...html.matchAll(/<span class="no">(.*?)<\/span>/g)].map((m) => m[1]);

  it('shows the whole text with numbers by default', () => {
    const html = staticLines('a\nb');
    expect(rows(html)).toEqual(['a', 'b']);
    expect(gutter(html)).toEqual(['1', '2']);
  });

  it('shows a window around the focus, marking hidden lines instead of numbering', () => {
    const html = staticLines(text, undefined, { rows: 5, focus: 20, numbers: false });
    expect(rows(html)).toEqual(['line 18', 'line 19', 'line 20', 'line 21', 'line 22']);
    expect(gutter(html)).toEqual(['⋮', '', '', '', '⋮']);
    expect(rows(staticLines(text, undefined, { rows: 5, focus: 0 }))[0]).toBe('line 0');
    expect(gutter(staticLines(text, undefined, { rows: 5, focus: 29 }))).toEqual(['26', '27', '28', '29', '30']);
  });

  it('keeps in step with its editor when given the first row: the same lines, numbered alike', () => {
    expect(gutter(staticLines(text, undefined, { rows: 5, top: 7 }))).toEqual(['8', '9', '10', '11', '12']);
    expect(rows(staticLines(text, undefined, { rows: 5, top: 7 }))[0]).toBe('line 7');
    // a buffer longer than the goal: the goal's window stops at its own last line
    expect(gutter(staticLines(text, undefined, { rows: 5, top: 40 }))).toEqual(['26', '27', '28', '29', '30']);
  });

  it('shows the columns its editor shows, marking each side text is cut off (and where a missing character hides)', () => {
    const long = 'short\nabcdefghijklmnopqrstuvwxyz\nmid line';
    const html = staticLines(long, undefined, { left: 6, cols: 10 });
    expect(rows(html)).toEqual([' ', 'ghijklmnop', 'ne']);
    expect([...html.matchAll(/<div class="line([^"]*)">/g)].map((m) => m[1].trim())).toEqual(['more-l', 'more-l more-r', 'more-l']);
    const miss = new Array(long.length).fill(false);
    miss[long.indexOf('y')] = true;
    expect(staticLines(long, miss, { left: 6, cols: 10 })).toContain('<div class="line more-l more-r mark-r">');
    // with no window the whole line shows, unmarked
    expect(rows(staticLines(long))).toEqual(['short', 'abcdefghijklmnopqrstuvwxyz', 'mid line']);
  });

  it('never scrolls a goal past its own widest line: a shorter goal stays whole beside a buffer scrolled right', () => {
    // the buffer beside it is scrolled 11 columns, but this goal fits its 32 columns
    expect(rows(staticLines('fn cast(spell, power, at)', undefined, { left: 11, cols: 32 }))).toEqual(['fn cast(spell, power, at)']);
    // a goal wider than the pane follows, up to its own end (and the cell after it, as the editor counts)
    const wide = 'abcdefghijklmnopqrstuvwxyz';
    expect(rows(staticLines(wide, undefined, { left: 20, cols: 10 }))).toEqual(['rstuvwxyz']);
    expect(rows(staticLines(wide, undefined, { left: 5, cols: 10 }))).toEqual(['fghijklmno']);
  });

  it('keeps the missing-character mask aligned with the window', () => {
    const miss = new Array(text.length).fill(false);
    const at = text.indexOf('line 21') + 5;
    miss[at] = true;
    const html = staticLines(text, miss, { rows: 5, focus: 20 });
    expect(html.match(/class="c need">(.)</)?.[1]).toBe('2');
    expect(html).toContain('<span class="no">22</span><span class="tx"><span class="c">l</span><span class="c">i</span><span class="c">n</span><span class="c">e</span><span class="c"> </span><span class="c need">2</span>');
  });
});

describe('diff mask', () => {
  /** LCS length by the textbook table, for reference. */
  const lcsLength = (a: string, b: string) => {
    const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    return dp[0][0];
  };

  it('marks a longest common subsequence, also around a single fault in a long text', () => {
    const r = rng(5);
    const word = (n: number) => Array.from({ length: n }, () => 'abc \n'[Math.floor(r() * 5)]).join('');
    for (let k = 0; k < 200; k++) {
      const a = word(Math.floor(r() * 24));
      const b = r() < 0.5 ? word(Math.floor(r() * 24)) : a.slice(0, 5) + word(3) + a.slice(7);
      const m = lcsMask(a, b);
      const kept = (s: string, mask: boolean[]) => [...s].filter((_, i) => mask[i]).join('');
      expect(kept(a, m.a)).toBe(kept(b, m.b));
      expect(kept(a, m.a).length).toBe(lcsLength(a, b));
    }
  });
});
