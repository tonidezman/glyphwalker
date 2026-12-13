import { describe, expect, it } from 'vitest';
import { edit, run } from './helpers';

describe('entering insert mode', () => {
  it.each<[string | string[], string, [number, number], string[]]>([
    ['abc', 'iX<Esc>', [0, 1], ['aXbc']],
    ['abc', 'aX<Esc>', [0, 1], ['abXc']],
    ['  abc', 'IX<Esc>', [0, 4], ['  Xabc']],
    ['  abc', 'gIX<Esc>', [0, 4], ['X  abc']],
    ['abc', 'AX<Esc>', [0, 0], ['abcX']],
    [['a', 'b'], 'oX<Esc>', [0, 0], ['a', 'X', 'b']],
    [['a', 'b'], 'OX<Esc>', [1, 0], ['a', 'X', 'b']],
    ['', 'ahi<Esc>', [0, 0], ['hi']],
    ['abc', '3iX<Esc>', [0, 0], ['XXXabc']],
    ['abc', '2aXY<Esc>', [0, 2], ['abcXYXY']],
    ['abc', '3A!<Esc>', [0, 0], ['abc!!!']],
    ['  abc', '2I- <Esc>', [0, 4], ['  - - abc']],
    [['a'], '3oX<Esc>', [0, 0], ['a', 'X', 'X', 'X']],
    [['a'], '2OX<Esc>', [0, 0], ['X', 'X', 'a']],
    [['  a'], 'ob<Esc>', [0, 0], ['  a', 'b']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('reports insert mode and moves the cursor left on <Esc>', () => {
    expect(run('abc', 'i').mode).toBe('insert');
    expect(run('abc', 'A').cursor).toEqual([0, 3]);
    expect(run('abc', 'AX<Esc>').cursor).toEqual([0, 3]);
    expect(run('abc', 'iX<Esc>', [0, 1]).cursor).toEqual([0, 1]);
    expect(run('abc', 'i<Esc>').cursor).toEqual([0, 0]);
    expect(run('abc', 'i<Esc>', [0, 2]).cursor).toEqual([0, 1]);
    expect(run('abc', 'a<C-[>').mode).toBe('normal');
    expect(run('abc', 'a<C-c>').mode).toBe('normal');
  });

  it('gi resumes at the last insert position', () => {
    expect(edit(['abc', 'def'], 'A1<Esc>jgi2<Esc>')).toEqual(['abc12', 'def']);
  });
});

describe('insert mode keys', () => {
  it.each<[string | string[], string, [number, number], string[]]>([
    ['abc', 'ix<BS>y<Esc>', [0, 0], ['yabc']],
    ['abc', 'A<BS><BS><Esc>', [0, 0], ['a']],
    [['ab', 'cd'], 'i<BS><Esc>', [1, 0], ['abcd']],
    ['abc', 'i<Del><Esc>', [0, 1], ['ac']],
    [['ab', 'cd'], 'A<Del><Esc>', [0, 0], ['abcd']],
    ['abcd', 'i<CR><Esc>', [0, 2], ['ab', 'cd']],
    ['ab', 'A<CR>c<CR><CR>d<Esc>', [0, 0], ['ab', 'c', '', 'd']],
    ['abc', 'i<Tab>x<Esc>', [0, 0], ['  xabc']],
    ['x', 'Aone two<C-w><Esc>', [0, 0], ['xone ']],
    ['x', 'Aone two<C-w><C-w><Esc>', [0, 0], ['x']],
    ['x', 'A one two<C-u><Esc>', [0, 0], ['x']],
    ['foo bar', 'A<C-w><Esc>', [0, 0], ['foo ']],
    ['foo bar', 'A<C-u><Esc>', [0, 0], ['']],
    ['abc', 'A<C-h><Esc>', [0, 0], ['ab']],
    ['abc', 'ia<Left>b<Esc>', [0, 0], ['baabc']],
    ['abc', 'ia<Right>b<Esc>', [0, 0], ['aabbc']],
    ['abc', 'ix<Home>y<End>z<Esc>', [0, 1], ['yaxbcz']],
    [['ab', 'cd'], 'ix<Down>y<Esc>', [0, 0], ['xab', 'cyd']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('<C-r> pastes a register', () => {
    expect(edit('foo bar', 'yiwA <C-r>0<Esc>')).toEqual(['foo bar foo']);
    expect(edit('foo bar', 'yiww"_ciw<C-r>"<Esc>')).toEqual(['foo foo']);
  });
});

describe('replace mode', () => {
  it.each<[string, string, [number, number], string]>([
    ['abcd', 'RXY<Esc>', [0, 0], 'XYcd'],
    ['abcd', 'RXY<BS><BS><Esc>', [0, 1], 'abcd'],
    ['abcd', 'RXY<BS>Z<Esc>', [0, 0], 'XZcd'],
    ['ab', 'RWXYZ<Esc>', [0, 0], 'WXYZ'],
    ['abcdef', '2RXY<Esc>', [0, 0], 'XYXYef'],
    ['abcd', 'RX<Esc>l.', [0, 0], 'XXcd'],
  ])('%j %s at %j -> %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual([expected]);
  });

  it('is undone in one step', () => {
    expect(edit('abcd', 'RXY<Esc>u')).toEqual(['abcd']);
  });
});

describe('undo and redo', () => {
  it.each<[string | string[], string, [number, number], string[]]>([
    ['abc', 'xu', [0, 0], ['abc']],
    ['abc', 'xxu', [0, 0], ['bc']],
    ['abc', 'xxuu', [0, 0], ['abc']],
    ['abc', 'xx2u', [0, 0], ['abc']],
    ['abc', 'xu<C-r>', [0, 0], ['bc']],
    ['abc', 'xxuu<C-r>', [0, 0], ['bc']],
    ['abc', 'xxuu<C-r><C-r>', [0, 0], ['c']],
    ['abc', 'xxuu2<C-r>', [0, 0], ['c']],
    ['abc', 'ihello <Esc>u', [0, 0], ['abc']],
    ['abc', 'ione<Esc>atwo<Esc>u', [0, 0], ['oneabc']],
    ['abc', '3x.u', [0, 0], ['']],
    [['a', 'b', 'c'], 'ddjddu', [0, 0], ['b', 'c']],
    [['a', 'b', 'c'], 'ddjdduu', [0, 0], ['a', 'b', 'c']],
    ['a b', 'cwlonger<Esc>u', [0, 0], ['a b']],
    [['a', 'b'], 'Ju', [0, 0], ['a', 'b']],
    [['a', 'b'], 'ddpu', [0, 0], ['b']],
    ['abc', 'xux', [0, 0], ['bc']],
    ['a1', ':s/1/2/<CR>u', [0, 0], ['a1']],
    [['a1', 'b1'], ':%s/1/2/<CR>u', [0, 0], ['a1', 'b1']],
    [['a', 'b'], ':%norm Ax<CR>u', [0, 0], ['a', 'b']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('a new change clears the redo history', () => {
    const r = run('abc', 'xuix<Esc><C-r>');
    expect(r.text).toBe('xabc');
    expect(r.result.bell).toBe(true);
  });

  it('reports the ends of the history', () => {
    const r = run('abc', 'u');
    expect(r.result.bell).toBe(true);
    expect(r.vim.message).toBe('Already at oldest change');
    expect(run('abc', '<C-r>').vim.message).toBe('Already at newest change');
  });

  it('restores the cursor like Vim', () => {
    expect(run('hello world', 'xu', [0, 2]).cursor).toEqual([0, 2]);
    expect(run('hello world', 'dw$u', [0, 6]).cursor).toEqual([0, 6]);
    expect(run(['abc def', 'ghi jkl', '  mno'], 'ddu', [1, 2]).cursor).toEqual([1, 0]);
    expect(run(['abc def', 'ghi jkl', '  mno'], 'dju', [1, 2]).cursor).toEqual([1, 2]);
    expect(run(['abc def', 'ghi jkl', '  mno'], 'dku', [1, 2]).cursor).toEqual([0, 2]);
    expect(run(['abc def', 'ghi jkl', '  mno'], 'ox<Esc>u', [1, 2]).cursor).toEqual([1, 2]);
    expect(run(['abc def', 'ghi jkl', '  mno'], 'A!<Esc>u', [1, 2]).cursor).toEqual([1, 6]);
    expect(run(['abc def', 'ghi jkl', '  mno'], 'yyjpu', [1, 2]).cursor).toEqual([2, 2]);
    expect(run(['abc def', 'ghi jkl', '  mno'], 'xu<C-r>', [1, 2]).cursor).toEqual([1, 2]);
    expect(run(['abc def', 'ghi jkl', '  mno'], 'dGu<C-r>', [1, 2]).cursor).toEqual([0, 0]);
    expect(run(['abc def', 'ghi jkl', '  mno'], ':%s/b/X/<CR>Gu', [1, 2]).cursor).toEqual([0, 0]);
  });

  it('typing after an arrow key is a separate undo step', () => {
    expect(edit('abc', 'ia<Left>b<Esc>u')).toEqual(['aabc']);
  });

  it('undoes a whole macro run in one step', () => {
    expect(edit(['a', 'b', 'c', 'd'], 'qaddq2@au')).toEqual(['b', 'c', 'd']);
  });
});

describe('dot repeat', () => {
  it.each<[string | string[], string, [number, number], string[]]>([
    ['abcdef', 'x.', [0, 0], ['cdef']],
    ['abcdef', 'x..', [0, 0], ['def']],
    ['abcdefghij', '3x.', [0, 0], ['ghij']],
    ['abcdefghij', '2x3.', [0, 0], ['fghij']],
    ['abcdefghij', '2x3..', [0, 0], ['ij']],
    ['a b c d', 'dw.', [0, 0], ['c d']],
    ['a b c d e', 'd2w.', [0, 0], ['e']],
    ['a b c d e', 'dw2.', [0, 0], ['d e']],
    [['a', 'b', 'c'], 'dd.', [0, 0], ['c']],
    [['a', 'b', 'c', 'd', 'e'], '2dd.', [0, 0], ['e']],
    [['a', 'b', 'c'], 'A;<Esc>j.j.', [0, 0], ['a;', 'b;', 'c;']],
    [['a', 'b'], 'I- <Esc>j.', [0, 0], ['- a', '- b']],
    ['one two three', 'ciwX<Esc>w.w.', [0, 0], ['X X X']],
    ['one two three', 'cwNEW<Esc>w.', [0, 0], ['NEW NEW three']],
    ['one two three', 'cawX<Esc>.', [0, 0], ['Xthree']],
    ['a,b,c', 'f,r;;.', [0, 0], ['a;b;c']],
    ['abc', '~.', [0, 0], ['ABc']],
    ['abc', 'rxl.', [0, 0], ['xxc']],
    [['a', 'b', 'c'], '>>j.', [0, 0], ['  a', '  b', 'c']],
    [['a', 'b', 'c'], '>>..', [0, 0], ['      a', 'b', 'c']],
    [['a', 'b'], 'ox<Esc>.', [0, 0], ['a', 'x', 'x', 'b']],
    [['a', 'b'], 'Ox<Esc>j.', [0, 0], ['x', 'x', 'a', 'b']],
    ['ab', '3ix<Esc>.', [0, 0], ['xxxxxxab']],
    ['ab', '3ix<Esc>2.', [0, 0], ['xxxxxab']],
    [['a', 'b', 'c', 'd'], 'J.', [0, 0], ['a b c', 'd']],
    [['a', 'b'], 'yyp.', [0, 0], ['a', 'a', 'a', 'b']],
    ['a b a b', 'dfa.', [0, 0], [' b']],
    ['x1 y2 z3', 'dtyd.', [0, 0], ['y2 z3']],
    ['(a) (b)', 'di(f(.', [0, 1], ['() ()']],
    ['a.b.c', 'ct.X<Esc>f.l.', [0, 0], ['X.X.c']],
    ['one two', 'guiww.', [0, 0], ['one two']],
    ['one two', 'gUiww.', [0, 0], ['ONE TWO']],
    ['abcdef', 'vld.', [0, 0], ['ef']],
    [['a', 'b', 'c', 'd'], 'Vjd.', [0, 0], ['']],
    [['a', 'b', 'c'], 'V>j.', [0, 0], ['  a', '  b', 'c']],
    ['aaa bbb', 'd/b<CR>.', [0, 0], ['bb']],
    ['a b c d', 'dw:s/zz/y/e<CR>.', [0, 0], ['c d']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('does nothing without a previous change', () => {
    const r = run('abc', '.');
    expect(r.text).toBe('abc');
    expect(r.result.bell).toBe(true);
  });

  it('ignores yanks and motions', () => {
    expect(edit('a b c', 'xwyiw.')).toEqual(['  c']);
  });

  it('repeats as a single undo step', () => {
    expect(edit('one two', 'ciwX<Esc>w.u')).toEqual(['X two']);
  });

  it('only repeats what was typed after an arrow key', () => {
    expect(edit('abc', 'ia<Left>b<Esc>.')).toEqual(['bbaabc']);
  });
});
