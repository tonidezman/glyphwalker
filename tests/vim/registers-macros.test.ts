import { describe, expect, it } from 'vitest';
import { Vim } from '../../src/vim';
import { type VimRow, edit, expectLikeVim, run } from './helpers';

describe('registers', () => {
  it('yank fills the unnamed and 0 registers', () => {
    const r = run('foo bar', 'yiw');
    expect(r.vim.register()).toEqual({ text: 'foo', linewise: false });
    expect(r.vim.register('"')).toEqual({ text: 'foo', linewise: false });
    expect(r.vim.register('0')).toEqual({ text: 'foo', linewise: false });
    expect(r.vim.register('a')).toBeNull();
    expect(run(['a', 'b'], 'yy').vim.register()).toEqual({ text: 'a\n', linewise: true });
    expect(run(['a', 'b'], 'yj').vim.register()).toEqual({ text: 'a\nb\n', linewise: true });
  });

  it('delete does not touch the yank register', () => {
    const r = run(['foo bar', 'x'], 'yiwjdd');
    expect(r.vim.register()?.text).toBe('x\n');
    expect(r.vim.register('0')?.text).toBe('foo');
    expect(r.vim.register('1')?.text).toBe('x\n');
    expect(edit(['foo bar', 'x'], 'yiwjdd"0P')).toEqual(['foofoo bar']);
  });

  it('small deletes go to the - register, line deletes shift 1-9', () => {
    const r = run(['abc', 'l1', 'l2'], 'xjdd');
    expect(r.vim.register('-')?.text).toBe('a');
    expect(r.vim.register('1')?.text).toBe('l1\n');
    const s = run(['l1', 'l2', 'x'], 'dddd');
    expect(s.vim.register('1')?.text).toBe('l2\n');
    expect(s.vim.register('2')?.text).toBe('l1\n');
  });

  it('named registers', () => {
    expect(edit('foo bar', '"ayiww"byiw"aP"bp')).toEqual(['foo foobarbar']);
    const r = run('foo bar', '"ayiw');
    expect(r.vim.register('a')?.text).toBe('foo');
    expect(r.vim.register()?.text).toBe('foo');
    expect(edit(['a', 'b'], '"add"ap')).toEqual(['b', 'a']);
    expect(edit(['a', 'b'], '"xyyj"xp')).toEqual(['a', 'b', 'a']);
  });

  it('uppercase appends', () => {
    expect(run('foo bar', '"ayiww"Ayiw').vim.register('a')?.text).toBe('foobar');
    expect(run(['a', 'b'], '"ayyj"Ayy').vim.register('a')).toEqual({ text: 'a\nb\n', linewise: true });
    expect(run(['a b', 'c'], '"ayiwj"Ayy').vim.register('a')).toEqual({ text: 'a\nc\n', linewise: true });
  });

  it('the black hole register swallows text', () => {
    const r = run(['keep', 'junk'], 'yyj"_dd');
    expect(r.lines).toEqual(['keep']);
    expect(r.vim.register()?.text).toBe('keep\n');
    expect(edit('foo bar baz', 'yiww"_diwP')).toEqual(['foo foo baz']);
  });

  it('change stores the replaced text', () => {
    expect(run('foo bar', 'cwX<Esc>').vim.register()?.text).toBe('foo');
  });

  it('putting an unknown register fails', () => {
    expect(run('a', '"zp').result.bell).toBe(true);
  });
});

describe('macros', () => {
  it.each<[string | string[], string, [number, number], string[]]>([
    ['abcdef', 'qaxq@a', [0, 0], ['cdef']],
    ['abcdef', 'qaxq@a@@', [0, 0], ['def']],
    ['abcdef', 'qaxq3@a', [0, 0], ['ef']],
    ['abcdef', 'qaxq2@a@@', [0, 0], ['ef']],
    [['a', 'b', 'c'], 'qaA;<Esc>jq@a@@', [0, 0], ['a;', 'b;', 'c;']],
    [['a', 'b', 'c', 'd'], 'qaA;<Esc>jq2@a', [0, 0], ['a;', 'b;', 'c;', 'd']],
    [['a', 'b', 'c'], 'qa0i- <Esc>jq99@a', [0, 0], ['- a', '- b', '- c']],
    [['x 1', 'x 2'], 'qqcwy<Esc>jq@q', [0, 0], ['y 1', 'y 2']],
    ['a,b,c,d', 'qaf,r;q99@a', [0, 0], ['a;b;c;d']],
    [['1'], 'qayyp<C-a>q3@a', [0, 0], ['1', '2', '3', '4', '5']],
    ['abcdef', 'qaxq"ap', [0, 0], ['bxcdef']],
    ['abc', '"ayl@a', [0, 0], ['abc']],
    [['dd', 'x', 'y'], '"ayy@a', [0, 0], ['x', 'y']],
  ])('%j %s at %j', (text, keys, at, expected) => {
    expect(edit(text, keys, at)).toEqual(expected);
  });

  it('stops at the first failing command', () => {
    const r = run(['a', 'b'], 'qaA!<Esc>jq5@a');
    expect(r.lines).toEqual(['a!', 'b!']);
    expect(r.result.bell).toBe(true);
  });

  it('recursive macros run until a motion fails', () => {
    expect(edit(['a', 'b', 'c', 'd'], 'qaqqaA.<Esc>j@aq@a')).toEqual(['a.', 'b.', 'c.', 'd.']);
  });

  it('stores the keys in the register', () => {
    const r = run('abc', 'qaiX<Esc>lxq');
    expect(r.vim.register('a')?.text).toBe('iX\x1blx');
    expect(r.vim.pending).toBe('');
  });

  it('replayed keys are not counted', () => {
    const v = new Vim({ text: 'abcdefgh' });
    v.feedKeys('qaxxq');
    expect(v.keyCount).toBe(5);
    v.feedKeys('2@a');
    expect(v.keyCount).toBe(8);
    expect(v.getText()).toBe('gh');
  });

  it('fails for an empty or missing register', () => {
    expect(run('abc', '@a').result.bell).toBe(true);
    expect(run('abc', '@@').result.bell).toBe(true);
  });

  it('@: repeats the last command line', () => {
    expect(edit(['a1', 'b1', 'c1'], ':s/1/2/<CR>j@:j@@')).toEqual(['a2', 'b2', 'c2']);
  });
});

// Recorded from Vim 9.1 (vim -u DEFAULTS, sw=2 et). In Insert mode a failing key only beeps
// (vim_beep() keeps the typeahead), so a macro goes on past it; Normal-mode failures still stop it.
const INSERT_BEEPS_IN_MACROS: VimRow[] = [
    [['one two','three'], 'qqi<C-y>x<Esc>q@qrZ', [0,0], ['Zxone two','three'], [0,0]],
    [['one two','three'], 'qqi<C-r>zx<Esc>q@qrZ', [0,0], ['Zxone two','three'], [0,0]],
    ['one', 'qqi<C-e>x<Esc>q@qrZ', [0,0], 'Zxone', [0,0]],
    ['x', 'qqiab<C-g>ucd<Esc>q@q', [0,0], 'abcabcddx', [0,6]],
    ['ab', 'qqi<C-r><C-r>zx<Esc>q@qrZ', [0,0], 'Zxab', [0,0]],
];

describe('beeps in Insert mode during a macro', () => {
  it.each<VimRow>(INSERT_BEEPS_IN_MACROS)('%j %s', (...row) => expectLikeVim(row));

  it.each(['<C-k>a:', '<C-n>', '<C-p>', '<C-x><C-l>'])('a refused %s rings but the macro goes on', (key) => {
    const r = run('one', `qqi${key}x<Esc>q@qrZ`);
    expect(r.mode).toBe('normal');
    expect(r.lines).toEqual(['Zxone']);
    expect(r.result.bell).toBe(true);
  });

  it('still rings for the host, and :normal goes on too', () => {
    const r = run(['one', 'two'], 'i<C-y>');
    expect(r.result.bell).toBe(true);
    expect(edit(['one', 'two'], ':%norm i<C-v><C-y>x<CR>')).toEqual(['xone', 'xxtwo']);
  });

  it('a failing Normal-mode command after CTRL-O still stops the macro', () => {
    const r = run(['ab'], 'qqi<C-o>kx<Esc>q');
    expect(r.lines).toEqual(['xab']);
    r.vim.feedKeys('@qrZ');
    // k fails in the replay: the macro stops in Insert mode and rZ is typed
    expect(r.vim.lines).toEqual(['rZxab']);
    expect(r.vim.mode).toBe('insert');
  });
});

// Recorded from Vim 9.1 (vim -u DEFAULTS, sw=2 et). ". : and / can be read but not written: a delete or
// yank into one beeps and does nothing (stopping a macro), and c still starts Insert mode, deleting nothing.
const READ_ONLY_REGISTERS: VimRow[] = [
    ['abc', '".x', [0,0], 'abc', [0,0]],
    ['abc', 'ix<Esc>":x', [0,0], 'xabc', [0,0]],
    ['abc', 'ix<Esc>"/x', [0,0], 'xabc', [0,0]],
    ['abc def', '".dw', [0,0], 'abc def', [0,0]],
    ['abc def', '".cwX<Esc>', [0,0], 'Xabc def', [0,0]],
    ['abc def', '".yyp', [0,0], 'abc def', [0,0]],
    ['abc def', 've".d', [0,0], 'abc def', [0,0]],
    ['abc def', 've".cX<Esc>', [0,0], 'Xabc def', [0,0]],
    [['abc def','g'], '".ddp', [0,0], ['abc def','g'], [0,0]],
    ['  abc def', '".ccX<Esc>', [0,4], '  Xabc def', [0,2]],
    ['  abc def', '".SX<Esc>', [0,4], '  Xabc def', [0,2]],
    ['  abc def', '".CX<Esc>', [0,4], '  abXc def', [0,4]],
    ['  abc def', '".sX<Esc>', [0,4], '  abXc def', [0,4]],
    ['  abc def', '"/cwX<Esc>', [0,4], '  abXc def', [0,4]],
    ['  abc def', 'v":cX<Esc>', [0,4], '  abXc def', [0,4]],
    [['  abc def','x'], 'Vj".cX<Esc>', [0,4], ['X  abc def','x'], [0,0]],
    ['  abc def', '".dw', [0,4], '  abc def', [0,4]],
    [['abc','def'], 'l<C-v>j".cX<Esc>', [0,0], ['aXbc','dXef'], [0,1]],
    [['abc','def'], 'l<C-v>j".d', [0,0], ['abc','def'], [0,1]],
    [['abc','def'], 'l<C-v>j".y', [0,0], ['abc','def'], [0,1]],
    ['  abc def', '":X', [0,4], '  abc def', [0,3]],
    ['  abc def', '"/D', [0,4], '  abc def', [0,4]],
    ['  abc def', '".Y', [0,4], '  abc def', [0,4]],
    ['  abc def', '":yyp', [0,4], '  abc def', [0,4]],
    ['  abc def', 've"/x', [0,4], '  abc def', [0,4]],
    ['abc def', 'ix<Esc>qq".xiZ<Esc>q', [0,0], 'Zxabc def', [0,0]],
    // S is cc, so undo takes the cursor back to the first non-blank
    ['  abc def', 'SX<Esc>u', [0,4], '  abc def', [0,2]],
    ['  abc def', 'ccX<Esc>u', [0,4], '  abc def', [0,2]],
];

describe('read-only registers', () => {
  it.each<VimRow>(READ_ONLY_REGISTERS)('%j %s', (...row) => expectLikeVim(row));

  it('rings, keeps the unnamed register, and stops a macro', () => {
    const r = run('abc', 'yl".x');
    expect(r.result.bell).toBe(true);
    expect(r.vim.register()).toEqual({ text: 'a', linewise: false });
    expect(r.vim.register('-')).toBeNull();
    const m = run(['abc', 'abc'], 'qqx".xxq');
    expect(m.lines).toEqual(['c', 'abc']);
    m.vim.feedKeys('j0@q');
    expect(m.vim.lines).toEqual(['c', 'bc']);
  });
});
