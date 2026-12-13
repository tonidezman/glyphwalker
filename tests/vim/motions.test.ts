import { describe, expect, it } from 'vitest';
import { type VimRow, expectLikeVim, move, run } from './helpers';

const A = ['hello world foo', '  indented line here', '', 'last (one) [two] {three}', 'end.'];

describe('character and line motions', () => {
  it.each<[string, [number, number], [number, number]]>([
    ['l', [0, 0], [0, 1]],
    ['3l', [0, 0], [0, 3]],
    ['99l', [0, 0], [0, 14]],
    ['h', [0, 5], [0, 4]],
    ['9h', [0, 5], [0, 0]],
    ['j', [0, 3], [1, 3]],
    ['k', [1, 3], [0, 3]],
    ['3j', [0, 0], [3, 0]],
    ['99j', [0, 0], [4, 0]],
    ['<Right>', [0, 0], [0, 1]],
    ['<Left>', [0, 1], [0, 0]],
    ['<Down>', [0, 0], [1, 0]],
    ['<Up>', [1, 0], [0, 0]],
    ['0', [1, 9], [1, 0]],
    ['^', [1, 9], [1, 2]],
    ['$', [1, 3], [1, 19]],
    ['<Home>', [1, 9], [1, 0]],
    ['<End>', [1, 3], [1, 19]],
    ['5|', [0, 0], [0, 4]],
    ['+', [0, 5], [1, 2]],
    ['<CR>', [0, 5], [1, 2]],
    ['-', [1, 5], [0, 0]],
    ['2$', [0, 0], [1, 19]],
  ])('%s from %j lands on %j', (keys, from, to) => {
    expect(move(A, keys, from)).toEqual(to);
  });

  it('rings the bell when it cannot move at all', () => {
    expect(run(A, 'h').result.bell).toBe(true);
    expect(run(A, 'k').result.bell).toBe(true);
    expect(run(A, 'j', [4, 0]).result.bell).toBe(true);
    expect(run(A, 'l', [0, 14]).result.bell).toBe(true);
    expect(run(A, 'l').result.bell).toBe(false);
  });

  it('keeps the desired column across short lines', () => {
    expect(move(A, 'jjj', [0, 14])).toEqual([3, 14]);
    expect(move(A, 'jj', [1, 19])).toEqual([3, 19]);
  });

  it('$ sticks to the end of line for later j/k', () => {
    expect(move(A, '$j')).toEqual([1, 19]);
    expect(move(A, '$jjj')).toEqual([3, 23]);
    expect(move(A, '$jk')).toEqual([0, 14]);
  });

  it('never rests past the last character in normal mode', () => {
    expect(move(['abc', '', 'x'], 'j$')).toEqual([1, 0]);
    expect(move(['abc'], '$')).toEqual([0, 2]);
  });

  it('<Space> and <BS> wrap across lines', () => {
    expect(move(A, ' ', [0, 14])).toEqual([1, 0]);
    expect(move(A, '<BS>', [1, 0])).toEqual([0, 14]);
    expect(move(A, '3 ', [0, 13])).toEqual([1, 1]);
  });

  it('g_ goes to the last non-blank', () => {
    expect(move(['trailing   '], 'g_')).toEqual([0, 7]);
  });

  it('treats a tab as eight columns for vertical movement', () => {
    expect(move(['abcdefghij', '\tx'], 'j', [0, 8])).toEqual([1, 1]);
    expect(move(['abcdefghij', '\tx'], 'j', [0, 3])).toEqual([1, 0]);
  });
});

describe('word motions', () => {
  it.each<[string, [number, number], [number, number]]>([
    ['w', [0, 0], [0, 6]],
    ['2w', [0, 0], [0, 12]],
    ['3w', [0, 0], [1, 2]],
    ['w', [0, 12], [1, 2]],
    ['w', [1, 16], [2, 0]],
    ['w', [2, 0], [3, 0]],
    ['w', [3, 0], [3, 5]],
    ['w', [3, 5], [3, 6]],
    ['W', [3, 0], [3, 5]],
    ['W', [3, 5], [3, 11]],
    ['w', [4, 0], [4, 3]],
    ['b', [0, 6], [0, 0]],
    ['b', [0, 8], [0, 6]],
    ['b', [1, 2], [0, 12]],
    ['2b', [0, 12], [0, 0]],
    ['b', [3, 0], [2, 0]],
    ['B', [3, 9], [3, 5]],
    ['e', [0, 0], [0, 4]],
    ['e', [0, 4], [0, 10]],
    ['2e', [0, 0], [0, 10]],
    ['e', [0, 14], [1, 9]],
    ['E', [3, 5], [3, 9]],
    ['ge', [0, 6], [0, 4]],
    ['ge', [1, 2], [0, 14]],
    ['gE', [3, 11], [3, 9]],
  ])('%s from %j lands on %j', (keys, from, to) => {
    expect(move(A, keys, from)).toEqual(to);
  });

  it('w treats punctuation as its own word, W does not', () => {
    expect(move(['a.b-c_d  e,f'], 'w')).toEqual([0, 1]);
    expect(move(['a.b-c_d  e,f'], 'ww')).toEqual([0, 2]);
    expect(move(['a.b-c_d  e,f'], 'W')).toEqual([0, 9]);
  });

  it('fails at the edges of the buffer', () => {
    expect(run(A, 'w', [4, 3]).result.bell).toBe(true);
    expect(move(A, 'w', [4, 3])).toEqual([4, 3]);
    expect(run(A, 'b').result.bell).toBe(true);
    expect(run(A, 'e', [4, 3]).result.bell).toBe(true);
  });

  it('a count larger than the words left goes as far as possible', () => {
    expect(move(['a b'], '5w')).toEqual([0, 2]);
    expect(run(['a b'], '5w').result.bell).toBe(true);
  });
});

describe('find motions', () => {
  it.each<[string, [number, number], [number, number]]>([
    ['fo', [0, 0], [0, 4]],
    ['2fo', [0, 0], [0, 7]],
    ['fo;', [0, 0], [0, 7]],
    ['fo;;', [0, 0], [0, 13]],
    ['fo;,', [0, 0], [0, 4]],
    ['to', [0, 0], [0, 3]],
    ['to;', [0, 0], [0, 6]],
    ['to;;', [0, 0], [0, 12]],
    ['Fo', [0, 14], [0, 13]],
    ['Fo;', [0, 14], [0, 7]],
    ['To', [0, 12], [0, 8]],
    ['To;', [0, 12], [0, 5]],
    ['fw,', [0, 0], [0, 6]],
    ['$Fo,', [0, 0], [0, 14]],
    ['3fo', [0, 0], [0, 13]],
  ])('%s from %j lands on %j', (keys, from, to) => {
    expect(move(A, keys, from)).toEqual(to);
  });

  it('rings the bell when the character is missing', () => {
    const r = run(A, 'fz');
    expect(r.result.bell).toBe(true);
    expect(r.cursor).toEqual([0, 0]);
    expect(run(A, '9fo').result.bell).toBe(true);
    expect(run(A, ';').result.bell).toBe(true);
  });

  it('does not search past the current line', () => {
    expect(run(A, 'fi').result.bell).toBe(true);
  });
});

describe('jumps', () => {
  it.each<[string, [number, number], [number, number]]>([
    ['G', [0, 3], [4, 0]],
    ['gg', [4, 3], [0, 0]],
    ['2G', [0, 0], [1, 2]],
    ['2gg', [4, 0], [1, 2]],
    ['99G', [0, 0], [4, 0]],
    ['H', [3, 3], [0, 0]],
    ['L', [0, 3], [4, 0]],
    ['M', [0, 3], [2, 0]],
    ['%', [3, 5], [3, 9]],
    ['%', [3, 9], [3, 5]],
    ['%', [3, 0], [3, 9]],
    ['%', [3, 11], [3, 15]],
    ['%', [3, 17], [3, 23]],
  ])('%s from %j lands on %j', (keys, from, to) => {
    expect(move(A, keys, from)).toEqual(to);
  });

  it('% handles nesting and multiple lines', () => {
    expect(move(['foo(bar(baz))'], '%', [0, 3])).toEqual([0, 12]);
    expect(move(['foo(bar(baz))'], '%', [0, 7])).toEqual([0, 11]);
    expect(move(['foo(bar(baz))'], '%', [0, 12])).toEqual([0, 3]);
    expect(move(['if (x) {', '  y;', '}'], '%', [0, 7])).toEqual([2, 0]);
    expect(move(['if (x) {', '  y;', '}'], '%', [2, 0])).toEqual([0, 7]);
    expect(run(['no brackets'], '%').result.bell).toBe(true);
  });

  it('{ and } move by paragraph', () => {
    const P = ['a', 'b', '', 'c', 'd', '', 'e'];
    expect(move(P, '}')).toEqual([2, 0]);
    expect(move(P, '}}')).toEqual([5, 0]);
    expect(move(P, '}}}')).toEqual([6, 0]);
    expect(move(P, '2}')).toEqual([5, 0]);
    expect(move(P, '{', [6, 0])).toEqual([5, 0]);
    expect(move(P, '{{', [6, 0])).toEqual([2, 0]);
    expect(move(P, '{{{', [6, 0])).toEqual([0, 0]);
    expect(move(['ab', 'cde'], '}')).toEqual([1, 2]);
  });

  it('marks', () => {
    expect(move(A, 'majmb`a', [0, 4])).toEqual([0, 4]);
    expect(move(A, "majj'a", [1, 6])).toEqual([1, 2]);
    expect(move(A, 'majmb`b', [0, 4])).toEqual([1, 4]);
    expect(run(A, '`z').result.bell).toBe(true);
    expect(move(A, 'G``', [0, 4])).toEqual([0, 4]);
    expect(move(A, "G''", [1, 6])).toEqual([1, 2]);
    expect(move(A, 'G````', [0, 4])).toEqual([4, 0]);
  });
});

describe('search', () => {
  it.each<[string, [number, number], [number, number]]>([
    ['/o<CR>', [0, 0], [0, 4]],
    ['/o<CR>n', [0, 0], [0, 7]],
    ['/o<CR>nn', [0, 0], [0, 13]],
    ['/o<CR>N', [0, 0], [3, 14]],
    ['/o<CR>nN', [0, 0], [0, 4]],
    ['3/o<CR>', [0, 0], [0, 13]],
    ['/o<CR>2n', [0, 0], [0, 13]],
    ['?o<CR>', [0, 0], [3, 14]],
    ['?o<CR>n', [0, 0], [3, 6]],
    ['?o<CR>N', [0, 0], [0, 4]],
    ['/line<CR>', [0, 0], [1, 11]],
    ['/end<CR>', [4, 0], [4, 0]],
    ['/^\\s*\\w<CR>', [0, 0], [1, 0]],
    ['/e$<CR>', [0, 0], [1, 19]],
    ['/l\\+<CR>', [0, 0], [0, 2]],
    ['/(one)<CR>', [0, 0], [3, 5]],
    ['/\\<in<CR>', [0, 0], [1, 2]],
    ['/WORLD\\c<CR>', [0, 0], [0, 6]],
    ['/foo\\|line<CR>', [0, 0], [0, 12]],
    ['/\\v(one|two)<CR>', [0, 0], [3, 6]],
    ['/[[]<CR>', [0, 0], [3, 11]],
    ['/o<CR>/<CR>', [0, 0], [0, 7]],
  ])('%s from %j lands on %j', (keys, from, to) => {
    expect(move(A, keys, from)).toEqual(to);
  });

  it('reports a missing pattern', () => {
    const r = run(A, '/zzz<CR>');
    expect(r.result.bell).toBe(true);
    expect(r.vim.message).toBe('E486: Pattern not found: zzz');
    expect(r.cursor).toEqual([0, 0]);
    expect(run(A, 'n').result.bell).toBe(true);
  });

  it('shows the command line while typing and can be cancelled', () => {
    const r = run(A, '/wor');
    expect(r.mode).toBe('cmdline');
    expect(r.vim.cmdline).toBe('/wor');
    expect(run(A, '/wor<Esc>').mode).toBe('normal');
    expect(run(A, '/wor<Esc>').cursor).toEqual([0, 0]);
    expect(run(A, '/w<BS><BS>').mode).toBe('normal');
  });

  it('* and # search for the word under the cursor', () => {
    const T = ['foo bar foo', 'food foo'];
    expect(move(T, '*')).toEqual([0, 8]);
    expect(move(T, '**')).toEqual([1, 5]);
    expect(move(T, '***')).toEqual([0, 0]);
    expect(move(T, '#')).toEqual([1, 5]);
    expect(move(T, '*', [0, 9])).toEqual([1, 5]);
    expect(move(T, '*N')).toEqual([0, 0]);
    expect(run(T, '*').vim.searchPattern).toBe('\\<foo\\>');
  });

  it('exposes the search pattern and matches for highlighting', () => {
    const r = run(['a1 b22', 'c333'], '/\\d\\+<CR>');
    expect(r.vim.searchPattern).toBe('\\d\\+');
    expect(r.vim.searchMatches()).toEqual([
      { row: 0, col: 1, length: 1 },
      { row: 0, col: 4, length: 2 },
      { row: 1, col: 1, length: 3 },
    ]);
    r.vim.feedKeys(':noh<CR>');
    expect(r.vim.searchPattern).toBeNull();
    expect(r.vim.searchMatches()).toEqual([]);
    r.vim.feed('n');
    expect(r.vim.searchPattern).toBe('\\d\\+');
  });

  it('treats regex-looking characters literally, as Vim magic mode does', () => {
    expect(move(['a+b (c) {d}'], '/+<CR>')).toEqual([0, 1]);
    expect(move(['a+b (c) {d}'], '/(c)<CR>')).toEqual([0, 4]);
    expect(move(['a+b (c) {d}'], '/{d<CR>')).toEqual([0, 8]);
    expect(move(['a.b axb'], 'l/a.b<CR>')).toEqual([0, 4]);
    expect(move(['axb a.b'], '/a\\.b<CR>')).toEqual([0, 4]);
  });
});

// Recorded from Vim 9.1 (vim -u DEFAULTS, sw=2 et). gj / gk move like j / k (nothing wraps here) but
// are charwise motions: exclusive under an operator, inclusive after "$"; a count that runs out of
// lines leaves the cursor on the last line reached, rings, and cancels an operator.
const SCREEN_LINE_MOTIONS: VimRow[] = [
    [['abc def','ghi jkl','mno'], 'dgj', [0,2], ['abi jkl','mno'], [0,2]],
    [['abc def','ghi jkl','mno'], 'cgkX<Esc>', [1,2], ['abXi jkl','mno'], [0,2]],
    [['abc def','ghi jkl','mno'], '$dgj', [0,0], ['abc de','mno'], [0,5]],
    [['abc def','ghi jkl','mno'], 'j$dgk', [0,0], ['abc de','mno'], [0,5]],
    [['a','b','c'], 'd5gj', [0,0], ['a','b','c'], [2,0]],
    [['a','b','c'], '5gjx', [0,0], ['a','b',''], [2,0]],
    [['abc def','ghi jkl','mno'], 'ygjP', [0,2], ['abc def','ghc def','ghi jkl','mno'], [0,2]],
    [['abc def','ghi jkl','mno'], 'dgk', [1,5], ['abc dkl','mno'], [0,5]],
    [['abcdef','gh','mno'], 'dgj', [0,5], ['abcdeh','mno'], [0,5]],
    [['abc def','ghi jkl','mno'], 'd2gj', [0,2], 'abo', [0,2]],
    [['abc def','ghi jkl','mno'], 'dgj', [2,1], ['abc def','ghi jkl','mno'], [2,1]],
    [['abc def','ghi jkl','mno'], 'dgj', [0,0], ['ghi jkl','mno'], [0,0]],
    [['  abc','  def'], 'dgj', [0,1], '  def', [0,1]],
    [['abc','def'], 'vgjd', [0,1], 'af', [0,1]],
    [['abc','defgh'], 'dgj', [0,2], 'abfgh', [0,2]],
    [['abc def','ghi jkl','mno'], 'dgj.', [0,2], 'abo', [0,2]],
];

describe('gj and gk under an operator', () => {
  it.each<VimRow>(SCREEN_LINE_MOTIONS)('%j %s', (...row) => expectLikeVim(row));
});
