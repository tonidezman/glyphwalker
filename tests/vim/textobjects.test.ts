import { describe, expect, it } from 'vitest';
import { type VimRow, edit, expectLikeVim, run } from './helpers';

describe('word objects', () => {
  it.each<[string | string[], string, [number, number], string[]]>([
    ['foo bar baz', 'diw', [0, 5], ['foo  baz']],
    ['foo bar baz', 'daw', [0, 5], ['foo baz']],
    ['foo bar baz', 'daw', [0, 0], ['bar baz']],
    ['foo bar baz', 'daw', [0, 9], ['foo bar']],
    ['foo bar baz', 'diw', [0, 3], ['foobar baz']],
    ['a   b', 'diw', [0, 2], ['ab']],
    ['a   b', 'daw', [0, 2], ['a']],
    ['foo bar baz', 'ciwX<Esc>', [0, 5], ['foo X baz']],
    ['foo bar baz', 'cawX<Esc>', [0, 5], ['foo Xbaz']],
    ['foo.bar baz', 'diw', [0, 0], ['.bar baz']],
    ['foo.bar baz', 'diW', [0, 0], [' baz']],
    ['foo.bar baz', 'daW', [0, 0], ['baz']],
    ['a b c d', 'd2aw', [0, 0], ['c d']],
    ['a b c d', 'd3iw', [0, 0], [' c d']],
    ['hello world foo', 'd2iw', [0, 0], ['world foo']],
    ['  foo', 'daw', [0, 3], ['  ']],
    ['', 'diw', [0, 0], ['']],
    ['x', 'ciwyes<Esc>', [0, 0], ['yes']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('aw with a count crosses lines like Vim', () => {
    expect(edit(['a b', '  c d', 'e'], 'd2aw', [0, 2])).toEqual(['a d', 'e']);
    expect(edit(['a b', '  c d', 'e'], 'd2iw', [0, 2])).toEqual(['a c d', 'e']);
  });

  it('yanks without moving text', () => {
    const r = run('foo bar baz', 'yiw', [0, 5]);
    expect(r.text).toBe('foo bar baz');
    expect(r.vim.register()).toEqual({ text: 'bar', linewise: false });
    expect(r.cursor).toEqual([0, 4]);
    expect(run('foo bar baz', 'yaw', [0, 5]).vim.register()?.text).toBe('bar ');
  });
});

describe('quote objects', () => {
  const Q = 'say "hi there" and \'bye\' now';

  it.each<[string, string, [number, number], string]>([
    [Q, 'di"', [0, 6], 'say "" and \'bye\' now'],
    [Q, 'da"', [0, 6], 'say and \'bye\' now'],
    [Q, 'ci"X<Esc>', [0, 6], 'say "X" and \'bye\' now'],
    [Q, 'ci"X<Esc>', [0, 0], 'say "X" and \'bye\' now'],
    [Q, 'di"', [0, 4], 'say "" and \'bye\' now'],
    [Q, 'di"', [0, 13], 'say "" and \'bye\' now'],
    [Q, "di'", [0, 21], 'say "hi there" and \'\' now'],
    [Q, "ci'X<Esc>", [0, 0], 'say "hi there" and \'X\' now'],
    [Q, "da'", [0, 21], 'say "hi there" and now'],
    [Q, 'd2i"', [0, 6], 'say  and \'bye\' now'],
    ['x = "a\\"b" + 1', 'di"', [0, 6], 'x = "" + 1'],
    ['a `code` b', 'di`', [0, 4], 'a `` b'],
    ['say "" x', 'ci"X<Esc>', [0, 0], 'say "X" x'],
    ['x "a" "b"', 'da"', [0, 7], 'x "a"'],
  ])('%j %s at %j -> %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual([expected]);
  });

  it('fails when the line has no such quote', () => {
    const r = run('no quotes', 'di"');
    expect(r.text).toBe('no quotes');
    expect(r.result.bell).toBe(true);
    expect(run('one " only', 'di"').result.bell).toBe(true);
  });
});

describe('bracket objects', () => {
  const N = 'foo(bar(baz), q)';

  it.each<[string | string[], string, [number, number], string[]]>([
    [N, 'di(', [0, 9], ['foo(bar(), q)']],
    [N, 'da(', [0, 9], ['foo(bar, q)']],
    [N, 'dib', [0, 9], ['foo(bar(), q)']],
    [N, 'dab', [0, 9], ['foo(bar, q)']],
    [N, 'di)', [0, 9], ['foo(bar(), q)']],
    [N, '2di(', [0, 9], ['foo()']],
    [N, 'd2a(', [0, 9], ['foo']],
    [N, 'di(', [0, 5], ['foo()']],
    [N, 'di(', [0, 7], ['foo(bar(), q)']],
    [N, 'di(', [0, 11], ['foo(bar(), q)']],
    [N, 'di(', [0, 3], ['foo()']],
    [N, 'ci(X<Esc>', [0, 14], ['foo(X)']],
    ['x = foo(bar)', 'ci(X<Esc>', [0, 0], ['x = foo(X)']],
    ['a[1, 2]', 'di[', [0, 3], ['a[]']],
    ['a[1, 2]', 'da]', [0, 3], ['a']],
    ['f {a: 1}', 'di{', [0, 4], ['f {}']],
    ['f {a: 1}', 'daB', [0, 4], ['f ']],
    ['f {a: 1}', 'ciBX<Esc>', [0, 4], ['f {X}']],
    ['v<int, str>', 'di<', [0, 4], ['v<>']],
    ['v<int, str>', 'da>', [0, 4], ['v']],
    ['f()', 'ci(X<Esc>', [0, 1], ['f(X)']],
    ['f()', 'di(', [0, 1], ['f()']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('works across lines and goes linewise for a braced block', () => {
    const B = ['if (x) {', '  a;', '  b;', '}'];
    expect(edit(B, 'di{', [1, 2])).toEqual(['if (x) {', '}']);
    expect(edit(B, 'ci{X<Esc>', [2, 3])).toEqual(['if (x) {', 'X', '}']);
    expect(edit(B, 'da{', [1, 2])).toEqual(['if (x) ']);
    expect(edit(B, 'yi{P', [1, 2])).toEqual(['if (x) {', '  a;', '  b;', '  a;', '  b;', '}']);
    expect(edit(['f(a,', '  b)'], 'di(', [1, 2])).toEqual(['f()']);
  });

  it('fails without an enclosing or following block', () => {
    const r = run('plain text', 'di(');
    expect(r.text).toBe('plain text');
    expect(r.result.bell).toBe(true);
    expect(run('f(a)', '2di(', [0, 2]).result.bell).toBe(true);
  });
});

describe('paragraph objects', () => {
  const P = ['a1', 'a2', '', 'b1', 'b2', '', '', 'c1'];

  it.each<[string, [number, number], string[]]>([
    ['dip', [0, 0], ['', 'b1', 'b2', '', '', 'c1']],
    ['dap', [1, 1], ['b1', 'b2', '', '', 'c1']],
    ['dap', [3, 0], ['a1', 'a2', '', 'c1']],
    ['dip', [2, 0], ['a1', 'a2', 'b1', 'b2', '', '', 'c1']],
    ['dip', [5, 0], ['a1', 'a2', '', 'b1', 'b2', 'c1']],
    ['dap', [2, 0], ['a1', 'a2', '', '', 'c1']],
    ['dap', [7, 0], ['a1', 'a2', '', 'b1', 'b2']],
    ['d2ap', [0, 0], ['c1']],
    ['cipX<Esc>', [3, 1], ['a1', 'a2', '', 'X', '', '', 'c1']],
    ['yapGp', [0, 0], ['a1', 'a2', '', 'b1', 'b2', '', '', 'c1', 'a1', 'a2', '']],
  ])('%s at %j', (keys, at, expected) => {
    expect(edit(P, keys, at)).toEqual(expected);
  });

  it('is linewise', () => {
    expect(run(P, 'yip').vim.register()).toEqual({ text: 'a1\na2\n', linewise: true });
  });
});

describe('tag objects', () => {
  const T = '<a><b>x</b></a>';

  it.each<[string | string[], string, [number, number], string[]]>([
    [T, 'dit', [0, 6], ['<a><b></b></a>']],
    [T, 'dat', [0, 6], ['<a></a>']],
    [T, 'citX<Esc>', [0, 6], ['<a><b>X</b></a>']],
    [T, '2dit', [0, 6], ['<a></a>']],
    [T, 'dit', [0, 1], ['<a></a>']],
    ['<p class="x">hi <b>you</b></p>', 'dit', [0, 14], ['<p class="x"></p>']],
    [['<ul>', '  <li>one</li>', '</ul>'], 'dit', [0, 0], ['<ul></ul>']],
    [['<ul>', '  <li>one</li>', '</ul>'], 'dit', [1, 7], ['<ul>', '  <li></li>', '</ul>']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('fails outside of any tag', () => {
    expect(run('no tags here', 'dit').result.bell).toBe(true);
  });
});

describe('text objects in visual mode', () => {
  it('select the object', () => {
    const r = run('foo bar baz', 'viw', [0, 5]);
    expect(r.mode).toBe('visual');
    expect(r.vim.selection()).toEqual({ start: { row: 0, col: 4 }, end: { row: 0, col: 6 }, linewise: false });
    expect(run('foo bar baz', 'vaw', [0, 5]).vim.selection()?.end).toEqual({ row: 0, col: 7 });
    expect(run('f(a, b)', 'vi(', [0, 3]).vim.selection()).toEqual({
      start: { row: 0, col: 2 },
      end: { row: 0, col: 5 },
      linewise: false,
    });
    expect(run('say "hi" x', 'vi"').vim.selection()).toEqual({
      start: { row: 0, col: 5 },
      end: { row: 0, col: 6 },
      linewise: false,
    });
  });

  it('ip switches to linewise visual', () => {
    const r = run(['a', 'b', '', 'c'], 'vip');
    expect(r.mode).toBe('vline');
    expect(r.vim.selection()).toEqual({ start: { row: 0, col: 0 }, end: { row: 1, col: 0 }, linewise: true });
  });

  it('repeating an object grows the selection', () => {
    expect(edit('foo(bar(baz), q)', 'vi(i(d', [0, 9])).toEqual(['foo()']);
    expect(edit('foo(bar(baz), q)', 'va(a(d', [0, 9])).toEqual(['foo']);
    expect(edit('ab b c d', 'viwiwiwd')).toEqual([' c d']);
    // Vim quirk: a one-character selection is always treated as a fresh object.
    expect(edit('a b c d', 'viwiwiwd')).toEqual([' b c d']);
    expect(edit('a b c d', 'vawawd')).toEqual(['c d']);
    expect(edit(['a', '', 'b', '', 'c'], 'vipipipd')).toEqual(['', 'c']);
    expect(edit(['a', '', 'b', '', 'c'], 'vapapd')).toEqual(['c']);
    expect(edit('say "hi" x', 'vi"i"d', [0, 5])).toEqual(['say  x']);
  });

  it('operate on the selected object', () => {
    expect(edit('foo bar baz', 'viwc!<Esc>', [0, 5])).toEqual(['foo ! baz']);
    expect(edit('f(a, b)', 'vi(d', [0, 3])).toEqual(['f()']);
    expect(edit('say "hi" x', 'va"d')).toEqual(['say x']);
    expect(edit(['if (x) {', '  a;', '}'], 'vi{d', [1, 2])).toEqual(['if (x) {', '}']);
    expect(edit('<a>text</a>', 'vitd', [0, 4])).toEqual(['<a></a>']);
    expect(edit('<a>text</a>', 'vatd', [0, 4])).toEqual(['']);
  });
});

// Recorded from Vim 9.1 (vim -u DEFAULTS, sw=2 et): in Visual mode an inner bracket object with nothing
// between the brackets fails and the selection stays on the cursor; a tag object selects the "<" of the
// closing tag instead.
const EMPTY_INNER_VISUAL: VimRow[] = [
    ['foo() bar', 'vi(d', [0,3], 'foo) bar', [0,3]],
    ['foo() bar', 'vi(d', [0,0], 'oo() bar', [0,0]],
    ['(())', 'vi(d', [0,1], '())', [0,1]],
    ['( ())', 'vi(d', [0,2], '( ))', [0,2]],
    ['f(a, ())', 'vi(d', [0,5], 'f(a, ))', [0,5]],
    [['x (',') y'], 'vi(d', [0,2], ['x ',') y'], [0,1]],
    [['(',')'], 'vi(d', [1,0], ['(',''], [1,0]],
    ['x ( ) y', 'vi(d', [0,2], 'x () y', [0,3]],
    ['a{}b', 'vi{d', [0,1], 'a}b', [0,1]],
    ['a[]b', 'vibd', [0,1], 'a]b', [0,1]],
    ['a<>b', 'vi<d', [0,1], 'a>b', [0,1]],
    ['a[]b', 'vi[d', [0,2], 'a[b', [0,2]],
    ['print()', 'vi(cX<Esc>', [0,5], 'printX)', [0,5]],
    ['  close();', 'vi(d', [0,7], '  close);', [0,7]],
    ['foo() bar', 'vi(y$p', [0,3], 'foo() bar(', [0,9]],
    ['x <b></b> y', 'vitd', [0,4], 'x <b>/b> y', [0,5]],
];

describe('empty inner objects in Visual mode', () => {
  it.each<VimRow>(EMPTY_INNER_VISUAL)('%j %s', (...row) => expectLikeVim(row));

  it('rings and stays in Visual mode on the same character', () => {
    const r = run('foo() bar', 'vi(', [0, 3]);
    expect(r.result.bell).toBe(true);
    expect(r.mode).toBe('visual');
    expect(r.vim.selection()).toEqual({ start: { row: 0, col: 3 }, end: { row: 0, col: 3 }, linewise: false });
  });
});
