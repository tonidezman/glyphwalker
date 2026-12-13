import { describe, expect, it } from 'vitest';
import * as vimModule from '../../src/vim';
import { type VimRow, expectLikeVim, run } from './helpers';

// Each VimRow was recorded by feeding the same keys to Vim 9.1 (vim -u DEFAULTS, sw=2 et).

const BLOCKWISE: VimRow[] = [
    [['abc def', 'ghi jkl'], 'veA!<Esc>', [0,0], ['abc! def', 'ghi jkl'], [0,3]],
    [['abc def', 'ghi jkl'], 'wveI!<Esc>', [0,0], ['!abc def', 'ghi jkl'], [0,0]],
    [['abc def', 'ghi jkl'], 'VjA!<Esc>', [0,0], ['abc def', '!ghi jkl'], [1,0]],
    [['abc def', 'ghi jkl'], 'VjI!<Esc>', [0,0], ['!abc def', 'ghi jkl'], [0,0]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jld', [0,0], ['adef', 'gjkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlx', [0,0], ['adef', 'gjkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlX', [0,0], ['adef', 'gjkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlD', [0,0], ['a', 'g', 'mnopqr'], [0,0]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlYGp', [0,0], ['abcdef', 'ghijkl', 'mbcnopqr', ' hi'], [2,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlyGp', [0,0], ['abcdef', 'ghijkl', 'mbcnopqr', ' hi'], [2,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlyGP', [0,0], ['abcdef', 'ghijkl', 'bcmnopqr', 'hi'], [2,0]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlyG$p', [0,0], ['abcdef', 'ghijkl', 'mnopqrbc', '      hi'], [2,6]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlcXY<Esc>', [0,0], ['aXYdef', 'gXYjkl', 'mnopqr'], [0,2]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlsXY<Esc>', [0,0], ['aXYdef', 'gXYjkl', 'mnopqr'], [0,2]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlCXY<Esc>', [0,0], ['aXY', 'gXY', 'mnopqr'], [0,2]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlSXY<Esc>', [0,0], ['XY', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlRXY<Esc>', [0,0], ['XY', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlIXY<Esc>', [0,0], ['aXYbcdef', 'gXYhijkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlAXY<Esc>', [0,0], ['abcXYdef', 'ghiXYjkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlrZ', [0,0], ['aZZdef', 'gZZjkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jl>', [0,0], ['a  bcdef', 'g  hijkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jl<', [0,0], ['abcdef', 'ghijkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jl~', [0,0], ['aBCdef', 'gHIjkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlU', [0,0], ['aBCdef', 'gHIjkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlJ', [0,0], ['abcdef ghijkl', 'mnopqr'], [0,6]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlo<Esc>', [0,0], ['abcdef', 'ghijkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlO<Esc>', [0,0], ['abcdef', 'ghijkl', 'mnopqr'], [1,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlOd', [0,0], ['adef', 'gjkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jl<Esc>', [0,0], ['abcdef', 'ghijkl', 'mnopqr'], [1,2]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>j$d', [0,0], ['a', 'g', 'mnopqr'], [0,0]],
    [['abcdef', 'gh', 'mnopqr'], 'l<C-v>jj$AX<Esc>', [0,0], ['abcdefX', 'ghX', 'mnopqrX'], [0,1]],
    [['abcdef', 'gh', 'mnopqr'], '3l<C-v>jjlAX<Esc>', [0,0], ['abcdeXf', 'gh   X', 'mnopqXr'], [0,3]],
    [['abcdef', 'gh', 'mnopqr'], '3l<C-v>jjlIX<Esc>', [0,0], ['abcXdef', 'gh', 'mnoXpqr'], [0,3]],
    [['abcdef', 'gh', 'mnopqr'], '3l<C-v>jjld', [0,0], ['abcf', 'gh', 'mnor'], [0,3]],
    [['abcdef', 'gh', 'mnopqr'], '3l<C-v>jjlcX<Esc>', [0,0], ['abcXf', 'gh', 'mnoXr'], [0,3]],
    [['abcdef', 'gh', 'mnopqr'], '3l<C-v>jjlrX', [0,0], ['abcXXf', 'gh', 'mnoXXr'], [0,3]],
    [['abcdef', 'gh', 'mnopqr'], '3l<C-v>jjly$p', [0,0], ['abcdefde', 'gh      ', 'mnopqrpq'], [0,6]],
    [['abcdef', 'gh', 'mnopqr'], '3l<C-v>jjlyjp', [0,0], ['abcdef', 'ghde', 'mn  opqr', '  pq'], [1,2]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlIXY<Esc>j.', [0,0], ['aXYbcdef', 'gXYXYhijkl', 'mXYnopqr'], [1,1]],
    [['abcdef', 'ghijkl', 'mnopqr', 'stuvwx'], 'l<C-v>jlAXY<Esc>jj0.', [0,0], ['abcXYdef', 'ghiXYjkl', 'mnXYopqr', 'stXYuvwx'], [2,0]],
    [['abcdef', 'ghijkl', 'mnopqr', 'stuvwx'], 'l<C-v>jldjj.', [0,0], ['adef', 'gjkl', 'mpqr', 'svwx'], [2,1]],
    [['abcdef', 'ghijkl', 'mnopqr', 'stuvwx'], 'l<C-v>jlcZ<Esc>jj0.', [0,0], ['aZdef', 'gZjkl', 'Zopqr', 'Zuvwx'], [2,0]],
    [['- alpha', '- beta', '- gamma', '- delta'], '<C-v>Gr*gv$A;<Esc>', [0,0], ['* alpha;', '* beta;', '* gamma;', '* delta;'], [0,0]],
    [['abc', 'abc'], 'yiwj<C-v>lp', [0,0], ['abc', 'abcc'], [1,2]],
    [['abc', 'abc', 'abc'], 'yiw<C-v>jlp', [0,0], ['abcc', 'abcc', 'abc'], [0,2]],
    [['abc', 'def', 'ghi'], '<C-v>jy$<C-v>jp', [0,0], ['aba', 'ded', 'ghi'], [0,2]],
    [['abc', 'def'], '<C-v>j$y', [0,0], ['abc', 'def'], [0,0]],
    [['abc', 'def'], 'l<C-v>jy`]', [0,0], ['abc', 'def'], [1,1]],
    [['abc', 'def'], 'l<C-v>jygv<Esc>', [0,0], ['abc', 'def'], [1,1]],
    [['a1b', 'a2b', 'a3b'], '<C-v>jjl<C-a>', [0,0], ['a2b', 'a3b', 'a4b'], [0,0]],
    [['a1b', 'a2b', 'a3b'], '<C-v>jjlg<C-a>', [0,0], ['a2b', 'a4b', 'a6b'], [0,0]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jl:s/./X/<CR>', [0,0], ['Xbcdef', 'Xhijkl', 'mnopqr'], [1,0]],
    [['abcdef', 'ghijkl', 'mnopqr'], '2<C-v>d', [0,0], ['cdef', 'ghijkl', 'mnopqr'], [0,0]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jiwd', [0,0], ['a', 'g', 'mnopqr'], [0,0]],
    [['abc def', 'ghi jkl'], 'lVjA!<Esc>', [0,0], ['abc def', 'gh!i jkl'], [1,2]],
    [['abc def', 'ghi jkl'], 'lVjI!<Esc>', [0,0], ['!abc def', 'ghi jkl'], [0,0]],
    [['abc def', 'ghi jkl'], 'wvjA!<Esc>', [0,0], ['abc def', 'ghi j!kl'], [1,5]],
    [['abc def', 'ghi jkl'], 'wvjI!<Esc>', [0,0], ['!abc def', 'ghi jkl'], [0,0]],
    [['  abc def', 'ghi jkl'], 'wvjI!<Esc>', [0,0], ['!  abc def', 'ghi jkl'], [0,0]],
    [['abc def', 'ghi jkl'], 'wvjhA!<Esc>', [0,0], ['abc def', 'ghi !jkl'], [1,4]],
    [['abcdef', 'ghijkl'], '3l<C-v>jh<Esc>`<', [0,0], ['abcdef', 'ghijkl'], [0,3]],
    [['abcdef', 'ghijkl'], '3l<C-v>jh<Esc>`>', [0,0], ['abcdef', 'ghijkl'], [1,2]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlIX<CR>Y<Esc>', [0,0], ['aX', 'Ybcdef', 'ghijkl', 'mnopqr'], [1,0]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlIXY<BS>Z<Esc>', [0,0], ['aXZbcdef', 'gXZhijkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlcXY<BS><BS><BS><Esc>', [0,0], ['def', 'gjkl', 'mnopqr'], [0,0]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlI<Esc>', [0,0], ['abcdef', 'ghijkl', 'mnopqr'], [0,0]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jl<C-v>', [0,0], ['abcdef', 'ghijkl', 'mnopqr'], [1,2]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlv<Esc>', [0,0], ['abcdef', 'ghijkl', 'mnopqr'], [1,2]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlvd', [0,0], ['ajkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'lvjl<C-v>d', [0,0], ['adef', 'gjkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jl$o<Esc>', [0,0], ['abcdef', 'ghijkl', 'mnopqr'], [0,1]],
    [['abcdef', 'gh', 'mnopqr'], '4l<C-v>jjd', [0,0], ['abcdf', 'gh', 'mnopr'], [0,4]],
    [['abcdef', 'gh', 'mnopqr'], '4l<C-v>jjyP', [0,0], ['abcdeef', 'gh   ', 'mnopqqr'], [0,4]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jldu', [0,0], ['abcdef', 'ghijkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlcXY<Esc>u', [0,0], ['abcdef', 'ghijkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlAXY<Esc>u', [0,0], ['abcdef', 'ghijkl', 'mnopqr'], [0,3]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jl"ay"aP', [0,0], ['abcbcdef', 'ghihijkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jly:put<CR>', [0,0], ['abcdef', 'bc', 'hi', 'ghijkl', 'mnopqr'], [2,0]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlyGo<C-r>"<Esc>', [0,0], ['abcdef', 'ghijkl', 'mnopqr', 'bc', 'hi'], [4,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jly2P', [0,0], ['abcbcbcdef', 'ghihihijkl', 'mnopqr'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlygP', [0,0], ['abcbcdef', 'ghihijkl', 'mnopqr'], [1,3]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jlygp', [0,0], ['abbccdef', 'ghhiijkl', 'mnopqr'], [1,4]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'yyl<C-v>jlp', [0,0], ['adef', 'gjkl', 'abcdef', 'mnopqr'], [2,0]],
    [['ab', 'cd'], '<C-v>jlyjjp', [0,0], ['ab', 'cabd', ' cd'], [1,1]],
    [['abcdef', 'gh', 'mnopqr'], '3l<C-v>jj$yG$p', [0,0], ['abcdef', 'gh', 'mnopqrdef', '          ', '      pqr'], [2,6]],
    [['abcdef', 'gh', 'mnopqr'], '3l<C-v>jj$y:put<CR>', [0,0], ['abcdef', 'def', '    ', 'pqr', 'gh', 'mnopqr'], [3,0]],
    [['a  bcdef', 'g   hijkl', 'm'], '3l<C-v>jj>', [0,0], ['a    bcdef', 'g     hijkl', 'm  '], [0,1]],
    [['a  bcdef', 'g   hijkl', 'mn'], '3l<C-v>jj<', [0,0], ['a bcdef', 'g hijkl', 'mn'], [0,2]],
    [['a  bcdef', 'g    hijkl', 'mn'], 'l<C-v>jj<', [0,0], ['abcdef', 'g  hijkl', 'mn'], [0,1]],
    [['a  bcdef', 'g    hijkl', 'mn'], 'l<C-v>jj3<', [0,0], ['abcdef', 'ghijkl', 'mn'], [0,1]],
    [['abcdef', 'ghijkl', 'mn'], '2l<C-v>jj2>', [0,0], ['ab    cdef', 'gh    ijkl', 'mn    '], [0,2]],
    [['abc', 'def', 'ghi'], 'yiwjlvjp', [0,0], ['abc', 'dabci'], [1,3]],
    [['x', 'abc', 'def'], 'yljl<C-v>jp', [0,0], ['x', 'axc', 'dxf'], [1,1]],
    [['x', 'abc', 'd'], 'yljll<C-v>jp', [0,0], ['x', 'ax', 'dx'], [1,1]],
    [['abc', 'def'], 'l<C-v>jd`[', [0,0], ['ac', 'df'], [0,1]],
    [['abc', 'def'], 'l<C-v>jd`]', [0,0], ['ac', 'df'], [1,1]],
    [['abc', 'def'], 'l<C-v>jyP`]', [0,0], ['abbc', 'deef'], [1,1]],
    [['abc', 'def'], 'l<C-v>jyP`[', [0,0], ['abbc', 'deef'], [0,1]],
    [['abc', 'def'], 'l<C-v>jIX<Esc>`[', [0,0], ['aXbc', 'dXef'], [0,1]],
    [['abc', 'def'], 'l<C-v>jIX<Esc>`]', [0,0], ['aXbc', 'dXef'], [1,2]],
    [['abcd', 'efgh'], 'l<C-v>jlAX<Esc>`]', [0,0], ['abcXd', 'efgXh'], [1,4]],
    [['abcd', 'efgh'], 'l<C-v>jlrX`]', [0,0], ['aXXd', 'eXXh'], [1,2]],
    [['abcd', 'efgh'], 'l<C-v>jl~`]', [0,0], ['aBCd', 'eFGh'], [1,2]],
    [['abcd', 'efgh'], 'l<C-v>jlcX<Esc>`[', [0,0], ['aXd', 'eXh'], [0,1]],
    [['abcdef', 'ghijkl', 'mnopqr'], 'l<C-v>jl>', [0,0], ['a  bcdef', 'g  hijkl', 'mnopqr'], [0,1]],
    [['a  bcdef', 'a  bcdef'], '3l<C-v>j>', [0,0], ['a    bcdef', 'a    bcdef'], [0,3]],
    [['abcdef', 'g', 'abcdef'], '2l<C-v>jj>', [0,0], ['ab  cdef', 'g', 'ab  cdef'], [0,2]],
    [['abcdef', 'ghijkl'], 'l<C-v>jl2>', [0,0], ['a    bcdef', 'g    hijkl'], [0,1]],
    [['ab\tcd', 'efghijkl'], '3l<C-v>jd', [0,0], ['ab\td', 'efghijkl'], [0,3]],
    [['ab\tcd', 'efghijkl'], 'j3l<C-v>kly', [0,0], ['ab\tcd', 'efghijkl'], [0,2]],
    [['abc', 'def', 'ghi'], '<C-v>jjIx<Esc>', [0,0], ['xabc', 'xdef', 'xghi'], [0,0]],
    [['abc', 'def', 'ghi'], '<C-v>jj$Ax<Esc>', [0,0], ['abcx', 'defx', 'ghix'], [0,0]],
    [['abc', 'def', 'ghi'], 'l<C-v>jjo<Esc>', [0,0], ['abc', 'def', 'ghi'], [0,1]],
    [['abc', 'def', 'ghi'], '<C-v>jlOd', [0,0], ['c', 'f', 'ghi'], [0,0]],
    [['abc', 'def', 'ghi'], '<C-v>jly2jP', [0,0], ['abc', 'def', 'abghi', 'de'], [2,0]],
    [['abc', 'def', 'ghi'], '<C-v>jlyGgp', [0,0], ['abc', 'def', 'gabhi', ' de'], [3,2]],
    [['abc', 'def', 'ghi'], '<C-v>jjy$p', [0,0], ['abca', 'defd', 'ghig'], [0,3]],
    [['abc', 'def'], '<C-v>jcX<Esc>', [0,0], ['Xbc', 'Xef'], [0,0]],
    [['abc', 'def', 'ghi'], '<C-v>jl"xdj"xP', [0,0], ['c', 'abf', 'deghi'], [1,0]],
    [['one', 'two', 'three'], '<C-v>jj$y:2<CR>p', [0,0], ['one', 'tone  wo', 'ttwo  hree', ' three'], [1,1]],
    [['x1', 'x2'], 'l<C-v>jd`]', [0,0], ['x', 'x'], [1,0]],
    [['abc', 'def', 'ghi'], 'l<C-v>jjrX.j.', [0,0], ['aXc', 'dXf', 'gXi'], [1,1]],
    [['abcd', 'efgh', 'ijkl', 'mnop'], '<C-v>jlIX<Esc>jj.', [0,0], ['Xabcd', 'Xefgh', 'Xijkl', 'Xmnop'], [2,0]],
    [['abcd', 'efgh', 'ijkl', 'mnop'], '<C-v>jl$AX<Esc>jj.', [0,0], ['abcdX', 'efghX', 'ijklX', 'mnopX'], [2,0]],
    [['abcdef', 'ab', 'abcdef', 'abcdef'], '3l<C-v>jlAX<Esc>jj0.', [0,0], ['abcdXef', 'ab  X', 'abXcdef', 'abXcdef'], [2,0]],
    [['abc', 'def'], 'l<C-v>jgvd', [0,0], ['ac', 'df'], [0,1]],
    [['abc', 'def'], 'l<C-v>j<Esc>gvd', [0,0], ['ac', 'df'], [0,1]],
    [['abc', 'def'], 'l<C-v>jU', [0,0], ['aBc', 'dEf'], [0,1]],
    [['ABC', 'DEF'], 'l<C-v>jlu', [0,0], ['Abc', 'Def'], [0,1]],
    [['abc', 'def'], 'l<C-v>jg?', [0,0], ['aoc', 'drf'], [0,1]],
    [['abc', 'def', 'ghi'], '"ayj"Ayyk0l<C-v>j"ap', [0,0], ['ac', 'df', 'abc', 'def', 'abc', 'ghi'], [2,0]],
    [['abc', 'def', 'ghi'], 'vj"ayGl<C-v>kp', [0,0], ['abc', 'dabc', 'df', 'gi'], [1,1]],
    [['abc', 'def', 'ghi'], 'vjyGl<C-v>kp', [0,0], ['abc', 'dabc', 'df', 'gi'], [1,1]],
    [['abc', 'def', 'ghi'], 'yiwl<C-v>jpu', [0,0], ['abc', 'def', 'ghi'], [0,1]],
    [['abc', 'def', 'ghi'], 'yiwl<C-v>jp""p', [0,0], ['aabcbc', 'dabcef', 'ghi'], [0,4]],
    [['abc', 'def', 'ghi'], 'yiwl<C-v>jP""p', [0,0], ['aabcabcc', 'dabcf', 'ghi'], [0,6]],
];

// Typing that joins lines during a block I / A / c: Vim copies the text only while Insert mode
// ends on the block's first line, and only to the block rows that are still there.
const BLOCK_INSERT_JOINS: VimRow[] = [
    [['a','b'], 'j<C-v>I<BS><Esc>', [0,0], 'ab', [0,0]],
    [['ab','cd'], '<C-v>j$A<Del><Esc>', [0,0], 'abcd', [0,0]],
    [['ab','cd','ef'], '<C-v>j$A<Del><Esc>', [0,0], ['abcd','efcd'], [0,0]],
    [['a','b','c'], 'j<C-v>jI<BS><Esc>', [0,0], ['ab','c'], [0,0]],
    [['abc','def','ghi'], '<C-v>jjcz<C-t><Del><Esc>', [0,0], ['  zc','  ef','  hi'], [0,2]],
    [['a','b','c'], 'o<Esc>9dd<C-v>C<C-u><Esc>', [0,0], '', [0,0]],
    [['ab','cd','ef'], 'j<C-v>jI<C-u><Esc>', [0,0], ['abcd','ef'], [0,1]],
    [['ab','cd','ef'], 'j<C-v>jI<C-w><Esc>', [0,0], ['abcd','ef'], [0,1]],
    [['ab','cd','ef','gh'], '<C-v>j$A<Del><Del><Esc>', [0,0], ['abd','efd','gh'], [0,0]],
    [['ab','cd'], '<C-v>jcx<BS><BS><Esc>', [0,0], ['b','d'], [0,0]],
    // CTRL-T / CTRL-D while typing: the copy skips the indent change (c follows any, I and A a grown one)
    [['abc','def','ghi'], 'l<C-v>jjcz<C-t><Del><Esc>', [0,0], ['  az','df','gi'], [0,3]],
    [['abc','def'], 'l<C-v>jIz<C-t><Esc>', [0,0], ['  azbc','dzef'], [0,1]],
    [['abc','def'], 'l<C-v>j$Az<C-t><Esc>', [0,0], ['  abcz','defz'], [0,1]],
    [['  abc','  def'], '3l<C-v>jIz<C-d><Esc>', [0,0], ['azbc','  def'], [0,1]],
    [['abc','def'], '<C-v>jIz<C-t><Esc>', [0,0], ['  zabc','  zdef'], [0,0]],
    [['abc','def'], 'l<C-v>jcz<C-t><Esc>', [0,0], ['  azc','dzf'], [0,3]],
    [['    abc','    def'], '5l<C-v>jcz<C-d><Esc>', [0,0], ['  azc','    dzf'], [0,3]],
];

// A count repeats the text I or A types on the first row before it is copied to the others; "." redoes a
// Visual-mode change with its own count, ignoring a count given to ".".
const BLOCK_COUNTS: VimRow[] = [
    [['abc','def','ghi'], '<C-v>j3Ix<Esc>', [0,0], ['xxxabc','xxxdef','ghi'], [0,0]],
    [['abc','def','ghi'], '<C-v>j$3Ax<Esc>', [0,0], ['abcxxx','defxxx','ghi'], [0,0]],
    [['abc','def','ghi'], 'l<C-v>j2Axy<Esc>', [0,0], ['abxyxyc','dexyxyf','ghi'], [0,1]],
    [['abc','d','ghi'], 'l<C-v>jj$2AX<Esc>', [0,0], ['abcXX','dXX','ghiXX'], [0,1]],
    [['abc','d','ghi'], 'll<C-v>jj2IX<Esc>', [0,0], ['abXXc','d','ghXXi'], [0,2]],
    [['abc','def','ghi'], '<C-v>jj2cz<Esc>', [0,0], ['zbc','zef','zhi'], [0,0]],
    [['abcd','efgh','ijkl'], '<C-v>j2Ix<Esc>j.', [0,0], ['xxabcd','xxxxefgh','xxijkl'], [1,0]],
    [['abcd','efgh','ijkl'], '<C-v>j2Ix<Esc>3.', [0,0], ['xxxxabcd','xxxxefgh','ijkl'], [0,0]],
    [['abcd','efgh','ijkl'], '<C-v>jIx<Esc>3.', [0,0], ['xxabcd','xxefgh','ijkl'], [0,0]],
    [['a','b','c','d'], 'V>j3.', [0,0], ['  a','  b','c','d'], [1,2]],
    [['a','b','c','d'], 'V2>j3.', [0,0], ['    a','    b','c','d'], [1,4]],
];

describe('blockwise Visual (CTRL-V)', () => {
  it.each<VimRow>(BLOCKWISE)('%j %s', (...row) => expectLikeVim(row));

  it.each<VimRow>(BLOCK_COUNTS)('with a count: %j %s', (...row) => expectLikeVim(row));

  it.each<VimRow>(BLOCK_INSERT_JOINS)('joined while typing: %j %s', (...row) => expectLikeVim(row));

  it('a block insert that joined lines still ends cleanly: one undo step, and . repeats it', () => {
    const r = run(['a', 'b'], 'j<C-v>I<BS><Esc>');
    expect(r.mode).toBe('normal');
    expect(r.vim.feedKeys('ix<Esc>u').bell).toBe(false);
    expect(r.vim.lines).toEqual(['ab']);
    expect(r.vim.feedKeys('u').bell).toBe(false);
    expect(r.vim.lines).toEqual(['a', 'b']);
  });

  it('reports the mode, the corners and each row of the block', () => {
    const { vim } = run(['abcdef', 'gh', 'mnopqr'], '3l<C-v>jjl');
    expect(vim.mode).toBe('vblock');
    expect(vim.selection()).toEqual({ start: { row: 0, col: 3 }, end: { row: 2, col: 4 }, linewise: false, blockwise: true });
    expect(vim.selectionRanges()).toEqual([
      { row: 0, start: 3, end: 5 },
      { row: 1, start: 2, end: 2 },
      { row: 2, start: 3, end: 5 },
    ]);
    expect(run(['abc', 'abcdef'], '<C-v>j$').vim.selectionRanges()).toEqual([
      { row: 0, start: 0, end: 3 },
      { row: 1, start: 0, end: 6 },
    ]);
  });

  it('yanks into a blockwise register', () => {
    const { vim } = run(['abc', 'def'], 'l<C-v>jly');
    expect(vim.register()).toEqual({ text: 'bc\nef', linewise: false, blockwise: true });
    expect(vim.register('0')).toEqual({ text: 'bc\nef', linewise: false, blockwise: true });
  });

  it('after $, CTRL-V keeps the end of every line: a ragged block, as in Vim 9.1', () => {
    expect(run(['ab', 'abcd', 'a'], '$<C-v>jjA;<Esc>').lines).toEqual(['ab;', 'abcd;', 'a;']);
    expect(run(['+---+', '| ab', '| a'], 'j$<C-v>jA |<Esc>').lines).toEqual(['+---+', '| ab |', '| a |']);
    expect(run(['abcdef', 'abcd', 'abcdefgh'], '$<C-v>jjd').lines).toEqual(['abcde', 'abcd', 'abcde']);
    expect(run(['abc', 'abcdef'], '$<C-v>j<Esc>gvd').lines).toEqual(['ab', 'ab']);
    // a count moves the cursor, and Esc out of Visual mode forgets the $: both make a plain block again
    expect(run(['abc', 'abcd', 'a'], '$2<C-v>jjA;<Esc>').lines).toEqual(['abc;', 'abc;d', 'a  ;']);
    expect(run(['ab', 'abcd', 'a'], '$v<Esc><C-v>jjA;<Esc>').lines).toEqual(['ab;', 'ab;cd', 'a ;']);
    expect(run(['abcdef', 'ab', 'abcdef'], '$v<Esc>jjx').lines).toEqual(['abcdef', 'ab', 'abcde']);
    // without a count, v and CTRL-V keep the column j was aiming for
    expect(run(['abcdefghij', 'ab', 'abcdefghij'], '9lj<C-v>jd').lines).toEqual(['abcdefghij', 'a', 'a']);
  });

  it('replays a block edit stored in a macro and undoes it in one step', () => {
    const keys = 'qa<C-v>jI# <Esc>jjq@a';
    expect(run(['a', 'b', 'c', 'd'], keys).lines).toEqual(['# a', '# b', '# c', '# d']);
    expect(run(['a', 'b', 'c', 'd'], keys + 'u').lines).toEqual(['# a', '# b', 'c', 'd']);
  });

  it('refuses changes in a read-only buffer but still yanks', () => {
    const { Vim } = vimModule;
    const vim = new Vim({ text: 'abc\ndef', readonly: true });
    expect(vim.feedKeys('<C-v>jd').bell).toBe(true);
    expect(vim.getText()).toBe('abc\ndef');
    vim.feedKeys('<Esc><C-v>jy');
    expect(vim.register()?.blockwise).toBe(true);
  });
});
