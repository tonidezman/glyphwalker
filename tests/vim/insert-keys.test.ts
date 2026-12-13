import { describe, expect, it } from 'vitest';
import { type VimRow, expectLikeVim, run } from './helpers';

// Each VimRow was recorded by feeding the same keys to Vim 9.1 (vim -u DEFAULTS, sw=2 et).

const INSERT_AND_MORE: VimRow[] = [
    ['abc', 'A<C-v><Tab>x<Esc>', [0,0], 'abc\tx', [0,4]],
    ['abc', 'A<C-v>065<Esc>', [0,0], 'abcA', [0,3]],
    ['abc', 'A<C-v>65x<Esc>', [0,0], 'abcA', [0,3]],
    ['abc', 'A<C-v>u20ac<Esc>', [0,0], 'abc€', [0,3]],
    ['abc', 'A<C-v>x41<Esc>', [0,0], 'abcA', [0,3]],
    ['abc', 'A<C-v>o101<Esc>', [0,0], 'abcA', [0,3]],
    ['abc', 'A<C-v>xg<Esc>', [0,0], 'abcg', [0,3]],
    ['abc', 'A<C-v>999<Esc>', [0,0], 'abcÿ', [0,3]],
    ['abc', 'A<C-q>a<Esc>', [0,0], 'abca', [0,3]],
    // a line break typed literally goes in as a NUL (shown ^@): a line never holds a line break
    ['ab', 'a<C-v><C-j><Esc>', [0,0], 'a\u0000b', [0,1]],
    ['ab', 'a<C-v><C-j>x<Esc>', [0,0], 'a\u0000xb', [0,2]],
    ['ab', 'a<C-v>010<Esc>', [0,0], 'a\u0000b', [0,1]],
    ['ab', 'a<C-v>x0a<Esc>', [0,0], 'a\u0000b', [0,1]],
    ['ab', 'a<C-v>u000a<Esc>', [0,0], 'a\u0000b', [0,1]],
    ['ab', 'a<C-v>o012<Esc>', [0,0], 'a\u0000b', [0,1]],
    ['abc', 'R<C-v><C-j><Esc>', [0,1], 'a\u0000c', [0,1]],
    ['  abc', 'A<C-t><Esc>', [0,0], '    abc', [0,6]],
    ['   abc', 'A<C-t><Esc>', [0,0], '    abc', [0,6]],
    ['   abc', 'A<C-d><Esc>', [0,0], '  abc', [0,4]],
    ['    abc', 'A<C-d><Esc>', [0,0], '  abc', [0,4]],
    ['    abc', 'I<C-d>x<Esc>', [0,0], '  xabc', [0,2]],
    ['    abc', 'A0<C-d><Esc>', [0,0], 'abc', [0,2]],
    [['abc', 'xyz'], 'jA<C-y><C-y><Esc>', [0,0], ['abc', 'xyz'], [1,2]],
    [['abc', 'xyz'], 'i<C-e><C-e><Esc>', [0,0], ['xyabc', 'xyz'], [0,1]],
    [['ab', 'xyz'], 'jA<C-y><Esc>', [0,0], ['ab', 'xyz'], [1,2]],
    ['abc', 'afoo<Esc>A<C-a><Esc>', [0,0], 'afoobcfoo', [0,8]],
    ['abc', 'afoo<Esc>A<C-@>x', [0,0], 'afoobcfo', [0,7]],
    ['abc', 'ix<BS>yz<Esc>A<C-a><Esc>', [0,0], 'yzabcyz', [0,6]],
    ['abc', 'yiwA <C-r><C-r>"<Esc>', [0,0], 'abc abc', [0,6]],
    [['a', 'a', 'a'], ':s/a/b/<CR>j:<Up><CR>', [0,0], ['b', 'b', 'a'], [1,0]],
    [['a', 'a', 'a'], ':s/a/b/<CR>j:s<Up><CR>', [0,0], ['b', 'b', 'a'], [1,0]],
    [['a', 'a', 'a'], ':s/a/b/<CR>:norm x<CR>j:s<Up><CR>', [0,0], ['', 'b', 'a'], [1,0]],
    [['a', 'a', 'a'], ':s/a/b/<CR>:echo<CR>j:<Up><Up><CR>', [0,0], ['b', 'b', 'a'], [1,0]],
    [['a b', 'a b'], '/b<CR>j0/<Up><CR>x', [0,0], ['a b', 'a '], [1,1]],
    ['abc', '3o<Esc>', [0,0], ['abc', '', '', ''], [3,0]],
    ['abc', '3O<Esc>', [0,0], ['', '', '', 'abc'], [2,0]],
    ['abc def', 'z<CR>', [0,0], 'abc def', [0,0]],
    [['  abc', ' d'], '$2z.', [0,0], ['  abc', ' d'], [1,1]],
    [['abc abc', 'x abc'], 'wg*', [0,0], ['abc abc', 'x abc'], [1,2]],
    [['abcd abc', 'x abc'], 'g*', [0,0], ['abcd abc', 'x abc'], [0,0]],
    [['abc abc', 'x abc'], 'Gg#', [0,0], ['abc abc', 'x abc'], [1,0]],
    ['f(a, g(b), c)', 'fb[(', [0,0], 'f(a, g(b), c)', [0,6]],
    ['f(a, g(b), c)', 'fbd])', [0,0], 'f(a, g(), c)', [0,7]],
    ['{ a { b } c }', 'fb2[{', [0,0], '{ a { b } c }', [0,0]],
    ['{ a { b } c }', 'fb]}', [0,0], '{ a { b } c }', [0,8]],
    [['abc', 'def'], 'jmaggg\'a', [0,0], ['abc', 'def'], [1,0]],
    [['abc', 'def'], 'jlmaggg`a', [0,0], ['abc', 'def'], [1,1]],
    ['abcd', 'gRxy<Esc>', [0,0], 'xycd', [0,1]],
    ['abcd', 'grx', [0,0], 'xbcd', [0,0]],
    [['abc', 'def'], 'jx:1<CR>`[', [0,0], ['abc', 'ef'], [1,0]],
    ['abc', 'A<C-v>65x<Esc>', [0,0], 'abcA', [0,3]],
    ['abc', 'A<C-v>1x41<Esc>', [0,0], 'abc1', [0,4]],
    ['abc', 'A<C-v>6a<Esc>', [0,0], 'abca', [0,4]],
    ['abc', 'A<C-v>u41z<Esc>', [0,0], 'abcAz', [0,4]],
    ['abc', 'A<C-v>o777<Esc>', [0,0], 'abcÿ', [0,3]],
    ['abc', 'A<C-v><Esc>x<Esc>', [0,0], 'abcx', [0,4]],
    ['abc', 'A<C-v>000<Esc>', [0,0], 'abc\x00', [0,3]],
];

describe('Insert-mode keys, command-line history and other additions', () => {
  it('a literal line break keeps the buffer one line, so getText() agrees with lines', () => {
    const r = run('Notes from the Mire', 'A<C-v><C-j>===<Esc>');
    expect(r.lines).toHaveLength(1);
    expect(r.text).toBe('Notes from the Mire\u0000===');
    expect(r.text.split('\n')).toEqual(r.lines);
  });

  it.each<VimRow>(INSERT_AND_MORE)('%j %s', (...row) => expectLikeVim(row));

  it('Ctrl-A without an earlier insert is E29', () => {
    const r = run('abc', 'i<C-a>');
    expect(r.result.bell).toBe(true);
    expect(r.vim.message).toBe('E29: No inserted text yet');
  });

  it('recalls search history with <Up> too', () => {
    expect(run(['a b', 'a b', 'a b'], '/b<CR>/a<CR>/<Up><Up><CR>').cursor).toEqual([1, 2]);
  });
});
