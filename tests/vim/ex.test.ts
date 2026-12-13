import { describe, expect, it } from 'vitest';
import { edit, run } from './helpers';

const T = ['one two', 'three four', 'five six'];

describe(':substitute', () => {
  it.each<[string | string[], string, string[]]>([
    ['a a a', ':s/a/b/<CR>', ['b a a']],
    ['a a a', ':s/a/b/g<CR>', ['b b b']],
    [['a a', 'a a'], ':%s/a/b/<CR>', ['b a', 'b a']],
    [['a a', 'a a'], ':%s/a/b/g<CR>', ['b b', 'b b']],
    [['a', 'a', 'a'], ':2,3s/a/b/<CR>', ['a', 'b', 'b']],
    [['a', 'a', 'a'], ':.,+1s/a/b/<CR>', ['b', 'b', 'a']],
    [['a', 'a', 'a'], ':2,$s/a/b/<CR>', ['a', 'b', 'b']],
    [['a', 'a', 'a'], ':$s/a/b/<CR>', ['a', 'a', 'b']],
    ['Hello hello', ':s/hello/x/gi<CR>', ['x x']],
    ['Hello hello', ':s/\\chello/x/g<CR>', ['x x']],
    ['john smith', ':s/\\(\\w\\+\\) \\(\\w\\+\\)/\\2, \\1/<CR>', ['smith, john']],
    ['john smith', ':s/\\v(\\w+) (\\w+)/\\2, \\1/<CR>', ['smith, john']],
    ['a.b', ':s/\\./-/<CR>', ['a-b']],
    ['a.b', ':s/./-/<CR>', ['-.b']],
    ['foo', ':s/o/[&]/g<CR>', ['f[o][o]']],
    ['foo', ':s/o/\\&/g<CR>', ['f&&']],
    ['foo bar', ':s/\\w\\+/\\u&/g<CR>', ['Foo Bar']],
    ['foo bar', ':s/\\w\\+/\\U&/<CR>', ['FOO bar']],
    ['a,b,c', ':s/,/\\r/g<CR>', ['a', 'b', 'c']],
    [['a', 'b'], ':%s/^/> /<CR>', ['> a', '> b']],
    [['a', 'b'], ':%s/$/;/<CR>', ['a;', 'b;']],
    [['a  ', 'b '], ':%s/\\s\\+$//<CR>', ['a', 'b']],
    ['a/b', ':s#/#-#<CR>', ['a-b']],
    ['a/b', ':s/\\//-/<CR>', ['a-b']],
    ['a1b22', ':s/\\d\\+/N/g<CR>', ['aNbN']],
    ['abc', ':s/[a-b]//g<CR>', ['c']],
    ['a+b', ':s/+/-/<CR>', ['a-b']],
    ['f(x)', ':s/(x)/[y]/<CR>', ['f[y]']],
    ['cat hat', ':s/cat\\|hat/X/g<CR>', ['X X']],
    ['aaa', ':s/a\\{2}/X/<CR>', ['Xa']],
    ['the other', ':s/\\<the\\>/a/g<CR>', ['a other']],
    ['foobar', ':s/foo\\zsbar/X/<CR>', ['fooX']],
    ['foobar', ':s/foo\\zebar/X/<CR>', ['Xbar']],
    ['abc', ':s/x*/-/g<CR>', ['-a-b-c']],
    [['a', 'b', 'c'], ':%s/\\n//<CR>', ['abc']],
    [['a', 'b', 'c'], ':1,2s/\\n/+/<CR>', ['a+b+c']],
    [['a', '', 'b'], ':%s/^$\\n//<CR>', ['a', 'b']],
    ['a b', ':s/a/x/|s/b/y/<CR>', ['x y']],
  ])('%j %s', (text, keys, expected) => {
    expect(edit(text, keys)).toEqual(expected);
  });

  it('reports a pattern that does not match', () => {
    const r = run('abc', ':s/zzz/y/<CR>');
    expect(r.text).toBe('abc');
    expect(r.result.bell).toBe(true);
    expect(r.vim.message).toBe('E486: Pattern not found: zzz');
    expect(run('abc', ':s/zzz/y/e<CR>').result.bell).toBe(false);
  });

  it('rejects junk after the flags', () => {
    const r = run('abc', ':s/a/b/q<CR>');
    expect(r.text).toBe('abc');
    expect(r.result.bell).toBe(true);
  });

  it('repeats with :s, :&&, & and g&', () => {
    expect(edit(['a a', 'a a'], ':s/a/b/g<CR>j:s<CR>')).toEqual(['b b', 'b a']);
    expect(edit(['a a', 'a a'], ':s/a/b/g<CR>j:&&<CR>')).toEqual(['b b', 'b b']);
    expect(edit(['a a', 'a a'], ':s/a/b/<CR>j&')).toEqual(['b a', 'b a']);
    expect(edit(['a a', 'a a'], ':s/a/b/<CR>g&')).toEqual(['b b', 'b a']);
  });

  it('reuses the last search pattern when the pattern is empty', () => {
    expect(edit('foo bar', '/bar<CR>:s//X/<CR>')).toEqual(['foo X']);
    expect(edit('foo bar foo', '*:s//X/g<CR>')).toEqual(['X bar X']);
  });

  it('leaves the cursor on the last changed line', () => {
    expect(run(['a', 'b', 'a'], ':%s/a/x/<CR>').cursor).toEqual([2, 0]);
    expect(run(['  a'], ':s/a/x/<CR>', [0, 2]).cursor).toEqual([0, 2]);
  });

  it('reports how many substitutions were made', () => {
    expect(run(['a a', 'a'], ':%s/a/b/g<CR>').vim.message).toBe('3 substitutions on 2 lines');
    expect(run('a a', ':s/a/b/gn<CR>').vim.message).toBe('2 matches on 1 line');
    expect(run('a a', ':s/a/b/gn<CR>').text).toBe('a a');
  });
});

describe(':global', () => {
  it.each<[string[], string, string[]]>([
    [T, ':g/e/d<CR>', []],
    [T, ':g/o/d<CR>', ['five six']],
    [T, ':v/o/d<CR>', ['one two', 'three four']],
    [T, ':g!/o/d<CR>', ['one two', 'three four']],
    [['a', '', 'b', '', ''], ':g/^$/d<CR>', ['a', 'b']],
    [T, ':g/o/s/e/E/g<CR>', ['onE two', 'thrEE four', 'five six']],
    [T, ':g/i/norm A!<CR>', ['one two', 'three four', 'five six!']],
    [T, ':g/o/normal dw<CR>', ['two', 'four', 'five six']],
    [T, ':g/^/m0<CR>', ['five six', 'three four', 'one two']],
    [['a', 'b'], ':g/./t.<CR>', ['a', 'a', 'b', 'b']],
    [T, ':g/o/t$<CR>', ['one two', 'three four', 'five six', 'one two', 'three four']],
    [T, ':g/e/j<CR>', ['one two three four', 'five six']],
    [T, ':2,3g/e/d<CR>', ['one two']],
    [T, ':g/o/g/h/d<CR>', ['one two', 'five six']],
    // the command keeps its trailing blanks, as in Vim (checked in Vim 9.1)
    [T, ':g/o/norm I# <CR>', ['# one two', '# three four', 'five six']],
    [T, ':g/i/s/^/- <CR>', ['one two', 'three four', '- five six']],
    [T, ':g/i/d <CR>', ['one two', 'three four']],
  ])('%j %s', (text, keys, expected) => {
    expect(edit(text, keys)).toEqual(expected.length ? expected : ['']);
  });

  it('is undone in one step', () => {
    expect(edit(T, ':g/o/d<CR>u')).toEqual(T);
  });

  it('fails when nothing matches', () => {
    const r = run(T, ':g/zzz/d<CR>');
    expect(r.lines).toEqual(T);
    expect(r.result.bell).toBe(true);
  });
});

describe('line commands', () => {
  it.each<[string[], string, [number, number], string[]]>([
    [T, ':d<CR>', [1, 0], ['one two', 'five six']],
    [T, ':1d<CR>', [2, 0], ['three four', 'five six']],
    [T, ':2,3d<CR>', [0, 0], ['one two']],
    [T, ':%d<CR>', [0, 0], ['']],
    [T, ':$d<CR>', [0, 0], ['one two', 'three four']],
    [T, ':.,$d<CR>', [1, 0], ['one two']],
    [T, ':d 2<CR>', [0, 0], ['five six']],
    [T, ':2d<CR>ggP', [0, 0], ['three four', 'one two', 'five six']],
    [T, ':m0<CR>', [2, 0], ['five six', 'one two', 'three four']],
    [T, ':m$<CR>', [0, 0], ['three four', 'five six', 'one two']],
    [T, ':m+1<CR>', [0, 0], ['three four', 'one two', 'five six']],
    [T, ':m-2<CR>', [2, 0], ['one two', 'five six', 'three four']],
    [T, ':2,3m0<CR>', [0, 0], ['three four', 'five six', 'one two']],
    [T, ':t.<CR>', [0, 0], ['one two', 'one two', 'three four', 'five six']],
    [T, ':t$<CR>', [0, 0], ['one two', 'three four', 'five six', 'one two']],
    [T, ':1,2t0<CR>', [2, 0], ['one two', 'three four', 'one two', 'three four', 'five six']],
    [T, ':co$<CR>', [0, 0], ['one two', 'three four', 'five six', 'one two']],
    [T, ':j<CR>', [0, 0], ['one two three four', 'five six']],
    [T, ':%j<CR>', [0, 0], ['one two three four five six']],
    [T, ':%j!<CR>', [0, 0], ['one twothree fourfive six']],
    [T, ':><CR>', [1, 0], ['one two', '  three four', 'five six']],
    [T, ':%>><CR>', [0, 0], ['    one two', '    three four', '    five six']],
    [['c', 'a', 'b'], ':sort<CR>', [0, 0], ['a', 'b', 'c']],
    [['c', 'a', 'b'], ':sort!<CR>', [0, 0], ['c', 'b', 'a']],
    [['b', 'a', 'b', 'a'], ':sort u<CR>', [0, 0], ['a', 'b']],
    [['x10', 'x9', 'x100'], ':sort n<CR>', [0, 0], ['x9', 'x10', 'x100']],
    [['z', 'c', 'a', 'b'], ':2,4sort<CR>', [0, 0], ['z', 'a', 'b', 'c']],
    [T, 'yy:$pu<CR>', [0, 0], ['one two', 'three four', 'five six', 'one two']],
    [T, 'yy:0pu<CR>', [2, 0], ['five six', 'one two', 'three four', 'five six']],
    [T, ':d|d<CR>', [0, 0], ['five six']],
    [T, 'x:u<CR>', [0, 0], T],
    [T, 'xu:redo<CR>', [0, 0], ['ne two', 'three four', 'five six']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('a bare address moves the cursor', () => {
    expect(run(['a', '  b', 'c'], ':2<CR>').cursor).toEqual([1, 2]);
    expect(run(['a', '  b', 'c'], ':$<CR>').cursor).toEqual([2, 0]);
    expect(run(['a', '  b', 'c'], ':99<CR>').cursor).toEqual([2, 0]);
    expect(run(['a', '  b', 'c'], ':+1<CR>').cursor).toEqual([1, 2]);
    expect(run(['a', '  b', 'c'], ':3<CR>dd').lines).toEqual(['a', '  b']);
  });

  it('rejects invalid ranges', () => {
    expect(run(T, ':3,1d<CR>').lines).toEqual(T);
    expect(run(T, ':3,1d<CR>').result.bell).toBe(true);
    expect(run(T, ':9d<CR>').result.bell).toBe(true);
    expect(run(T, ':2,3m2<CR>').result.bell).toBe(true);
  });

  it('accepts marks and patterns as addresses', () => {
    expect(edit(T, "majj:'a,.d<CR>")).toEqual(['']);
    expect(edit(T, ':/five/d<CR>')).toEqual(['one two', 'three four']);
    expect(edit(T, ':/three/,$d<CR>')).toEqual(['one two']);
  });
});

describe(':normal', () => {
  it.each<[string[], string, string[]]>([
    [T, ':norm dw<CR>', ['two', 'three four', 'five six']],
    [T, ':%norm Ax<CR>', ['one twox', 'three fourx', 'five sixx']],
    [T, ':%norm I- <CR>', ['- one two', '- three four', '- five six']],
    [T, ':2,3norm dw<CR>', ['one two', 'four', 'six']],
    [T, ':%norm f D<CR>', ['one', 'three', 'five']],
    [T, ':%normal! $x<CR>', ['one tw', 'three fou', 'five si']],
    [T, ':%norm A;<C-v><Esc>0i/<CR>', ['/one two;', '/three four;', '/five six;']],
    [['a', 'b', 'c', 'd'], ':%norm dd<CR>', ['']],
    [['a', 'b'], 'qaA!<Esc>q:%norm @a<CR>', ['a!!', 'b!']],
  ])('%j %s', (text, keys, expected) => {
    expect(edit(text, keys)).toEqual(expected);
  });

  it('a failing line does not stop the others or ring the bell', () => {
    const r = run(['a b', 'c', 'd e'], ':%norm f D<CR>');
    expect(r.lines).toEqual(['a', 'c', 'd']);
    expect(r.result.bell).toBe(false);
  });
});

describe('command line', () => {
  it('shows what is being typed', () => {
    const r = run('abc', ':s/a');
    expect(r.mode).toBe('cmdline');
    expect(r.vim.cmdline).toBe(':s/a');
    expect(r.vim.pending).toBe('');
    expect(run('abc', 'x').vim.cmdline).toBeNull();
    expect(run('abc', ':ab<BS>').vim.cmdline).toBe(':a');
    expect(run('abc', ':one two<C-w>').vim.cmdline).toBe(':one ');
    expect(run('abc', ':one two<C-u>').vim.cmdline).toBe(':');
    expect(run('abc', '3:').vim.cmdline).toBe(':.,.+2');
  });

  it('is cancelled by <Esc> or by backspacing past the start', () => {
    expect(run('abc', ':d<Esc>').mode).toBe('normal');
    expect(run('abc', ':d<Esc>').text).toBe('abc');
    expect(run('abc', ':<BS>').mode).toBe('normal');
    expect(run('abc', ':d<BS><BS>x').text).toBe('bc');
  });

  it('hands unknown commands to the host', () => {
    expect(run('abc', ':q<CR>').result.ex).toBe('q');
    expect(run('abc', ':e!<CR>').result.ex).toBe('e!');
    expect(run('abc', ':  hint  <CR>').result.ex).toBe('hint');
    expect(run('abc', ':help motion<CR>').result.ex).toBe('help motion');
    expect(run('abc', ':wq<CR>').result.ex).toBe('wq');
    expect(run('abc', ':n<CR>').result.ex).toBe('n');
    expect(run('abc', ':r<CR>').result.ex).toBe('r');
    expect(run('abc', ':h<CR>').result.ex).toBe('h');
    expect(run('abc', ':q<CR>').result.bell).toBe(false);
    expect(run('abc', ':q<CR>').text).toBe('abc');
    expect(run('abc', ':q<CR>').mode).toBe('normal');
    expect(run('abc', ':d<CR>').result.ex).toBeNull();
    expect(run('abc', ':<CR>').result.ex).toBeNull();
  });

  it('ZZ and ZQ map to ex commands', () => {
    expect(run('abc', 'ZZ').result.ex).toBe('x');
    expect(run('abc', 'ZQ').result.ex).toBe('q!');
    expect(run('abc', 'Zx').result.bell).toBe(true);
  });

  it('<C-r> pastes a register into the command line', () => {
    expect(edit('foo bar', 'yiw:s/<C-r>0/X/<CR>')).toEqual(['X bar']);
    expect(edit('foo bar foo', 'w:s/<C-r><C-w>/X/<CR>')).toEqual(['foo X foo']);
  });
});
