import { describe, expect, it } from 'vitest';
import { type VimRow, edit, expectLikeVim, run } from './helpers';

describe('visual mode basics', () => {
  it('enters, switches and leaves', () => {
    expect(run('abc', 'v').mode).toBe('visual');
    expect(run('abc', 'V').mode).toBe('vline');
    expect(run('abc', 'vV').mode).toBe('vline');
    expect(run('abc', 'Vv').mode).toBe('visual');
    expect(run('abc', 'vv').mode).toBe('normal');
    expect(run('abc', 'VV').mode).toBe('normal');
    expect(run('abc', 'v<Esc>').mode).toBe('normal');
    expect(run('abc', 'vd').mode).toBe('normal');
    expect(run('abc', '<C-v>').mode).toBe('vblock');
    expect(run('abc', '<C-v>v').mode).toBe('visual');
    expect(run('abc', 'v<C-v>').mode).toBe('vblock');
    expect(run('abc', '<C-v><C-v>').mode).toBe('normal');
    expect(run('abc', '<C-q>').mode).toBe('vblock');
  });

  it('reports the selection, ordered, end inclusive', () => {
    expect(run('abc', 'x').vim.selection()).toBeNull();
    expect(run('abcdef', 'vll', [0, 1]).vim.selection()).toEqual({
      start: { row: 0, col: 1 },
      end: { row: 0, col: 3 },
      linewise: false,
    });
    expect(run('abcdef', 'vhh', [0, 3]).vim.selection()).toEqual({
      start: { row: 0, col: 1 },
      end: { row: 0, col: 3 },
      linewise: false,
    });
    expect(run(['ab', 'cd', 'ef'], 'Vj', [0, 1]).vim.selection()).toEqual({
      start: { row: 0, col: 1 },
      end: { row: 1, col: 1 },
      linewise: true,
    });
  });

  it('o swaps the ends', () => {
    const r = run('abcdef', 'vllo', [0, 1]);
    expect(r.cursor).toEqual([0, 1]);
    expect(edit('abcdef', 'vllohd', [0, 2])).toEqual(['af']);
  });

  it('a count selects that many characters or lines', () => {
    expect(edit('abcdef', '3vd')).toEqual(['def']);
    expect(edit(['a', 'b', 'c'], '2Vd')).toEqual(['c']);
  });

  it('gv reselects the last area', () => {
    expect(edit('abcdef', 'vl<Esc>$gvd')).toEqual(['cdef']);
    expect(edit(['a', 'b', 'c'], 'Vj<Esc>Ggvd')).toEqual(['c']);
    expect(run('abc', 'gv').result.bell).toBe(true);
  });

  it('sets the < and > marks', () => {
    expect(run(['ab', 'cd', 'ef'], "jVj<Esc>gg'>").cursor).toEqual([2, 0]);
    expect(run('abcdef', 'lvll<Esc>$`<').cursor).toEqual([0, 1]);
  });
});

describe('visual operators', () => {
  it.each<[string | string[], string, [number, number], string[]]>([
    ['abcdef', 'vd', [0, 0], ['bcdef']],
    ['abcdef', 'vlld', [0, 1], ['aef']],
    ['abcdef', 'vllx', [0, 1], ['aef']],
    ['abcdef', 'vhhd', [0, 3], ['aef']],
    ['one two three', 'vwd', [0, 0], ['wo three']],
    ['one two three', 'ved', [0, 0], [' two three']],
    ['one two three', 'vf d', [0, 0], ['two three']],
    ['one two three', 'vt d', [0, 0], [' two three']],
    ['one two three', 'v$d', [0, 4], ['one ']],
    ['one two three', 'v0d', [0, 4], ['wo three']],
    [['ab', 'cd', 'ef'], 'vjd', [0, 1], ['a', 'ef']],
    [['ab', 'cd', 'ef'], 'v$d', [0, 0], ['cd', 'ef']],
    [['ab', 'cd', 'ef'], 'vld', [0, 1], ['acd', 'ef']],
    [['ab', '', 'ef'], 'vjd', [0, 1], ['aef']],
    [['ab', 'cd', 'ef'], 'Vd', [1, 0], ['ab', 'ef']],
    [['ab', 'cd', 'ef'], 'Vjd', [0, 0], ['ef']],
    [['ab', 'cd', 'ef'], 'Vkd', [2, 0], ['ab']],
    [['ab', 'cd', 'ef'], 'vjD', [0, 1], ['ef']],
    [['ab', 'cd', 'ef'], 'vjX', [0, 1], ['ef']],
    [['ab', 'cd', 'ef'], 'VGd', [0, 0], ['']],
    ['abcdef', 'vlc!<Esc>', [0, 1], ['a!def']],
    ['abcdef', 'vls!<Esc>', [0, 1], ['a!def']],
    [['ab', 'cd', 'ef'], 'Vc!<Esc>', [1, 0], ['ab', '!', 'ef']],
    [['ab', 'cd', 'ef'], 'vjS!<Esc>', [0, 1], ['!', 'ef']],
    [['ab', 'cd', 'ef'], 'vjC!<Esc>', [0, 1], ['!', 'ef']],
    ['abcdef', 'vlU', [0, 1], ['aBCdef']],
    ['ABCDEF', 'vlu', [0, 1], ['AbcDEF']],
    ['abCDef', 'vlll~', [0, 1], ['aBcdEf']],
    [['ab', 'cd'], 'VU', [1, 0], ['ab', 'CD']],
    [['ab', 'cd', 'ef'], 'Vj>', [0, 0], ['  ab', '  cd', 'ef']],
    [['    ab', '    cd'], 'Vj<', [0, 0], ['  ab', '  cd']],
    [['ab', 'cd'], 'V3>', [0, 0], ['      ab', 'cd']],
    [['ab', 'cd', 'ef'], 'v>', [1, 1], ['ab', '  cd', 'ef']],
    [['ab', 'cd', 'ef'], 'VjJ', [0, 0], ['ab cd', 'ef']],
    [['ab', 'cd', 'ef'], 'vjjJ', [0, 0], ['ab cd ef']],
    [['ab', '  cd'], 'VjgJ', [0, 0], ['ab  cd']],
    [['ab', 'cd'], 'vJ', [0, 0], ['ab cd']],
    ['abcdef', 'vllrX', [0, 1], ['aXXXef']],
    [['ab', 'cd'], 'vjrX', [0, 1], ['aX', 'XX']],
    [['ab', 'cd'], 'VrX', [1, 0], ['ab', 'XX']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('yanks and leaves the cursor at the start', () => {
    const r = run('abcdef', 'vlly', [0, 1]);
    expect(r.vim.register()).toEqual({ text: 'bcd', linewise: false });
    expect(r.cursor).toEqual([0, 1]);
    expect(r.mode).toBe('normal');
    const l = run(['ab', 'cd', 'ef'], 'Vjy', [1, 1]);
    expect(l.vim.register()).toEqual({ text: 'cd\nef\n', linewise: true });
    expect(l.cursor).toEqual([1, 0]);
    expect(run(['ab', 'cd'], 'vjY', [0, 1]).vim.register()).toEqual({ text: 'ab\ncd\n', linewise: true });
    expect(run(['ab', 'cd'], 'v$y').vim.register()?.text).toBe('ab\n');
  });

  it('p replaces the selection and keeps what it replaced', () => {
    const r = run('foo bar', 'yiwwviwp');
    expect(r.text).toBe('foo foo');
    expect(r.vim.register()?.text).toBe('bar');
    expect(r.vim.register('0')?.text).toBe('foo');
    expect(edit(['a', 'b', 'c'], 'yyjVp')).toEqual(['a', 'a', 'c']);
    expect(edit(['one', 'x y'], 'yiwjVp')).toEqual(['one', 'one']);
    expect(edit(['one', 'x y'], 'yyjviwp')).toEqual(['one', '', 'one', ' y']);
    expect(run('foo bar', 'yiwwviwP').vim.register()?.text).toBe('foo');
  });

  it('. after a put over a selection repeats only its delete, on as much text (each checked in Vim 9.1)', () => {
    expect(edit(['a', 'b', 'c', 'd'], 'yyjVpj.')).toEqual(['a', 'a', 'd']);
    expect(edit(['a', 'b', 'c', 'd'], 'yyjvpj.')).toEqual(['a', '', 'a', 'c', 'd']);
    expect(edit('one two three', 'yiwwviwpw.')).toEqual(['one one ee']);
    expect(edit(['ab', 'ab', 'ab'], 'yl<C-v>jpj.')).toEqual(['ab', 'b', 'b']);
    // P keeps the registers, and so does its repeat: the delete goes to the black hole
    expect(edit('one two three', 'yiwwviwPw.p')).toEqual(['one one eonee']);
    expect(edit(['abc', 'abc', 'abc', 'abc'], 'l<C-v>jyjj<C-v>jPgg.')).toEqual(['bc', 'bc', 'abc', 'abc']);
    expect(edit(['-- honey --', '(empty)', 'wax', '(empty)', 'wax', '(empty)'], 'YjVPjj.jj.')).toEqual(['-- honey --', '-- honey --', 'wax', 'wax']);
  });

  it('search extends the selection', () => {
    expect(edit('one two three', 'v/th<CR>d')).toEqual(['hree']);
    expect(run('one two three', 'v/th').mode).toBe('cmdline');
    expect(run('one two three', 'v/th<Esc>').mode).toBe('visual');
  });

  it(': starts a command line on the selection', () => {
    const r = run(['a1', 'b1', 'c1'], 'Vj:');
    expect(r.mode).toBe('cmdline');
    expect(r.vim.cmdline).toBe(":'<,'>");
    expect(edit(['a1', 'b1', 'c1'], 'Vj:s/1/2/<CR>')).toEqual(['a2', 'b2', 'c1']);
    expect(edit(['c', 'b', 'a', 'z'], 'Vjj:sort<CR>')).toEqual(['a', 'b', 'c', 'z']);
    expect(edit(['a', 'b', 'c'], 'Vj:norm Ax<CR>')).toEqual(['ax', 'bx', 'c']);
    expect(edit(['a', 'b', 'c'], 'Vj:d<CR>')).toEqual(['c']);
  });
});

// Recorded from Vim 9.1 (vim -u DEFAULTS, sw=2 et): Visual p / P first delete the selection (p into the
// registers as d would, P into the black hole), and only then find the register empty (E353).
const PUT_FROM_EMPTY: VimRow[] = [
    ['alpha beta', 'viwp', [0,0], ' beta', [0,0]],
    ['alpha beta', 'viwp""p', [0,0], ' alphabeta', [0,5]],
    ['alpha beta', 'viwp"-p', [0,0], ' alphabeta', [0,5]],
    ['alpha beta', 'viwP""p', [0,0], ' beta', [0,0]],
    ['alpha beta', 'viw"zp""p', [0,0], ' alphabeta', [0,5]],
    [['a','b','c'], 'Vp', [0,0], ['b','c'], [0,0]],
    [['a','b','c'], 'Vp""p', [0,0], ['b','a','c'], [1,0]],
    [['a','b','c'], 'Vp"1p', [0,0], ['b','a','c'], [1,0]],
    [['a','b','c'], 'VP""p', [0,0], ['b','c'], [0,0]],
    [['abc','def'], 'l<C-v>jp', [0,0], ['ac','df'], [0,1]],
    [['abc','def'], 'l<C-v>jp""p', [0,0], ['acb','dfe'], [0,2]],
    [['abc','def'], 'l<C-v>jp"1p', [0,0], ['acb','dfe'], [0,2]],
    ['foo(x) bar', 'vi(p', [0,4], 'foo() bar', [0,4]],
    [['a','b'], 'ggVGp', [0,0], '', [0,0]],
];

describe('Visual put from an empty register', () => {
  it.each<VimRow>(PUT_FROM_EMPTY)('%j %s', (...row) => expectLikeVim(row));

  it('reports E353, leaves Visual mode and undoes in one step', () => {
    const r = run('alpha beta', 'viwp');
    expect(r.result.bell).toBe(true);
    expect(r.vim.message).toBe('E353: Nothing in register "');
    expect(r.mode).toBe('normal');
    r.vim.feedKeys('u');
    expect(r.vim.lines).toEqual(['alpha beta']);
  });
});
