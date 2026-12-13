import { describe, expect, it } from 'vitest';
import { Vim } from '../../src/vim';
import { compilePattern, patternRefusal } from '../../src/vim/pattern';
import { run } from './helpers';

// JavaScript's RegExp backtracks; a repeated group that holds a repeat (star height 2) can take
// exponential time on a line that does not match, where Vim's NFA engine answers at once.
const LINE = 'Three slimes guarded the north bridge.';
const NESTED = '\\(\\w\\+\\s*\\)*;';

/** Milliseconds `fn` takes. */
function timed(fn: () => void): number {
  const t0 = performance.now();
  fn();
  return performance.now() - t0;
}

describe('patterns with nested repeats', () => {
  it.each([
    NESTED,
    '\\(\\w*\\s*\\)*X',
    '\\v(.+)+$',
    '\\v(a*)*b',
    '\\(a\\+\\)\\{2,}',
    '\\(x\\(a*\\)\\)*',
    '\\%(ab\\+\\)\\+',
    '\\v%(a|b+)*c',
  ])('refuses %s', (pat) => {
    expect(patternRefusal(pat)).toMatch(/not available here/);
  });

  it.each([
    '\\w\\+',
    '\\(foo\\)\\+',
    '\\(\\w\\+\\)',
    '\\(ab\\)*c',
    '\\(a*\\)\\=b',
    '\\v(a+)?b',
    '\\v(\\w+)\\s+\\1',
    'a\\{2,}',
    '[*+]\\+',
    '\\*\\+',
    '\\v\\(a+\\)+',
    'foo\\zsbar*',
    'x\\{-1,}',
  ])('lets %s run', (pat) => {
    expect(patternRefusal(pat)).toBeNull();
  });

  it('never hands a nested repeat to the RegExp engine', () => {
    const re = compilePattern(NESTED);
    expect(timed(() => re.test(LINE + LINE))).toBeLessThan(100);
  });

  it('/ refuses at once, rings, and leaves the last search and the cursor alone', () => {
    const vim = new Vim({ text: LINE });
    vim.feedKeys('/slimes<CR>');
    let bell = false;
    const ms = timed(() => {
      bell = vim.feedKeys(`/${NESTED}<CR>`).bell;
    });
    expect(ms).toBeLessThan(200);
    expect(bell).toBe(true);
    expect(vim.message).toMatch(/not available here/);
    expect(vim.searchPattern).toBe('slimes');
    expect(vim.cursor).toEqual({ row: 0, col: 6 });
    expect(vim.mode).toBe('normal');
    // every later redraw stays cheap
    expect(timed(() => vim.searchMatches())).toBeLessThan(50);
    expect(vim.feedKeys('n').bell).toBe(false);
  });

  it('? and a ; chain refuse too', () => {
    for (const keys of [`?${NESTED}<CR>`, `/slimes/;/${NESTED}<CR>`]) {
      const r = run(LINE, keys);
      expect(r.result.bell).toBe(true);
      expect(r.vim.message).toMatch(/not available here/);
      expect(r.cursor).toEqual([0, 0]);
    }
  });

  it(':s, :g, :sort and a /pattern/ address refuse without touching the text', () => {
    const text = [LINE, 'The north bridge holds.'];
    for (const cmd of [`:s/${NESTED}/x/<CR>`, `:%s/${NESTED}//g<CR>`, `:g/${NESTED}/d<CR>`, `:v/${NESTED}/d<CR>`, `:sort /${NESTED}/<CR>`, `:/${NESTED}/d<CR>`]) {
      let r!: ReturnType<typeof run>;
      const ms = timed(() => {
        r = run(text, cmd);
      });
      expect(ms, cmd).toBeLessThan(200);
      expect(r.lines, cmd).toEqual(text);
      expect(r.result.bell, cmd).toBe(true);
      expect(r.vim.message, cmd).toMatch(/not available here/);
      expect(r.vim.searchPattern, cmd).toBeNull();
    }
  });
});

describe('position atoms', () => {
  it('are refused by name, not searched for as text (Vim would match by column, line or mark)', () => {
    for (const p of ['\\%5cbar', '\\%<5lx', '\\%>8vx', "\\%'mx", '\\%Vx', '\\%#x', '\\%^x', 'x\\%$']) {
      expect(patternRefusal(p), p).toMatch(/^Position atoms like \\%/);
    }
    // a non-capturing group is a \% atom the engine has
    for (const p of ['\\%(a\\|b\\)', '100%', 'a\\{2}']) expect(patternRefusal(p), p).toBeNull();
    const r = run('foo bar', ':s/\\%5cbar/X/<CR>');
    expect(r.text).toBe('foo bar');
    expect(r.result.bell).toBe(true);
    expect(r.vim.message).toBe('Position atoms like \\%5c are not available here');
    expect(run('abcdef', '/\\%3cc<CR>').cursor).toEqual([0, 0]);
  });
});

describe('search highlighting', () => {
  it('can be asked for a range of rows only', () => {
    const vim = new Vim({ text: 'ab ab\nxx\nab\nab' });
    vim.feedKeys('/ab<CR>');
    expect(vim.searchMatches()).toHaveLength(4);
    expect(vim.searchMatches(1, 3)).toEqual([{ row: 2, col: 0, length: 2 }]);
    expect(vim.searchMatches(3)).toEqual([{ row: 3, col: 0, length: 2 }]);
  });

  it('follows edits and a new pattern', () => {
    const vim = new Vim({ text: 'ab ab\nab' });
    vim.feedKeys('/ab<CR>');
    expect(vim.searchMatches()).toHaveLength(3);
    vim.feedKeys('ggx');
    expect(vim.searchMatches()).toEqual([
      { row: 0, col: 2, length: 2 },
      { row: 1, col: 0, length: 2 },
    ]);
    vim.feedKeys('/b<CR>');
    expect(vim.searchMatches()).toHaveLength(3);
    vim.feedKeys(':noh<CR>');
    expect(vim.searchMatches()).toEqual([]);
  });

  it('stays fast on a long buffer redrawn after every key', () => {
    const text = Array.from({ length: 5000 }, (_, i) => `line ${i} of the long scroll`).join('\n');
    const vim = new Vim({ text });
    vim.feedKeys('/\\v(o|l)\\w+<CR>');
    vim.searchMatches();
    const ms = timed(() => {
      for (let i = 0; i < 50; i++) {
        vim.feedKeys('j');
        vim.searchMatches();
      }
    });
    expect(ms).toBeLessThan(400);
  });
});
