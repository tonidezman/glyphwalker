import { describe, expect, it } from 'vitest';
import { type VimRow, expectLikeVim, run } from './helpers';

// Each VimRow was recorded by feeding the same keys to Vim 9.1 (vim -u DEFAULTS, sw=2 et).

const GN: VimRow[] = [
    ['foo(foo, foo) + foo', '*cgnbar<Esc>...', [0,0], 'bar(bar, bar) + bar', [0,2]],
    ['foo(foo, foo) + foo', '*cgnbar<Esc>....', [0,0], 'bar(bar, bar) + bar', [0,2]],
    ['x foo bar foo', '/foo<CR>dgn', [0,0], 'x  bar foo', [0,2]],
    ['x foo bar foo', '/foo<CR>0dgn', [0,0], 'x  bar foo', [0,2]],
    ['x foo bar foo', '/foo<CR>$dgn', [0,0], 'x foo bar ', [0,9]],
    ['x foo bar foo', '/foo<CR>$dgN', [0,0], 'x foo bar ', [0,9]],
    ['x foo bar foo', '/foo<CR>0dgN', [0,0], 'x foo bar ', [0,9]],
    ['x foo bar foo', '/foo<CR>0gn<Esc>', [0,0], 'x foo bar foo', [0,4]],
    ['x foo bar foo', '/foo<CR>0gN<Esc>', [0,0], 'x foo bar foo', [0,10]],
    ['x foo bar foo', '/foo<CR>0gnd', [0,0], 'x  bar foo', [0,2]],
    ['x foo bar foo', '/foo<CR>0vgnd', [0,0], ' bar foo', [0,0]],
    ['x foo bar foo', '/foo<CR>0vgngnd', [0,0], '', [0,0]],
    ['x foo bar foo', '/foo<CR>$vgNd', [0,0], 'x foo bar ', [0,9]],
    ['x foo bar foo', '/foo<CR>0ygnP', [0,0], 'x foofoo bar foo', [0,4]],
    ['x foo bar foo', '/foo<CR>02dgn', [0,0], 'x foo bar ', [0,9]],
    ['x foo bar foo', '/foo<CR>0d2gn', [0,0], 'x foo bar ', [0,9]],
    [['foo', 'bar foo', 'foo'], '/foo<CR>cgnX<Esc>j.j.', [0,0], ['X', 'bar X', 'X'], [0,0]],
    [['foo', 'bar foo', 'foo'], '/foo<CR>dgn..', [0,0], ['', 'bar ', ''], [0,0]],
    [['a foo', 'b'], 'j/foo<CR>dgn', [0,0], ['a ', 'b'], [0,1]],
    ['abc abc', '/abc<CR>lgUgn', [0,0], 'abc ABC', [0,4]],
    ['abc abc', '/b<CR>cgnX<Esc>u', [0,0], 'abc abc', [0,1]],
    ['one two', '/zz<CR>gn', [0,0], 'one two', [0,0]],
    ['one two', 'dgn', [0,0], 'one two', [0,0]],
    ['x foo bar foo', '/foo<CR>0dgn`]', [0,0], 'x  bar foo', [0,2]],
    ['x foo bar foo', '/foo<CR>0dgngv<Esc>', [0,0], 'x  bar foo', [0,4]],
    [['a1 b1', 'c1'], '/1<CR>gg0cgn9<Esc>..', [0,0], ['a9 b9', 'c9'], [1,1]],
    ['x foo foo', '/foo<CR>wwgN<Esc>', [0,0], 'x foo foo', [0,6]],
    ['x foo foo', '/foo<CR>wwlgN<Esc>', [0,0], 'x foo foo', [0,6]],
    ['x foo foo', '/foo<CR>wwgn<Esc>', [0,0], 'x foo foo', [0,8]],
    ['x foo foo', '/foo<CR>wwlgn<Esc>', [0,0], 'x foo foo', [0,8]],
    ['x foo foo', '/foo<CR>wwvhhgn<Esc>', [0,0], 'x foo foo', [0,2]],
    ['x foo foo', '/foo<CR>wwlvhgN<Esc>', [0,0], 'x foo foo', [0,6]],
    ['foo bar foo', '/foo<CR>0vgn<Esc>', [0,0], 'foo bar foo', [0,2]],
    [['a foo', 'b foo', 'c foo'], '/foo<CR>ggcgnX<Esc>..u', [0,0], ['a X', 'b X', 'c foo'], [2,2]],
    ['foo', '/foo<CR>gN<Esc>', [0,0], 'foo', [0,0]],
    ['x foo bar foo', '/foo<CR>0gnc!<Esc>', [0,0], 'x ! bar foo', [0,2]],
    ['one two two', '/two<CR>0gUgn', [0,0], 'one TWO two', [0,4]],
    ['one two two', '/two<CR>0>gn', [0,0], '  one two two', [0,2]],
];

describe('gn and gN', () => {
  it.each<VimRow>(GN)('%j %s', (...row) => expectLikeVim(row));

  it('selects the match in Visual mode', () => {
    const r = run('x foo bar', '/foo<CR>0gn');
    expect(r.mode).toBe('visual');
    expect(r.vim.selection()).toEqual({ start: { row: 0, col: 2 }, end: { row: 0, col: 4 }, linewise: false });
  });

  it('needs a previous search', () => {
    const r = run('abc', 'dgn');
    expect(r.result.bell).toBe(true);
    expect(r.vim.message).toBe('E35: No previous regular expression');
    expect(r.text).toBe('abc');
  });

  it('dot after cgn changes the next match, one undo step each', () => {
    const r = run(['let a = old;', 'old(old);'], '/old<CR>cgnnew<Esc>..');
    expect(r.lines).toEqual(['let a = new;', 'new(new);']);
    expect(run(['let a = old;', 'old(old);'], '/old<CR>cgnnew<Esc>..u').lines).toEqual(['let a = new;', 'new(old);']);
  });
});
