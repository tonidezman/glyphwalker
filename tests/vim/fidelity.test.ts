import { describe, expect, it } from 'vitest';
import { type VimRow, expectLikeVim, run } from './helpers';

// Each VimRow was recorded by feeding the same keys to Vim 9.1 (vim -u DEFAULTS, sw=2 et).

const SUBSTITUTE: VimRow[] = [
    ['a,b,c', ':s/,/\\n/g<CR>', [0,0], 'a\x00b\x00c', [0,0]],
    ['a,b,c', ':s/,/x\\ny/<CR>', [0,0], 'ax\x00yb,c', [0,0]],
    ['a,b,c', ':s/,/\\r/g<CR>', [0,0], ['a', 'b', 'c'], [2,0]],
    [['aa', 'aa', 'ab'], ':s/a/b/<CR>j:s/a/~c/<CR>j:s<CR>', [0,0], ['ba', 'bca', 'bccb'], [2,0]],
    ['aaa', ':s/a/x~/<CR>:s/a/~y/<CR>', [0,0], 'xxya', [0,0]],
    ['aaa', ':s/a/x/<CR>:s/a/\\~/<CR>', [0,0], 'x~a', [0,0]],
    ['a~a', ':s/a/x/<CR>:s/\\~/Q/<CR>', [0,0], 'xQa', [0,0]],
    [['a', 'a', 'a', 'a'], ':s/a/b/ 2<CR>', [0,0], ['b', 'b', 'a', 'a'], [1,0]],
    [['a', 'a', 'a', 'a'], ':2s/a/b/ 2<CR>', [0,0], ['a', 'b', 'b', 'a'], [2,0]],
    [['a', 'a', 'a', 'a'], ':1,2s/a/b/ 2<CR>', [0,0], ['a', 'b', 'b', 'a'], [2,0]],
    [['a', 'a', 'a', 'a'], ':s/a/b/g3<CR>', [0,0], ['b', 'b', 'b', 'a'], [2,0]],
    [['a', 'a', 'a', 'a'], ':s/a/b/<CR>:s 3<CR>', [0,0], ['b', 'b', 'b', 'a'], [2,0]],
    [['a', 'a', 'a', 'a'], ':s/a/b/<CR>j:&& 2<CR>', [0,0], ['b', 'b', 'b', 'a'], [2,0]],
    [['a', 'a', 'a', 'a'], ':s/a/b/ 9<CR>', [0,0], ['b', 'b', 'b', 'b'], [3,0]],
    ['Foo foo', ':s/\\Cfoo/x/gi<CR>', [0,0], 'Foo x', [0,0]],
    ['Foo foo', ':s/\\cfoo/x/gI<CR>', [0,0], 'x x', [0,0]],
    ['Foo foo', ':s/\\c\\Cfoo/x/g<CR>', [0,0], 'x x', [0,0]],
    ['Foo foo', '/\\c\\CFOO<CR>', [0,0], 'Foo foo', [0,4]],
    [['a', 'a', 'a', 'a'], ':> 2<CR>', [0,0], ['  a', '  a', 'a', 'a'], [1,2]],
    [['a', 'a', 'a', 'a'], ':2> 2<CR>', [0,0], ['a', '  a', '  a', 'a'], [2,2]],
    [['a', 'a', 'a', 'a'], ':>> 3<CR>', [0,0], ['    a', '    a', '    a', 'a'], [2,4]],
    [['    a', '    a', '    a'], ':< 2<CR>', [0,0], ['  a', '  a', '    a'], [1,2]],
    [['b 2', 'a 3', 'c 1'], ':sort /\\a /<CR>', [0,0], ['c 1', 'b 2', 'a 3'], [0,0]],
    [['b 10', 'a 9', 'c 1'], ':sort n /\\a /<CR>', [0,0], ['c 1', 'a 9', 'b 10'], [0,0]],
    [['x9 b', 'x1 a', 'x5 c'], ':sort /\\d/ r<CR>', [0,0], ['x1 a', 'x5 c', 'x9 b'], [0,0]],
    [['x', 'b 2', 'a 1', 'y'], ':sort /\\a /<CR>', [0,0], ['x', 'y', 'a 1', 'b 2'], [0,0]],
    [['x', 'b 2', 'a 1', 'y'], ':sort! /\\a /<CR>', [0,0], ['b 2', 'a 1', 'y', 'x'], [0,0]],
    [['b', 'a', 'c'], '/b<CR>:sort //<CR>', [0,0], ['b', 'a', 'c'], [0,0]],
];

const SEARCH_OFFSETS: VimRow[] = [
    ['x foo bar foo baz foo', '/foo/e<CR>n', [0,0], 'x foo bar foo baz foo', [0,12]],
    ['x foo bar foo baz foo', '/foo/e<CR>N', [0,0], 'x foo bar foo baz foo', [0,20]],
    ['x foo bar foo baz foo', '/foo/e<CR>/<CR>', [0,0], 'x foo bar foo baz foo', [0,12]],
    ['x foo bar foo baz foo', '/foo/e<CR>//<CR>', [0,0], 'x foo bar foo baz foo', [0,10]],
    ['x foo bar foo baz foo', '/foo<CR>//e<CR>', [0,0], 'x foo bar foo baz foo', [0,4]],
    ['x foo bar foo baz foo', '/foo/e<CR>*n', [0,0], 'x foo bar foo baz foo', [0,18]],
    [['x foo bar', '   foo'], '/foo/+1<CR>', [0,0], ['x foo bar', '   foo'], [1,0]],
    [['x foo bar', '   foo', '  z'], '/bar/1<CR>', [0,0], ['x foo bar', '   foo', '  z'], [1,0]],
    [['x foo bar', '   foo', '  z'], '/foo/-<CR>', [0,0], ['x foo bar', '   foo', '  z'], [0,0]],
    [['x foo bar', '   foo', '  z'], '/foo/+<CR>', [0,0], ['x foo bar', '   foo', '  z'], [1,0]],
    [['x foo bar', '   foo', '  z'], 'd/foo/+1<CR>', [0,0], '  z', [0,2]],
    [['x', 'one', 'two'], 'G/o/-5<CR>', [0,0], ['x', 'one', 'two'], [0,0]],
    ['x foo bar foo', '/foo/s+1<CR>', [0,0], 'x foo bar foo', [0,3]],
    ['x foo bar foo', '/foo/s-1<CR>', [0,0], 'x foo bar foo', [0,1]],
    ['x foo bar foo', '/foo/b+2<CR>', [0,0], 'x foo bar foo', [0,4]],
    ['x foo bar foo', '/foo/e-1<CR>', [0,0], 'x foo bar foo', [0,3]],
    ['x foo bar foo', '/foo/e+1<CR>', [0,0], 'x foo bar foo', [0,5]],
    [['x foo', 'bar foo'], '/foo/e+1<CR>', [0,0], ['x foo', 'bar foo'], [1,0]],
    [['one two', 'three'], '/two/e+3<CR>', [0,0], ['one two', 'three'], [1,2]],
    ['xone two', '/one/s-1<CR>', [0,0], 'xone two', [0,0]],
    ['x foo bar foo', '$?foo?e<CR>', [0,0], 'x foo bar foo', [0,4]],
    ['x foo bar foo', '$?foo?e<CR>n', [0,0], 'x foo bar foo', [0,12]],
    ['x foo bar foo', '$?foo?e<CR>N', [0,0], 'x foo bar foo', [0,12]],
    ['x foo bar foo', '/foo/s+2<CR>n', [0,0], 'x foo bar foo', [0,12]],
    ['foo foo foo', '/foo/e<CR>3n', [0,0], 'foo foo foo', [0,2]],
    ['foo foo foo', '2/foo/e<CR>', [0,0], 'foo foo foo', [0,6]],
    ['x foo bar foo', '/foo/e<CR>x', [0,0], 'x fo bar foo', [0,4]],
    ['x foo bar foo', 'd/foo/e<CR>', [0,0], ' bar foo', [0,0]],
    ['x foo bar foo', 'c/foo/e<CR>Z<Esc>', [0,0], 'Z bar foo', [0,0]],
    ['x foo bar foo', 'y/foo/e<CR>P', [0,0], 'x foox foo bar foo', [0,4]],
    ['x foo bar foo', 'd/foo/s+1<CR>', [0,0], 'oo bar foo', [0,0]],
    ['x foo bar foo', '$d?foo?e<CR>', [0,0], 'x fo', [0,3]],
    ['x foo bar foo', '/foo/x<CR>', [0,0], 'x foo bar foo', [0,2]],
    ['a/x b', '/[/]x/e<CR>', [0,0], 'a/x b', [0,2]],
    ['x foo bar foo', '/foo/;/bar<CR>', [0,0], 'x foo bar foo', [0,6]],
    ['x foo bar foo', '/foo/e;/foo<CR>', [0,0], 'x foo bar foo', [0,10]],
    ['foo bar foo bar', '/foo/;?a<CR>', [0,0], 'foo bar foo bar', [0,5]],
    ['foo bar foo bar', '/bar/;/bar/e<CR>n', [0,0], 'foo bar foo bar', [0,14]],
    ['foo bar foo bar', '/bar/;/foo<CR>n', [0,0], 'foo bar foo bar', [0,0]],
    ['foo bar foo bar', '/foo/;x<CR>', [0,0], 'foo bar foo bar', [0,0]],
    ['a foo b foo', '/b/e<CR>:s/foo/X/<CR>n', [0,0], 'a X b foo', [0,8]],
    [['abc abc', 'x abc'], 'wg*', [0,0], ['abc abc', 'x abc'], [1,2]],
    [['abcd abc', 'x abc'], 'g*', [0,0], ['abcd abc', 'x abc'], [0,0]],
    [['abc abc', 'x abc'], 'Gg#', [0,0], ['abc abc', 'x abc'], [1,0]],
];

const BRACKETS_IN_QUOTES: VimRow[] = [
    ['a <b> c', 'di<', [0,3], 'a <> c', [0,3]],
    ['a <b "x>" c> d', 'di<', [0,3], 'a <> d', [0,3]],
    ['f(\'(\', x)', '%', [0,1], 'f(\'(\', x)', [0,8]],
    ['f(\'(\', x)', '%', [0,8], 'f(\'(\', x)', [0,1]],
    ['f(\')\', x)', '%', [0,1], 'f(\')\', x)', [0,8]],
    ['f(\')\', x)', '%', [0,8], 'f(\')\', x)', [0,1]],
    ['f(\'\\(\', x)', '%', [0,1], 'f(\'\\(\', x)', [0,9]],
    ['f(\'\\)\', x)', '%', [0,9], 'f(\'\\)\', x)', [0,1]],
    ['f("(", x)', 'di(', [0,7], 'f("(", x)', [0,7]],
    ['f("(", x)', 'di(', [0,1], 'f()', [0,2]],
    ['x = "(a)" + (b)', '%', [0,5], 'x = "(a)" + (b)', [0,7]],
    ['x = "(a" + b)', '%', [0,5], 'x = "(a" + b)', [0,5]],
    ['print("a(b", c);', '%', [0,14], 'print("a(b", c);', [0,5]],
    ['print("a(b", c);', '%', [0,0], 'print("a(b", c);', [0,14]],
    ['(a \\) b)', 'di(', [0,1], '()', [0,1]],
    ['(a \\) b)', '%', [0,0], '(a \\) b)', [0,7]],
    ['\\(a ) b\\)', '%', [0,0], '\\(a ) b\\)', [0,8]],
    ['(a "b) c', '%', [0,0], '(a "b) c', [0,5]],
    [['if (a) {', '  s = "}";', '}'], '%', [0,7], ['if (a) {', '  s = "}";', '}'], [2,0]],
    [['if (a) {', '  s = "}";', '}'], '%', [2,0], ['if (a) {', '  s = "}";', '}'], [0,7]],
    [['if (a) {', '  s = "}";', '}'], 'di{', [1,2], ['if (a) {', '}'], [1,0]],
    [['if (a) {', '  s = "}";', '}'], 'di{', [1,7], ['if (a) {', '}'], [1,0]],
    ['jon\'s (x) don\'t', '%', [0,6], 'jon\'s (x) don\'t', [0,8]],
    ['f(a, \'x)\', b)', '%', [0,1], 'f(a, \'x)\', b)', [0,7]],
    ['f(a, \')\', b)', 'dib', [0,3], 'f()', [0,2]],
    ['f(a, ")", b)', 'dib', [0,3], 'f()', [0,2]],
    ['f(a, ")", b)', 'dib', [0,10], 'f(a, ")", b)', [0,10]],
    ['f("a" ")" b)', '%', [0,1], 'f("a" ")" b)', [0,11]],
    ['f(a, g(b), c)', 'fb[(', [0,0], 'f(a, g(b), c)', [0,6]],
    ['f(a, g(b), c)', 'fbd])', [0,0], 'f(a, g(), c)', [0,7]],
    ['{ a { b } c }', 'fb2[{', [0,0], '{ a { b } c }', [0,0]],
    ['{ a { b } c }', 'fb]}', [0,0], '{ a { b } c }', [0,8]],
    ['f(a, "(", b)', 'fbd[(', [0,0], 'fb)', [0,1]],
];

const JOINSPACES: VimRow[] = [
    [['Hello.', 'World'], 'J', [0,0], 'Hello.  World', [0,6]],
    [['Hello!', 'World'], 'J', [0,0], 'Hello!  World', [0,6]],
    [['Hello?', 'World'], 'J', [0,0], 'Hello?  World', [0,6]],
    [['a. ', 'b'], 'J', [0,0], 'a.  b', [0,3]],
    [['a.  ', 'b'], 'J', [0,0], 'a.  b', [0,4]],
    [['a.\t', 'b'], 'J', [0,0], 'a.\tb', [0,3]],
    [['a.', '  b'], 'J', [0,0], 'a.  b', [0,2]],
    [['a.', ')b'], 'J', [0,0], 'a.)b', [0,2]],
    [['a.', '', 'b'], '3J', [0,0], 'a. b', [0,2]],
    [['a!', 'b?', 'c'], '3J', [0,0], 'a!  b?  c', [0,6]],
    [['a.', 'b'], 'gJ', [0,0], 'a.b', [0,2]],
    [['a.', 'b'], ':j<CR>', [0,0], 'a.  b', [0,0]],
    [['e.g.', 'x'], 'VjJ', [0,0], 'e.g.  x', [0,4]],
];

const CHANGE_MARKS: VimRow[] = [
    [['one two three', 'four five six', 'seven eight', 'nine'], 'x`[', [0,4], ['one wo three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'x`]', [0,4], ['one wo three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'x`.', [0,4], ['one wo three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '3x`[', [0,4], ['one  three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '3x`]', [0,4], ['one  three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '3x`.', [0,4], ['one  three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'dw`[', [0,4], ['one three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'dw`]', [0,4], ['one three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'dw`.', [0,4], ['one three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'dd`[', [0,4], ['four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'dd`]', [0,4], ['four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'dd`.', [0,4], ['four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '2dd`[', [0,4], ['seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '2dd`]', [0,4], ['seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '2dd`.', [0,4], ['seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'jdd`[', [0,4], ['one two three', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'jdd`]', [0,4], ['one two three', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'jdd`.', [0,4], ['one two three', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Gdd`[', [0,4], ['one two three', 'four five six', 'seven eight'], [2,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Gdd`]', [0,4], ['one two three', 'four five six', 'seven eight'], [2,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Gdd`.', [0,4], ['one two three', 'four five six', 'seven eight'], [2,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ywP`[', [0,4], ['one two two three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ywP`]', [0,4], ['one two two three', 'four five six', 'seven eight', 'nine'], [0,7]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ywP`.', [0,4], ['one two two three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yyp`[', [0,4], ['one two three', 'one two three', 'four five six', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yyp`]', [0,4], ['one two three', 'one two three', 'four five six', 'seven eight', 'nine'], [1,12]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yyp`.', [0,4], ['one two three', 'one two three', 'four five six', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yyP`[', [0,4], ['one two three', 'one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yyP`]', [0,4], ['one two three', 'one two three', 'four five six', 'seven eight', 'nine'], [0,12]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yyP`.', [0,4], ['one two three', 'one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ywp`[', [0,4], ['one ttwo wo three', 'four five six', 'seven eight', 'nine'], [0,5]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ywp`]', [0,4], ['one ttwo wo three', 'four five six', 'seven eight', 'nine'], [0,8]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ywp`.', [0,4], ['one ttwo wo three', 'four five six', 'seven eight', 'nine'], [0,5]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ox<Esc>`[', [0,4], ['one two three', 'x', 'four five six', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ox<Esc>`]', [0,4], ['one two three', 'x', 'four five six', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ox<Esc>`.', [0,4], ['one two three', 'x', 'four five six', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'rX`[', [0,4], ['one Xwo three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'rX`]', [0,4], ['one Xwo three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'rX`.', [0,4], ['one Xwo three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '3rX`[', [0,4], ['one XXX three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '3rX`]', [0,4], ['one XXX three', 'four five six', 'seven eight', 'nine'], [0,6]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '3rX`.', [0,4], ['one XXX three', 'four five six', 'seven eight', 'nine'], [0,6]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '~`[', [0,4], ['one Two three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '~`]', [0,4], ['one Two three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '~`.', [0,4], ['one Two three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '3~`[', [0,4], ['one TWO three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '3~`]', [0,4], ['one TWO three', 'four five six', 'seven eight', 'nine'], [0,6]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '3~`.', [0,4], ['one TWO three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'J`[', [0,4], ['one two three four five six', 'seven eight', 'nine'], [0,13]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'J`]', [0,4], ['one two three four five six', 'seven eight', 'nine'], [0,26]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'J`.', [0,4], ['one two three four five six', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '3J`[', [0,4], ['one two three four five six seven eight', 'nine'], [0,13]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '3J`]', [0,4], ['one two three four five six seven eight', 'nine'], [0,38]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '3J`.', [0,4], ['one two three four five six seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '>>`[', [0,4], ['  one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '>>`]', [0,4], ['  one two three', 'four five six', 'seven eight', 'nine'], [0,14]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '>>`.', [0,4], ['  one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '2>>`[', [0,4], ['  one two three', '  four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '2>>`]', [0,4], ['  one two three', '  four five six', 'seven eight', 'nine'], [1,14]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '2>>`.', [0,4], ['  one two three', '  four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'gUU`[', [0,4], ['ONE TWO THREE', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'gUU`]', [0,4], ['ONE TWO THREE', 'four five six', 'seven eight', 'nine'], [0,12]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'gUU`.', [0,4], ['ONE TWO THREE', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ddu`[', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ddu`]', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ddu`.', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'xu`[', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'xu`]', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'xu`.', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'xu<C-r>`[', [0,4], ['one wo three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'xu<C-r>`]', [0,4], ['one wo three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'xu<C-r>`.', [0,4], ['one wo three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], ':s/o/0/g<CR>`[', [0,4], ['0ne tw0 three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], ':s/o/0/g<CR>`]', [0,4], ['0ne tw0 three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], ':s/o/0/g<CR>`.', [0,4], ['0ne tw0 three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], ':2d<CR>`[', [0,4], ['one two three', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], ':2d<CR>`]', [0,4], ['one two three', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], ':2d<CR>`.', [0,4], ['one two three', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], ':m$<CR>`[', [0,4], ['four five six', 'seven eight', 'nine', 'one two three'], [3,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], ':m$<CR>`]', [0,4], ['four five six', 'seven eight', 'nine', 'one two three'], [3,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], ':m$<CR>`.', [0,4], ['four five six', 'seven eight', 'nine', 'one two three'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], ':t.<CR>`[', [0,4], ['one two three', 'one two three', 'four five six', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], ':t.<CR>`]', [0,4], ['one two three', 'one two three', 'four five six', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], ':t.<CR>`.', [0,4], ['one two three', 'one two three', 'four five six', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'wvex`[', [0,4], ['one two ', 'four five six', 'seven eight', 'nine'], [0,7]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'wvex`]', [0,4], ['one two ', 'four five six', 'seven eight', 'nine'], [0,7]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'wvex`.', [0,4], ['one two ', 'four five six', 'seven eight', 'nine'], [0,7]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Vjd`[', [0,4], ['seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Vjd`]', [0,4], ['seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Vjd`.', [0,4], ['seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Vj>`[', [0,4], ['  one two three', '  four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Vj>`]', [0,4], ['  one two three', '  four five six', 'seven eight', 'nine'], [1,14]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Vj>`.', [0,4], ['  one two three', '  four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'D`[', [0,4], ['one ', 'four five six', 'seven eight', 'nine'], [0,3]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'D`]', [0,4], ['one ', 'four five six', 'seven eight', 'nine'], [0,3]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'D`.', [0,4], ['one ', 'four five six', 'seven eight', 'nine'], [0,3]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'C!<Esc>`[', [0,4], ['one !', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'C!<Esc>`]', [0,4], ['one !', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'C!<Esc>`.', [0,4], ['one !', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'S!<Esc>`[', [0,4], ['!', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'S!<Esc>`]', [0,4], ['!', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'S!<Esc>`.', [0,4], ['!', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'xP`[', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'xP`]', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'xP`.', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ddp`[', [0,4], ['four five six', 'one two three', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ddp`]', [0,4], ['four five six', 'one two three', 'seven eight', 'nine'], [1,12]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ddp`.', [0,4], ['four five six', 'one two three', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yiwwviwp`[', [0,4], ['one two two', 'four five six', 'seven eight', 'nine'], [0,8]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yiwwviwp`]', [0,4], ['one two two', 'four five six', 'seven eight', 'nine'], [0,10]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yiwwviwp`.', [0,4], ['one two two', 'four five six', 'seven eight', 'nine'], [0,8]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 's!<Esc>`[', [0,4], ['one !wo three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 's!<Esc>`]', [0,4], ['one !wo three', 'four five six', 'seven eight', 'nine'], [0,5]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 's!<Esc>`.', [0,4], ['one !wo three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'wX`[', [0,4], ['one twothree', 'four five six', 'seven eight', 'nine'], [0,7]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'wX`]', [0,4], ['one twothree', 'four five six', 'seven eight', 'nine'], [0,7]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'wX`.', [0,4], ['one twothree', 'four five six', 'seven eight', 'nine'], [0,7]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yyjVp`[', [0,4], ['one two three', 'one two three', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yyjVp`]', [0,4], ['one two three', 'one two three', 'seven eight', 'nine'], [1,12]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yyjVp`.', [0,4], ['one two three', 'one two three', 'seven eight', 'nine'], [1,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yw`[', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yw`]', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,7]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yy`[', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'yy`]', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,12]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '2yy`[', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], '2yy`]', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [1,12]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'y$`[', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'y$`]', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,12]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'vjy`[', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'vjy`]', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [1,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Vjy`[', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Vjy`]', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [1,12]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'guw`[', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'guw`]', [0,4], ['one two three', 'four five six', 'seven eight', 'nine'], [0,7]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ihello<Esc>`[', [0,4], ['one hellotwo three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ihello<Esc>`]', [0,4], ['one hellotwo three', 'four five six', 'seven eight', 'nine'], [0,9]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ahey<Esc>`[', [0,4], ['one theywo three', 'four five six', 'seven eight', 'nine'], [0,5]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ahey<Esc>`]', [0,4], ['one theywo three', 'four five six', 'seven eight', 'nine'], [0,8]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Abc<Esc>`[', [0,4], ['one two threebc', 'four five six', 'seven eight', 'nine'], [0,13]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Abc<Esc>`]', [0,4], ['one two threebc', 'four five six', 'seven eight', 'nine'], [0,14]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Oxy<Esc>`[', [0,4], ['xy', 'one two three', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'Oxy<Esc>`]', [0,4], ['xy', 'one two three', 'four five six', 'seven eight', 'nine'], [0,1]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'cwZZ<Esc>`[', [0,4], ['one ZZ three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'cwZZ<Esc>`]', [0,4], ['one ZZ three', 'four five six', 'seven eight', 'nine'], [0,6]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ccnew<Esc>`[', [0,4], ['new', 'four five six', 'seven eight', 'nine'], [0,0]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ccnew<Esc>`]', [0,4], ['new', 'four five six', 'seven eight', 'nine'], [0,2]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'R12<Esc>`[', [0,4], ['one 12o three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'R12<Esc>`]', [0,4], ['one 12o three', 'four five six', 'seven eight', 'nine'], [0,6]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ihi<CR>there<Esc>`[', [0,4], ['one hi', 'theretwo three', 'four five six', 'seven eight', 'nine'], [0,4]],
    [['one two three', 'four five six', 'seven eight', 'nine'], 'ihi<CR>there<Esc>`]', [0,4], ['one hi', 'theretwo three', 'four five six', 'seven eight', 'nine'], [1,5]],
    [['a', 'b', 'c'], 'jxgg`.', [0,0], ['a', '', 'c'], [1,0]],
    [['a', 'b', 'c'], 'jxgg\'.', [0,0], ['a', '', 'c'], [1,0]],
    [['abc', 'def'], 'jx:1<CR>`[', [0,0], ['abc', 'ef'], [1,0]],
];

describe(':substitute fidelity', () => {
  it.each<VimRow>(SUBSTITUTE)('%j %s', (...row) => expectLikeVim(row));

  it('\\n in a replacement inserts a NUL; only \\r breaks the line', () => {
    expect(run('a,b', ':s/,/\\n/<CR>').lines).toEqual(['a\x00b']);
    expect(run('a,b', ':s/,/\\r/<CR>').lines).toEqual(['a', 'b']);
  });
});

describe('search offsets and ; chains', () => {
  it.each<VimRow>(SEARCH_OFFSETS)('%j %s', (...row) => expectLikeVim(row));

  it('fails without moving when the chained search is malformed', () => {
    const r = run('foo bar', '/foo/;x<CR>');
    expect(r.cursor).toEqual([0, 0]);
    expect(r.result.bell).toBe(true);
  });
});

describe('% and bracket objects skip brackets in quotes', () => {
  it.each<VimRow>(BRACKETS_IN_QUOTES)('%j %s', (...row) => expectLikeVim(row));
});

describe("J and 'joinspaces'", () => {
  it.each<VimRow>(JOINSPACES)('%j %s', (...row) => expectLikeVim(row));
});

describe('change marks `[ `] `.', () => {
  it.each<VimRow>(CHANGE_MARKS)('%j %s', (...row) => expectLikeVim(row));

  it('`. follows each typed character, as when typing by hand', () => {
    // Keys reach the engine one at a time, so (like interactive Vim) the last
    // change is the last character typed, not the start of the insert.
    expect(run('one two', 'ihello<Esc>gg0`.').cursor).toEqual([0, 4]);
    // The backspace left `. just past the end, so the jump lands on the last character.
    expect(run('one', 'A!?<BS><Esc>0`.').cursor).toEqual([0, 3]);
    expect(run('one', 'A!?<Left>x<Esc>0`.').cursor).toEqual([0, 4]);
    expect(run(['a', 'b'], 'jo<Esc>gg`.').cursor).toEqual([2, 0]);
  });

  it('reports an unset change mark like any other', () => {
    // `[ and `] are set when Vim reads a file; `. only after a change.
    const r = run('abc', '`.');
    expect(r.result.bell).toBe(true);
    expect(r.vim.message).toBe('E20: Mark not set');
  });
});
