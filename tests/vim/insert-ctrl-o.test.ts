import { describe, expect, it } from 'vitest';
import { type VimRow, expectLikeVim, run } from './helpers';

// Each VimRow was recorded by feeding the same keys to Vim 9.1 (vim -u DEFAULTS, sw=2 et).
// Insert-mode CTRL-O runs one Normal-mode command and returns to Insert (or
// Replace) mode; the rows also cover CTRL-R in Insert mode and on the command
// line, command-line history, and CTRL-W / CTRL-U in Replace mode.
const INSERT_AND_CMDLINE: VimRow[] = [
    ['xyz', 'iab<C-o>~cd<Esc>', [0,0], 'abXcdyz', [0,4]],
    ['abc', 'A<C-o>0x<Esc>', [0,0], 'xabc', [0,0]],
    ['abc def', 'A <C-o>0x<Esc>', [0,0], 'xabc def ', [0,0]],
    ['xyz', 'iab<C-o>~cd<Esc>u', [0,0], 'abXyz', [0,3]],
    ['xyz', 'iab<C-o>~cd<Esc>uu', [0,0], 'abxyz', [0,2]],
    ['xyz', 'iab<C-o>~cd<Esc>uuu', [0,0], 'xyz', [0,0]],
    [['xyz', 'xyz'], 'iab<C-o>~cd<Esc>j0.', [0,0], ['abXcdyz', 'cdxyz'], [1,1]],
    [['xyz', 'xyz'], 'iab<C-o>~<Esc>j0.', [0,0], ['abXyz', 'Xyz'], [1,1]],
    [['xyz', 'xyz'], 'iab<C-o>l<Esc>j0.', [0,0], ['abxyz', 'abxyz'], [1,1]],
    ['abc def', '0i<C-o>$X<Esc>', [0,0], 'abc defX', [0,7]],
    ['abc def', 'A<C-o>bX<Esc>', [0,0], 'abc Xdef', [0,4]],
    ['abc def', 'A<C-o>hX<Esc>', [0,0], 'abc dXef', [0,5]],
    [['one', 'two'], 'i<C-o>ddX<Esc>', [0,0], 'Xtwo', [0,0]],
    [['one a', 'two a'], 'A<C-o>:s/a/b/<CR>X<Esc>', [0,0], ['Xone b', 'two a'], [0,0]],
    ['abc def', 'A<C-o>vbdX<Esc>', [0,0], 'abc X', [0,4]],
    ['abc', '3ia<C-o>~b<Esc>', [0,0], 'aAbbc', [0,2]],
    ['abcdef', 'Rxy<C-o>lzw<Esc>', [0,0], 'xyczwf', [0,4]],
    ['abc', 'i<C-o><Esc>x<Esc>', [0,0], 'xabc', [0,0]],
    ['abc', 'ia<C-o>ib<Esc>x', [0,0], 'aabc', [0,1]],
    ['abc', 'ia<C-o>uX<Esc>', [0,0], 'Xabc', [0,0]],
    [['foo', 'bar'], 'jofoo<C-o>kbar<Esc>', [0,0], ['foo', 'barbar', 'foo'], [1,5]],
    ['abc', 'A<C-o>dw<Esc>', [0,0], 'ab', [0,1]],
    ['abc def', '0wi<C-o>d0<Esc>', [0,0], 'def', [0,0]],
    ['abc def', 'A!<C-o>`[X<Esc>', [0,0], 'abc def!X', [0,8]],
    ['abc def', 'A!<C-o>`^X<Esc>', [0,0], 'abc def!X', [0,8]],
    ['abc def', 'A!<C-o>``X<Esc>', [0,0], 'Xabc def!', [0,0]],
    ['abc def', 'iX<C-o>2lY<Esc>', [0,0], 'XabYc def', [0,3]],
    ['abc def', 'iX<C-o>"ayiw<C-r>a<Esc>', [0,0], 'XabcXabc def', [0,3]],
    [['abc', 'def'], 'A<C-o>j<C-o>j!<Esc>', [0,0], ['abc', 'def!'], [1,3]],
    ['abc', 'ia<C-o>.<Esc>', [0,0], 'aabc', [0,0]],
    ['abc', 'Aa<C-o>.<Esc>', [0,0], 'abca', [0,3]],
    ['', 'ix<C-o>yyy<C-o>p<Esc>', [0,0], ['xy', 'x'], [1,0]],
    [['xyz', 'xyz'], 'iab<Left><Esc>j0.', [0,0], ['abxyz', 'abxyz'], [1,1]],
    [['xyz', 'xyz'], 'iab<Left>c<Esc>j0.', [0,0], ['acbxyz', 'cxyz'], [1,0]],
    [['xyz', 'xyz'], 'iab<Left><Right><Esc>j0.', [0,0], ['abxyz', 'abxyz'], [1,1]],
    [['xyz', 'xyz'], 'x0iab<C-o>.<Esc>', [0,0], ['abz', 'xyz'], [0,1]],
    [['xyz', 'xyz'], 'x0iab<C-o>l<C-o>.<Esc>', [0,0], ['abyabz', 'xyz'], [0,3]],
    [['xyz', 'xyz'], 'iab<C-o>lc<C-o>.<Esc>', [0,0], ['abxcabyz', 'xyz'], [0,4]],
    [['xyz', 'xyz'], 'iab<C-o>~<Esc>u', [0,0], ['abxyz', 'xyz'], [0,2]],
    [['xyz', 'xyz'], 'iab<C-o><Esc>c<Esc>j0.', [0,0], ['abcxyz', 'cxyz'], [1,0]],
    ['abc', 'qqxqA<C-o>@q!<Esc>', [0,0], '!b', [0,0]],
    ['abcdef', 'qq2xqu0iZ<C-o>@qY<Esc>', [0,0], 'ZYcdef', [0,1]],
    ['abc', 'qqia<C-o>xb<Esc>qu@q', [0,0], 'aabc', [0,2]],
    ['abc def', 'A<C-o>:norm! 0x<CR>!<Esc>', [0,0], '!bc def', [0,0]],
    ['abc', 'x0iZ<C-o>2.Y<Esc>', [0,0], 'ZY', [0,1]],
    [['abc', 'def'], 'A<CR><Esc>', [0,0], ['abc', '', 'def'], [1,0]],
    [['abc', 'def'], 'lix<CR>y<Esc>', [0,0], ['ax', 'ybc', 'def'], [1,0]],
    [['abc', 'def'], 'li<CR><Esc>', [0,0], ['a', 'bc', 'def'], [1,0]],
    [['abc', 'def'], 'o<CR><Esc>', [0,0], ['abc', '', '', 'def'], [2,0]],
    [['abc', 'def'], 'lr<CR>', [0,0], ['a', 'c', 'def'], [1,0]],
    [['abc', 'def'], 'A<CR>x<Esc>', [0,0], ['abc', 'x', 'def'], [1,0]],
    [['abc', 'def'], 'jA<CR><BS><Esc>', [0,0], ['abc', 'def'], [1,2]],
    [['foo b. end', 'cd (y) cd'], 'wwR<C-w><Esc>', [0,0], ['foo b. end', 'cd (y) cd'], [0,3]],
    [['foo b. end', 'cd (y) cd'], 'wwRab<C-w><Esc>', [0,0], ['foo b. end', 'cd (y) cd'], [0,4]],
    [['foo b. end', 'cd (y) cd'], 'wwRabcde<C-w><Esc>', [0,0], ['foo b. end', 'cd (y) cd'], [0,4]],
    [['foo b. end', 'cd (y) cd'], 'wwRab cd<C-w><Esc>', [0,0], ['foo bab nd', 'cd (y) cd'], [0,7]],
    [['foo b. end', 'cd (y) cd'], 'wwRab cd<C-u><Esc>', [0,0], ['foo b. end', 'cd (y) cd'], [0,4]],
    [['foo b. end', 'cd (y) cd'], 'jR<C-u><Esc>', [0,0], ['foo b. end', 'cd (y) cd'], [0,9]],
    [['foo b. end', 'cd (y) cd'], 'jRx<BS><BS><Esc>', [0,0], ['foo b. end', 'cd (y) cd'], [0,9]],
    [['a', 'a', 'a'], ':s/a/b/<CR>j:<Up><CR>', [0,0], ['b', 'b', 'a'], [1,0]],
    [['a', 'a', 'a'], ':s/a/b/<CR>:s/x/y/<CR>jj:<Up><Up><CR>', [0,0], ['b', 'a', 'b'], [2,0]],
    [['a', 'a', 'a'], ':s/a/b/<CR>:echo<CR>j:s<Up><CR>', [0,0], ['b', 'b', 'a'], [1,0]],
    [['a', 'a', 'a'], ':s/a/b/<CR>:s/a/c/<CR>j:<Up><Up><Down><CR>', [0,0], ['b', 'c', 'a'], [1,0]],
    [['a', 'a', 'a'], ':s/a/b/<CR>j:<Up><Down><Down>s/a/d/<CR>', [0,0], ['b', 'd', 'a'], [1,0]],
    [['a', 'a', 'a'], ':s/a/b/<CR>j:x<C-p><CR>', [0,0], ['b', 'b', 'a'], [1,0]],
    [['a', 'a', 'a'], ':s/a/b/<CR>:%s/a/c/<CR>u:s<C-p><C-p><CR>', [0,0], ['b', 'b', 'a'], [1,0]],
    [['a b', 'a b', 'a b'], '/b<CR>j0/<Up><CR>x', [0,0], ['a b', 'a ', 'a b'], [1,1]],
    [['a b', 'a b', 'a b'], '/b<CR>?a<CR>j/<Up><Up><CR>x', [0,0], ['a b', 'a ', 'a b'], [1,1]],
    [['a b', 'a b', 'a b'], '/b<CR>j0?<Up><CR>x', [0,0], ['a ', 'a b', 'a b'], [0,1]],
    [['a b', 'a b', 'a b'], '/b<CR>:s/a/x/<CR>j/<Up><CR>x', [0,0], ['x b', 'a b', ' b'], [2,0]],
    [['a b', 'a b', 'a b'], ':s/a/x/<CR>/b<CR>j:<Up><CR>', [0,0], ['x b', 'x b', 'a b'], [1,0]],
    [['foo bar', 'x'], 'yiwj:s/x/<C-r>0/<CR>', [0,0], ['foo bar', 'foo'], [1,0]],
    [['foo bar', 'x'], 'w:s/<C-r><C-w>/Y/<CR>', [0,0], ['foo Y', 'x'], [0,0]],
    [['foo-bar baz', 'x'], 'w:s/<C-r><C-a>/Y/<CR>', [0,0], ['Y baz', 'x'], [0,0]],
    [['foo bar', 'x'], 'yyj:s/x/<C-r>0/<CR>', [0,0], ['foo bar', 'foo bar', ''], [2,0]],
    [['foo bar', 'x'], 'j:s/x/<C-r>-/<CR>', [0,0], ['foo bar', ''], [1,0]],
    [['foo bar', 'x'], 'xj:s/x/<C-r>-/<CR>', [0,0], ['oo bar', 'f'], [1,0]],
    [['foo bar', 'x'], 'yiwjA <C-r>"<Esc>', [0,0], ['foo bar', 'x foo'], [1,4]],
    [['foo bar', 'x'], 'yyjA<C-r>0<Esc>', [0,0], ['foo bar', 'xfoo bar', ''], [2,0]],
    [['foo bar', 'x'], 'yyjA<C-r><C-r>0<Esc>', [0,0], ['foo bar', 'xfoo bar', ''], [2,0]],
    [['foo bar', 'x'], 'jA<C-r>/<Esc>', [0,0], ['foo bar', 'x'], [1,0]],
    [['foo bar', 'x'], '/oo<CR>jA<C-r>/<Esc>', [0,0], ['foo bar', 'xoo'], [1,2]],
    [['foo bar', 'x'], ':s/o/0/<CR>jA<C-r>:<Esc>', [0,0], ['f0o bar', 'xs/o/0/'], [1,6]],
    [['foo bar', 'x'], 'jA<C-r>.<Esc>', [0,0], ['foo bar', 'x'], [1,0]],
    [['foo bar', 'x'], 'iab<Esc>jA<C-r>.<Esc>', [0,0], ['abfoo bar', 'xab'], [1,2]],
    [['foo bar', 'x'], '"ayiwj:s/x/<C-r>a<C-r>a/<CR>', [0,0], ['foo bar', 'foofoo'], [1,0]],
    [['foo bar', 'x'], '/o<CR>:s/<C-r>//0/<CR>', [0,0], ['f0o bar', 'x'], [0,0]],
    [['foo bar', 'x'], 'j:s/<C-r><C-l>/Y/<CR>', [0,0], ['foo bar', 'Y'], [1,0]],
    [['abc', 'xyz'], '$xj', [0,0], ['ab', 'xyz'], [1,1]],
    [['abc', 'xyz'], '$Xj', [0,0], ['ac', 'xyz'], [1,1]],
    [['abc d', 'xyzzy'], '$bdwj', [0,0], ['d', 'xyzzy'], [1,0]],
    [['abcd', 'xyzzy'], '$2xj', [0,0], ['abc', 'xyzzy'], [1,2]],
    [['abcd', 'xyzzy'], 'lllDj', [0,0], ['abc', 'xyzzy'], [1,2]],
    [['abcd', 'xyzzy'], 'll3xj', [0,0], ['ab', 'xyzzy'], [1,1]],
    [['abcd', 'xyzzy'], 'lld$j', [0,0], ['ab', 'xyzzy'], [1,1]],
    [['xyz', 'xyz'], 'iab<Left>c<Esc>j0.', [0,0], ['acbxyz', 'cxyz'], [1,0]],
    ['abc', 'ia<C-o>uX<Esc>', [0,0], 'Xabc', [0,0]],
    [['abc', 'def'], 'A<C-o>:2<CR>!<Esc>', [0,0], ['abc', '!def'], [1,0]],
    ['abc', 'A<C-o>3hX<Esc>', [0,0], 'Xabc', [0,0]],
    ['abc def', '0i<C-o>dwX<Esc>', [0,0], 'Xdef', [0,0]],
    ['abc', 'A<C-o>vhd!<Esc>', [0,0], 'a!', [0,1]],
    ['abc', 'qqia<C-o>xb<Esc>qu@q', [0,0], 'aabc', [0,2]],
];

describe('Insert-mode CTRL-O, CTRL-R and command-line history', () => {
  it.each<VimRow>(INSERT_AND_CMDLINE)('%j %s', (...row) => expectLikeVim(row));

  it('is in Normal mode while the CTRL-O command is typed', () => {
    const r = run('abc', 'A<C-o>');
    expect(r.mode).toBe('normal');
    expect(r.vim.resumesInsert).toBe(true);
    const done = run('abc', 'A<C-o>0');
    expect(done.mode).toBe('insert');
    expect(done.vim.resumesInsert).toBe(false);
  });

  it('splits undo around the CTRL-O command', () => {
    expect(run('xyz', 'iab<C-o>~cd<Esc>u').lines).toEqual(['abXyz']);
    expect(run('xyz', 'iab<C-o>~cd<Esc>uu').lines).toEqual(['abxyz']);
    expect(run('xyz', 'iab<C-o>~cd<Esc>uuu').lines).toEqual(['xyz']);
  });

  it('stays in Visual mode until the CTRL-O command finishes', () => {
    expect(run('abc def', 'A<C-o>vb').mode).toBe('visual');
    expect(run('abc def', 'A<C-o>vbd').mode).toBe('insert');
  });

  it('waits for an operator, a count or a register', () => {
    expect(run('abc def', 'i<C-o>d').mode).toBe('normal');
    expect(run('abc def', 'i<C-o>2').mode).toBe('normal');
    expect(run('abc def', 'i<C-o>"a').mode).toBe('normal');
    expect(run('abc def', 'i<C-o>dw').lines).toEqual(['def']);
  });

  it('puts the "." register (the last inserted text) into the text', () => {
    expect(run('x', 'iab<Esc>A<C-r>.<Esc>').lines).toEqual(['abxab']);
    expect(run('x', 'iab<Esc>".p').lines).toEqual(['ababx']);
  });

  it(':s and * put their pattern in the search history', () => {
    expect(run(['a b', 'a b', 'a b'], '/b<CR>:s/a/x/<CR>j/<Up><CR>').cursor).toEqual([2, 0]);
    expect(run(['ab x', 'q', 'ab'], '*gg/<Up><CR>').cursor).toEqual([2, 0]);
  });
});
