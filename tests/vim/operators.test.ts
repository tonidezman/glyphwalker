import { describe, expect, it } from 'vitest';
import { edit, run } from './helpers';

describe('delete with word motions', () => {
  it.each<[string | string[], string, [number, number], string[]]>([
    ['hello world', 'dw', [0, 0], ['world']],
    ['hello world', 'dw', [0, 6], ['hello ']],
    ['hello world', 'dw', [0, 8], ['hello wo']],
    ['a b c d', 'd2w', [0, 0], ['c d']],
    ['a b c d', '2dw', [0, 0], ['c d']],
    ['a b c d e f', '2d2w', [0, 0], ['e f']],
    ['foo.bar baz', 'dw', [0, 0], ['.bar baz']],
    ['foo.bar baz', 'dW', [0, 0], ['baz']],
    ['hello world', 'de', [0, 0], [' world']],
    ['hello world', 'db', [0, 6], ['world']],
    ['hello world', 'db', [0, 8], ['hello rld']],
    ['hello world', 'dge', [0, 8], ['hellld']],
    ['hello world', 'd$', [0, 5], ['hello']],
    ['hello world', 'D', [0, 5], ['hello']],
    ['hello world', 'd0', [0, 6], ['world']],
    ['  hello world', 'd^', [0, 8], ['  world']],
    ['hello world', 'dl', [0, 0], ['ello world']],
    ['hello world', 'dh', [0, 5], ['hell world']],
    ['hello world', 'd3l', [0, 0], ['lo world']],
    ['hello world', 'dl', [0, 10], ['hello worl']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('dw on the last word of a line does not join lines', () => {
    expect(edit(['a foo', 'bar'], 'dw', [0, 2])).toEqual(['a ', 'bar']);
    expect(edit(['a foo', '  bar'], 'dw', [0, 2])).toEqual(['a ', '  bar']);
    expect(edit(['foo   ', 'bar'], 'dw')).toEqual(['', 'bar']);
    expect(edit(['a foo', '', 'bar'], 'dw', [0, 2])).toEqual(['a ', '', 'bar']);
  });

  it('dw with a count crosses lines', () => {
    expect(edit(['a b', '  c d', 'e'], 'd2w', [0, 2])).toEqual(['a d', 'e']);
    expect(edit(['a foo', '', 'bar'], 'd2w', [0, 2])).toEqual(['a ', 'bar']);
  });

  it('dw on the last character of the buffer deletes it', () => {
    expect(edit('abc', 'dw', [0, 2])).toEqual(['ab']);
  });

  it('leaves the cursor at the start of the deleted text', () => {
    expect(run('hello world', 'dw', [0, 6]).cursor).toEqual([0, 5]);
    expect(run('hello world foo', 'dw', [0, 6]).cursor).toEqual([0, 6]);
    expect(run('hello world', 'db', [0, 6]).cursor).toEqual([0, 0]);
  });

  it('an operator with a failed motion does nothing', () => {
    const r = run('hello', 'dfz');
    expect(r.text).toBe('hello');
    expect(r.result.bell).toBe(true);
    expect(run('hello', 'dj').text).toBe('hello');
    expect(run('hello', 'dj').result.bell).toBe(true);
    expect(run('hello', 'db').result.bell).toBe(true);
  });
});

describe('change', () => {
  it.each<[string | string[], string, [number, number], string[]]>([
    ['hello world', 'cwX<Esc>', [0, 0], ['X world']],
    ['hello world', 'ceX<Esc>', [0, 0], ['X world']],
    ['hello world', 'cwX<Esc>', [0, 2], ['heX world']],
    ['a   b', 'cw!<Esc>', [0, 1], ['a!b']],
    ['a b c', 'c2wX<Esc>', [0, 0], ['X c']],
    ['x y', 'cwlong<Esc>', [0, 0], ['long y']],
    ['foo.bar baz', 'cWX<Esc>', [0, 0], ['X baz']],
    ['hello world', 'c$X<Esc>', [0, 6], ['hello X']],
    ['hello world', 'CX<Esc>', [0, 6], ['hello X']],
    ['hello world', 'sX<Esc>', [0, 0], ['Xello world']],
    ['hello world', '3sX<Esc>', [0, 0], ['Xlo world']],
    [['  one', 'two'], 'ccX<Esc>', [0, 3], ['X', 'two']],
    [['one', 'two', 'three'], '2ccX<Esc>', [0, 0], ['X', 'three']],
    [['one', 'two'], 'SX<Esc>', [1, 1], ['one', 'X']],
    ['hello world', 'cfoX<Esc>', [0, 0], ['X world']],
    ['hello world', 'ctoX<Esc>', [0, 0], ['Xo world']],
    [['a', 'b', 'c'], 'cjX<Esc>', [0, 0], ['X', 'c']],
    ['', 'cwX<Esc>', [0, 0], ['X']],
    ['hello', 'ch!<Esc>', [0, 0], ['!hello']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('ends in insert mode until <Esc>', () => {
    expect(run('hello', 'cw').mode).toBe('insert');
    expect(run('hello', 'cwx<Esc>').mode).toBe('normal');
  });
});

describe('linewise operators', () => {
  const T = ['one', 'two', 'three', 'four'];

  it.each<[string, [number, number], string[]]>([
    ['dd', [1, 1], ['one', 'three', 'four']],
    ['2dd', [0, 0], ['three', 'four']],
    ['d2d', [0, 0], ['three', 'four']],
    ['9dd', [1, 0], ['one']],
    ['dj', [0, 0], ['three', 'four']],
    ['dk', [1, 0], ['three', 'four']],
    ['d2j', [1, 0], ['one']],
    ['dG', [1, 0], ['one']],
    ['dgg', [2, 0], ['four']],
    ['d2G', [3, 0], ['one']],
    ['ggdG', [2, 0], ['']],
    ['d_', [1, 0], ['one', 'three', 'four']],
    ['d+', [1, 0], ['one', 'four']],
    ['d-', [1, 0], ['three', 'four']],
  ])('%s at %j', (keys, at, expected) => {
    expect(edit(T, keys, at)).toEqual(expected);
  });

  it('a count on the last line fails like in Vim', () => {
    const r = run(T, '2dd', [3, 0]);
    expect(r.lines).toEqual(T);
    expect(r.result.bell).toBe(true);
  });

  it('puts the cursor on the first non-blank after dd', () => {
    expect(run(['a', '  b', '  c'], 'dd', [1, 2]).cursor).toEqual([1, 2]);
    expect(run(['a', '  b'], 'dd', [1, 2]).cursor).toEqual([0, 0]);
  });

  it('d} is linewise from the start of a line and charwise from the middle', () => {
    expect(edit(['a', 'b', '', 'c'], 'd}')).toEqual(['', 'c']);
    expect(edit(['abc def', 'x', '', 'c'], 'd}', [0, 4])).toEqual(['abc ', '', 'c']);
    expect(edit(['a', '', 'b', 'c'], 'd}', [2, 0])).toEqual(['a', '']);
    expect(edit(['a', '', 'b', 'c'], 'd{', [3, 0])).toEqual(['a', 'c']);
  });

  it('forced motions: dv / dV', () => {
    const F = ['abc def', 'ghi jkl', '  mno'];
    expect(edit(F, 'dve', [1, 2])).toEqual(['abc def', 'ghl', '  mno']);
    expect(edit(F, 'dvw', [1, 2])).toEqual(['abc def', 'ghkl', '  mno']);
    expect(edit(F, 'dVw', [1, 2])).toEqual(['abc def', '  mno']);
    expect(edit(F, 'dvj', [1, 2])).toEqual(['abc def', 'ghmno']);
  });

  it('shifts by two spaces', () => {
    expect(edit(['a', 'b', 'c'], '>>')).toEqual(['  a', 'b', 'c']);
    expect(edit(['a', 'b', 'c'], '2>>')).toEqual(['  a', '  b', 'c']);
    expect(edit(['a', 'b', 'c'], '>j')).toEqual(['  a', '  b', 'c']);
    expect(edit(['    a', ' b'], '<<')).toEqual(['  a', ' b']);
    expect(edit(['    a', ' b'], 'j<<')).toEqual(['    a', 'b']);
    expect(edit(['a', '', 'b'], '>G')).toEqual(['  a', '', '  b']);
    expect(edit(['a', 'b', '', 'c'], '>ip')).toEqual(['  a', '  b', '', 'c']);
    expect(run(['a', 'b'], '>>').cursor).toEqual([0, 2]);
  });

  it('honours the shiftwidth option', async () => {
    const { Vim } = await import('../../src/vim');
    const v = new Vim({ text: 'a', shiftwidth: 4 });
    v.feedKeys('>>');
    expect(v.getText()).toBe('    a');
  });
});

describe('search as an operator motion', () => {
  it('deletes up to the match', () => {
    expect(edit('hello world', 'd/wor<CR>')).toEqual(['world']);
    expect(edit('hello world', 'd?l<CR>', [0, 6])).toEqual(['helworld']);
    expect(edit('one two one', 'c/one<CR>X<Esc>')).toEqual(['Xone']);
    expect(edit('a b a b', '/b<CR>dn')).toEqual(['a b']);
  });

  it('is cancelled by <Esc>', () => {
    const r = run('hello world', 'd/wor<Esc>');
    expect(r.text).toBe('hello world');
    expect(r.mode).toBe('normal');
  });

  it('becomes linewise when it runs from column 0 to column 0', () => {
    expect(edit(['a', 'b', 'target', 'c'], 'd/target<CR>')).toEqual(['target', 'c']);
  });
});

describe('simple edit commands', () => {
  it.each<[string | string[], string, [number, number], string[]]>([
    ['hello', 'x', [0, 0], ['ello']],
    ['hello', '3x', [0, 0], ['lo']],
    ['hello', '9x', [0, 2], ['he']],
    ['hello', 'X', [0, 2], ['hllo']],
    ['hello', '2X', [0, 3], ['hlo']],
    ['hello', '<Del>', [0, 0], ['ello']],
    ['hello', 'rX', [0, 1], ['hXllo']],
    ['hello', '3rX', [0, 1], ['hXXXo']],
    ['hello world', 'r<CR>', [0, 5], ['hello', 'world']],
    ['hello', '~', [0, 0], ['Hello']],
    ['hello', '3~', [0, 0], ['HELlo']],
    ['Hello World', '20~', [0, 0], ['hELLO wORLD']],
    ['hello', 'xp', [0, 0], ['ehllo']],
    [['a', 'b'], 'ddp', [0, 0], ['b', 'a']],
    [['a', 'b'], 'yyp', [0, 0], ['a', 'a', 'b']],
    [['a', 'b'], 'yyP', [1, 0], ['a', 'b', 'b']],
    [['a', 'b'], 'Yjp', [0, 0], ['a', 'b', 'a']],
    [['a', 'b'], 'yy3p', [0, 0], ['a', 'a', 'a', 'a', 'b']],
    ['ab cd', 'yiwwP', [0, 0], ['ab abcd']],
    ['ab cd', 'yiw$p', [0, 0], ['ab cdab']],
    ['ab', 'yl3p', [0, 0], ['aaaab']],
    ['one two three', 'dwwP', [0, 0], ['two one three']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('r fails when the count exceeds the line', () => {
    const r = run('hello', '9rX');
    expect(r.text).toBe('hello');
    expect(r.result.bell).toBe(true);
  });

  it('~ advances the cursor', () => {
    expect(run('hello', '~').cursor).toEqual([0, 1]);
    expect(run('hello', '9~').cursor).toEqual([0, 4]);
  });

  it('x on an empty line is a silent no-op', () => {
    const r = run(['', 'a'], 'x');
    expect(r.lines).toEqual(['', 'a']);
    expect(r.result.bell).toBe(false);
  });

  it('places the cursor like Vim after a put', () => {
    expect(run('hello', 'yiwP').cursor).toEqual([0, 4]);
    expect(run('hello', 'yiwp').cursor).toEqual([0, 5]);
    expect(run(['  a', 'b'], 'yyjp').cursor).toEqual([2, 2]);
    expect(run(['  a', 'b'], 'yyjP').cursor).toEqual([1, 2]);
    expect(run(['ab', 'cd'], 'vjyP').cursor).toEqual([0, 0]);
    expect(run('hello', 'yiwgp').cursor).toEqual([0, 6]);
  });

  it('p with nothing yanked fails', () => {
    const r = run('a', 'p');
    expect(r.result.bell).toBe(true);
    expect(r.vim.message).toContain('E353');
  });
});

describe('join', () => {
  it.each<[string[], string, [number, number], string[]]>([
    [['a', 'b'], 'J', [0, 0], ['a b']],
    [['a', '   b'], 'J', [0, 0], ['a b']],
    [['a ', 'b'], 'J', [0, 0], ['a b']],
    [['a', ')'], 'J', [0, 0], ['a)']],
    [['a', ''], 'J', [0, 0], ['a']],
    [['', 'b'], 'J', [0, 0], ['b']],
    [['a', 'b', 'c'], '3J', [0, 0], ['a b c']],
    [['a', 'b', 'c'], 'JJ', [0, 0], ['a b c']],
    [['a', 'b', 'c'], '9J', [0, 0], ['a b c']],
    [['a', '  b'], 'gJ', [0, 0], ['a  b']],
    [['a', 'b', 'c'], '3gJ', [0, 0], ['abc']],
    [['word5 ', '   ', 'word6'], '3J', [0, 0], ['word5  word6']],
  ])('%j %s', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('leaves the cursor at the join point', () => {
    expect(run(['abc', 'def'], 'J').cursor).toEqual([0, 3]);
    expect(run(['abc', 'def'], 'gJ').cursor).toEqual([0, 3]);
    expect(run(['a', 'b', 'c'], '3J').cursor).toEqual([0, 3]);
  });

  it('fails on the last line', () => {
    const r = run(['a', 'b'], 'J', [1, 0]);
    expect(r.lines).toEqual(['a', 'b']);
    expect(r.result.bell).toBe(true);
  });
});

describe('case operators', () => {
  it.each<[string | string[], string, [number, number], string[]]>([
    ['hello world', 'g~w', [0, 0], ['HELLO world']],
    ['hello world', 'gUiw', [0, 7], ['hello WORLD']],
    ['Hello World', 'guu', [0, 3], ['hello world']],
    ['Hello World', 'gUU', [0, 3], ['HELLO WORLD']],
    ['Hello World', 'g~~', [0, 3], ['hELLO wORLD']],
    ['Hello World', 'gu$', [0, 0], ['hello world']],
    [['ab', 'cd', 'ef'], 'gUj', [0, 0], ['AB', 'CD', 'ef']],
    ['hello', 'g??', [0, 0], ['uryyb']],
    ['say "hi"', 'gUi"', [0, 0], ['say "HI"']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('leaves the cursor at the start of the changed text', () => {
    expect(run('hello world', 'gUiw', [0, 8]).cursor).toEqual([0, 6]);
    expect(run('Hello World', 'g~~', [0, 3]).cursor).toEqual([0, 0]);
  });
});

describe('increment and decrement', () => {
  it.each<[string, string, [number, number], string]>([
    ['x 7', '<C-a>', [0, 0], 'x 8'],
    ['x 7', '5<C-a>', [0, 0], 'x 12'],
    ['x 7', '<C-x>', [0, 0], 'x 6'],
    ['x 7', '10<C-x>', [0, 0], 'x -3'],
    ['-5', '<C-a>', [0, 1], '-4'],
    ['-1', '<C-a>', [0, 0], '0'],
    ['0', '<C-x>', [0, 0], '-1'],
    ['x-1', '<C-a>', [0, 0], 'x0'],
    ['007', '<C-a>', [0, 0], '008'],
    ['009', '<C-a>', [0, 0], '010'],
    ['9', '<C-a>', [0, 0], '10'],
    ['a1 b2', '<C-a>', [0, 2], 'a1 b3'],
    ['a12b', '<C-a>', [0, 2], 'a13b'],
    ['0x0f', '<C-a>', [0, 0], '0x10'],
    ['0xFF', '<C-a>', [0, 3], '0x100'],
    ['0b101', '<C-a>', [0, 0], '0b110'],
    ['v1.9', '<C-a>', [0, 0], 'v2.9'],
    ['x 7', '<C-a>.', [0, 0], 'x 9'],
    ['x 7', '3<C-a>.', [0, 0], 'x 13'],
  ])('%j %s at %j -> %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual([expected]);
  });

  it('puts the cursor on the last digit', () => {
    expect(run('x 99 y', '<C-a>').cursor).toEqual([0, 4]);
  });

  it('fails when the line has no number', () => {
    const r = run('abc', '<C-a>');
    expect(r.text).toBe('abc');
    expect(r.result.bell).toBe(true);
  });
});
