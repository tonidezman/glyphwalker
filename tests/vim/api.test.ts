import { describe, expect, it } from 'vitest';
import { Vim, keyFromEvent, keyLabel, parseKeys } from '../../src/vim';
import { run } from './helpers';

const ev = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
});

describe('parseKeys', () => {
  it('splits plain characters and special keys', () => {
    expect(parseKeys('ciwfoo<Esc>')).toEqual(['c', 'i', 'w', 'f', 'o', 'o', '<Esc>']);
    expect(parseKeys('<CR><BS><Tab><Del>')).toEqual(['<CR>', '<BS>', '<Tab>', '<Del>']);
    expect(parseKeys('<Left><Right><Up><Down><Home><End>')).toEqual([
      '<Left>', '<Right>', '<Up>', '<Down>', '<Home>', '<End>',
    ]);
    expect(parseKeys('<C-r><C-A><c-x>')).toEqual(['<C-r>', '<C-a>', '<C-x>']);
    expect(parseKeys('<esc><ESC><Enter><Return>')).toEqual(['<Esc>', '<Esc>', '<CR>', '<CR>']);
  });

  it('handles <lt>, <Space> and literal angle brackets', () => {
    expect(parseKeys('<lt>')).toEqual(['<']);
    expect(parseKeys('a<Space>b')).toEqual(['a', ' ', 'b']);
    expect(parseKeys('>>')).toEqual(['>', '>']);
    expect(parseKeys('<<')).toEqual(['<', '<']);
    expect(parseKeys('<foo>')).toEqual(['<', 'f', 'o', 'o', '>']);
    expect(parseKeys('a<b')).toEqual(['a', '<', 'b']);
    expect(parseKeys('')).toEqual([]);
  });
});

describe('keyFromEvent', () => {
  it('maps named keys', () => {
    expect(keyFromEvent(ev('Escape'))).toBe('<Esc>');
    expect(keyFromEvent(ev('Enter'))).toBe('<CR>');
    expect(keyFromEvent(ev('Backspace'))).toBe('<BS>');
    expect(keyFromEvent(ev('Delete'))).toBe('<Del>');
    expect(keyFromEvent(ev('Tab'))).toBe('<Tab>');
    expect(keyFromEvent(ev('ArrowLeft'))).toBe('<Left>');
    expect(keyFromEvent(ev('ArrowRight'))).toBe('<Right>');
    expect(keyFromEvent(ev('ArrowUp'))).toBe('<Up>');
    expect(keyFromEvent(ev('ArrowDown'))).toBe('<Down>');
    expect(keyFromEvent(ev('Home'))).toBe('<Home>');
    expect(keyFromEvent(ev('End'))).toBe('<End>');
  });

  it('passes printable characters through', () => {
    expect(keyFromEvent(ev('a'))).toBe('a');
    expect(keyFromEvent(ev('A'))).toBe('A');
    expect(keyFromEvent(ev(' '))).toBe(' ');
    expect(keyFromEvent(ev('<'))).toBe('<');
    expect(keyFromEvent(ev('$'))).toBe('$');
  });

  it('maps control chords', () => {
    expect(keyFromEvent(ev('r', { ctrlKey: true }))).toBe('<C-r>');
    expect(keyFromEvent(ev('A', { ctrlKey: true }))).toBe('<C-a>');
    expect(keyFromEvent(ev('[', { ctrlKey: true }))).toBe('<C-[>');
    expect(keyFromEvent(ev('1', { ctrlKey: true }))).toBeNull();
  });

  it('ignores modifiers, function keys and meta chords', () => {
    for (const k of ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Dead', 'F5', 'PageDown']) {
      expect(keyFromEvent(ev(k))).toBeNull();
    }
    expect(keyFromEvent(ev('r', { metaKey: true }))).toBeNull();
    expect(keyFromEvent(ev('a', { altKey: true }))).toBeNull();
  });

  it('lets Option / AltGr typed symbols through', () => {
    expect(keyFromEvent(ev('{', { altKey: true }))).toBe('{');
    expect(keyFromEvent(ev('@', { altKey: true, ctrlKey: true }))).toBe('@');
  });
});

describe('keyLabel', () => {
  it('prettifies special keys', () => {
    expect(keyLabel('<Esc>')).toBe('Esc');
    expect(keyLabel('<CR>')).toBe('⏎');
    expect(keyLabel('<BS>')).toBe('⌫');
    expect(keyLabel(' ')).toBe('␣');
    expect(keyLabel('<Tab>')).toBe('⇥');
    // control keys read as the prose writes them (Ctrl-V), not Vim's ^V a newcomer cannot read
    expect(keyLabel('<C-r>')).toBe('Ctrl-R');
    expect(keyLabel('<C-v>')).toBe('Ctrl-V');
    expect(keyLabel('<C-d>')).toBe('Ctrl-D');
    expect(keyLabel('x')).toBe('x');
    expect(keyLabel('<')).toBe('<');
  });
});

describe('Vim buffer and cursor', () => {
  it('splits text into lines; a trailing newline is not a line', () => {
    expect(new Vim({ text: 'a\nb' }).lines).toEqual(['a', 'b']);
    expect(new Vim({ text: 'a\nb\n' }).lines).toEqual(['a', 'b']);
    expect(new Vim({ text: '' }).lines).toEqual(['']);
    expect(new Vim({ text: 'a\n\n' }).lines).toEqual(['a', '']);
    expect(new Vim({ text: 'a\r\nb' }).lines).toEqual(['a', 'b']);
    expect(new Vim({ text: 'a\nb' }).getText()).toBe('a\nb');
  });

  it('clamps the initial cursor', () => {
    expect(new Vim({ text: 'abc' }).cursor).toEqual({ row: 0, col: 0 });
    expect(new Vim({ text: 'abc\nde', cursor: { row: 1, col: 1 } }).cursor).toEqual({ row: 1, col: 1 });
    expect(new Vim({ text: 'abc\nde', cursor: { row: 9, col: 9 } }).cursor).toEqual({ row: 1, col: 1 });
    expect(new Vim({ text: 'abc', cursor: { row: -1, col: -5 } }).cursor).toEqual({ row: 0, col: 0 });
  });

  it('the cursor getter is a copy', () => {
    const v = new Vim({ text: 'abc' });
    v.cursor.col = 2;
    expect(v.cursor.col).toBe(0);
  });

  it('reset starts over', () => {
    const v = new Vim({ text: 'abc' });
    v.feedKeys('xyl"ayliz');
    v.reset('new\ntext', { row: 1, col: 2 });
    expect(v.getText()).toBe('new\ntext');
    expect(v.cursor).toEqual({ row: 1, col: 2 });
    expect(v.mode).toBe('normal');
    expect(v.keyCount).toBe(0);
    expect(v.register()).toBeNull();
    expect(v.register('a')).toBeNull();
    expect(v.feed('u').bell).toBe(true);
    expect(v.getText()).toBe('new\ntext');
  });

  it('setLine rewrites one line from outside, keeping registers, the dot and undo, and the cursor valid', () => {
    const v = new Vim({ text: 'one two\nthree\nfour' });
    v.feedKeys('dwj$');
    v.setLine(0, 'one two');
    expect(v.getText()).toBe('one two\nthree\nfour');
    expect(v.register()?.text).toBe('one ');
    expect(v.cursor).toEqual({ row: 1, col: 4 });
    v.setLine(1, 'th');
    expect(v.cursor).toEqual({ row: 1, col: 1 });
    v.setLine(9, 'nope');
    v.setLine(-1, 'nope');
    v.setLine(2, 'a\nb');
    expect(v.lines).toEqual(['one two', 'th', 'ab']);
    v.feedKeys('gg.');
    expect(v.lines[0]).toBe('two');
    v.feed('u');
    expect(v.lines).toEqual(['one two', 'th', 'ab']);
  });
});

describe('feed results and status', () => {
  it('reports changes', () => {
    const v = new Vim({ text: 'abc' });
    expect(v.feed('l')).toEqual({ changed: false, bell: false, ex: null });
    expect(v.feed('x')).toEqual({ changed: true, bell: false, ex: null });
    expect(v.feed('Q')).toEqual({ changed: false, bell: true, ex: null });
    expect(v.feed('u').changed).toBe(true);
  });

  it('feedKeys merges the results', () => {
    const v = new Vim({ text: 'abc' });
    expect(v.feedKeys('xhh')).toEqual({ changed: true, bell: true, ex: null });
    expect(v.feedKeys(':q<CR>l')).toEqual({ changed: false, bell: false, ex: 'q' });
  });

  it('counts every key fed', () => {
    const v = new Vim({ text: 'one two' });
    v.feedKeys('ciwfoo<Esc>');
    expect(v.keyCount).toBe(7);
    v.feedKeys('w.');
    expect(v.keyCount).toBe(9);
    v.feedKeys(':s/o/0/<CR>');
    expect(v.keyCount).toBe(17);
  });

  it('shows pending keys', () => {
    expect(run('abc', '2d').vim.pending).toBe('2d');
    expect(run('abc', 'ci').vim.pending).toBe('ci');
    expect(run('abc', '"a').vim.pending).toBe('"a');
    expect(run('abc', 'f').vim.pending).toBe('f');
    expect(run('abc', 'g').vim.pending).toBe('g');
    expect(run('abc', '2dw').vim.pending).toBe('');
    expect(run('abc', '2d<Esc>').vim.pending).toBe('');
  });

  it('<Esc> cancels a pending command without a bell', () => {
    const r = run('abc', 'd<Esc>x');
    expect(r.text).toBe('bc');
    expect(run('abc', '2<Esc>x').text).toBe('bc');
    expect(run('abc', '"a<Esc>').result.bell).toBe(false);
    expect(run('abc', '<Esc>').result.bell).toBe(false);
  });

  it('rejects unknown keys and invalid combinations', () => {
    expect(run('abc', 'Q').result.bell).toBe(true);
    expect(run('abc', 'dq').result.bell).toBe(true);
    expect(run('abc', 'diz').result.bell).toBe(true);
    expect(run('abc', 'gz').result.bell).toBe(true);
  });

  it('clears the message on the next key', () => {
    const v = new Vim({ text: 'abc' });
    v.feedKeys('/zzz<CR>');
    expect(v.message).toContain('E486');
    v.feed('l');
    expect(v.message).toBe('');
  });

  it('messages about line counts', () => {
    expect(run(['a', 'b', 'c', 'd'], '3dd').vim.message).toBe('3 fewer lines');
    expect(run(['a', 'b', 'c', 'd'], '3yy').vim.message).toBe('3 lines yanked');
    expect(run(['a', 'b', 'c', 'd'], '3yyP').vim.message).toBe('3 more lines');
  });
});

describe('readonly buffers', () => {
  const ro = (keys: string, cursor = { row: 0, col: 0 }) => {
    const v = new Vim({ text: 'one two\nthree', readonly: true, cursor });
    const result = v.feedKeys(keys);
    return { v, result };
  };

  it.each([
    'x', 'dd', 'dw', 'cw', 'i', 'a', 'A', 'o', 'O', 'I', 's', 'S', 'C', 'D', 'rX', '~', 'J', 'R',
    'yyp', '>>', 'guu', 'vd', 'Vc', 'vU', 'vrx', 'vJ', '<C-a>', ':s/o/0/<CR>', ':d<CR>',
    ':%norm x<CR>', ':g/o/d<CR>', ':m0<CR>', ':sort<CR>',
  ])('%s is refused', (keys) => {
    const { v, result } = ro(keys);
    expect(v.getText()).toBe('one two\nthree');
    expect(result.bell).toBe(true);
    expect(v.mode === 'insert').toBe(false);
  });

  it('still allows motions, search, visual selection and yank', () => {
    expect(ro('w').v.cursor).toEqual({ row: 0, col: 4 });
    expect(ro('w').result.bell).toBe(false);
    expect(ro('/thr<CR>').v.cursor).toEqual({ row: 1, col: 0 });
    expect(ro('vee').v.selection()?.end).toEqual({ row: 0, col: 6 });
    expect(ro('yiw').v.register()?.text).toBe('one');
    expect(ro('yiw').result.bell).toBe(false);
    expect(ro('vey').v.register()?.text).toBe('one');
    expect(ro(':2<CR>').v.cursor).toEqual({ row: 1, col: 0 });
    expect(ro(':q<CR>').result.ex).toBe('q');
  });
});

describe('recording', () => {
  it('names the register a q recording goes into, and null otherwise', () => {
    const v = new Vim({ text: 'one\ntwo' });
    expect(v.recording).toBeNull();
    v.feedKeys('qa');
    expect(v.recording).toBe('a');
    v.feedKeys('xj');
    expect(v.recording).toBe('a');
    v.feedKeys('q');
    expect(v.recording).toBeNull();
    expect(v.register('a')?.text).toBe('xj');
    v.feedKeys('qQ');
    expect(v.recording).toBe('Q');
    v.feedKeys('q');
    expect(v.recording).toBeNull();
  });

  it('is cleared by reset', () => {
    const v = new Vim({ text: 'one' });
    v.feedKeys('qz');
    v.reset('two');
    expect(v.recording).toBeNull();
  });
});
