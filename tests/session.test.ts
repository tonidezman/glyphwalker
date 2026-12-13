import { describe, expect, it } from 'vitest';
import { EditSession } from '../src/ui/session';
import { parseKeys } from '../src/vim';

const play = (s: EditSession, keys: string) => {
  let ex: string | null = null;
  for (const k of parseKeys(keys)) ex = s.feed(k).ex ?? ex;
  return ex;
};

describe('EditSession key accounting', () => {
  it('host commands that change nothing are free', () => {
    const s = new EditSession('foo', { row: 0, col: 0 });
    expect(play(s, ':hint<CR>')).toBe('hint');
    expect(s.keys).toBe(0);
    expect(s.log).toEqual([]);
  });

  it('an open command line is not counted until it runs', () => {
    const s = new EditSession('foo', { row: 0, col: 0 });
    play(s, 'x:hin');
    expect(s.cmdKeys).toBe(4);
    expect(s.keys - s.cmdKeys).toBe(1);
    expect(s.settledLog).toEqual(['x']);
    play(s, 't<CR>');
    expect([s.keys, s.cmdKeys]).toEqual([1, 0]);
    expect(s.settledLog).toEqual(['x']);
    // a search is a motion: its keys count as they are typed
    play(s, '/o');
    expect(s.cmdKeys).toBe(0);
    expect(s.settledLog).toEqual(['x', '/', 'o']);
  });

  it('a command line that edits the buffer is paid for, even if it ends in an unknown command', () => {
    const s = new EditSession('foo(foo, foo)', { row: 0, col: 0 });
    const keys = ':s/foo/bar/g|zz<CR>';
    play(s, keys);
    expect(s.vim.getText()).toBe('bar(bar, bar)');
    expect(s.keys).toBe(parseKeys(keys).length);
  });

  it('a command line that runs a real command before an unknown one is paid for, even when text and cursor stay', () => {
    // `:y|zz` yanks the line, then hands back `zz`: the yank is real work (a free register for golf and battles)
    const s = new EditSession('alpha\nbeta', { row: 0, col: 0 });
    expect(play(s, ':y|zz<CR>')).toBe('zz');
    expect(s.vim.register('"')?.text).toBe('alpha\n');
    expect(s.keys).toBe(parseKeys(':y|zz<CR>').length);
    expect(s.log).toEqual(parseKeys(':y|zz<CR>'));
    expect(s.refunded).toBe(0);
    const named = new EditSession('alpha\nbeta', { row: 0, col: 0 });
    play(named, ':y a|zz<CR>');
    expect(named.keys).toBe(parseKeys(':y a|zz<CR>').length);
    // the search and substitute patterns are real work too
    const sub = new EditSession('word', { row: 0, col: 0 });
    play(sub, ':s/w/w/|zz<CR>');
    expect(sub.keys).toBe(parseKeys(':s/w/w/|zz<CR>').length);
    // a host command alone is still free, however it is spaced, and says how many keys it handed back
    const host = new EditSession('alpha', { row: 0, col: 0 });
    play(host, ':  hint <CR>');
    expect([host.keys, host.refunded]).toEqual([0, 9]);
    play(host, 'x');
    expect([host.keys, host.refunded]).toEqual([1, 0]);
    play(host, ':hint<C-j>');
    expect(host.keys).toBe(1);
  });

  it('withdrawCmdline closes an open : line without running it and hands back its keys, the : included', () => {
    const s = new EditSession('foo', { row: 0, col: 0 });
    play(s, 'x:s/o/0/g');
    expect(s.withdrawCmdline()).toBe(8);
    expect(s.vim.mode).toBe('normal');
    expect(s.vim.getText()).toBe('oo');
    expect([s.keys, s.log, s.cmdKeys]).toEqual([1, ['x'], 0]);
    // nothing open, nothing to hand back
    expect(s.withdrawCmdline()).toBe(0);
    // a search is a motion, not a line to withdraw
    play(s, '/o');
    expect(s.withdrawCmdline()).toBe(0);
    play(s, '<Esc>');
    // a Ctrl-V still waiting for its key does not keep the line open
    const literal = new EditSession('foo', { row: 0, col: 0 });
    play(literal, ':s/o<C-v>');
    expect(literal.withdrawCmdline()).toBe(5);
    expect([literal.vim.mode, literal.keys]).toEqual(['normal', 0]);
    // a count typed before the colon was a Normal-mode key: it stays paid
    const counted = new EditSession('a\nb\nc', { row: 0, col: 0 });
    play(counted, '2:s/a/b/');
    expect(counted.withdrawCmdline()).toBe(7);
    expect([counted.keys, counted.log]).toEqual([1, ['2']]);
    // and a counted host command is still paid for in full, as before
    const host = new EditSession('a\nb\nc', { row: 0, col: 0 });
    play(host, '2:hint<CR>');
    expect(host.keys).toBe(parseKeys('2:hint<CR>').length);
  });

  it('a command line that only moves the cursor is paid for too', () => {
    const s = new EditSession('a\nb\nc', { row: 0, col: 0 }, true);
    const keys = ':3|zz<CR>';
    play(s, keys);
    expect(s.vim.cursor.row).toBe(2);
    expect(s.keys).toBe(parseKeys(keys).length);
  });

  it('counts undos and redos, but not u as a Visual case change or a motion argument', () => {
    const s = new EditSession('abc abc', { row: 0, col: 0 });
    play(s, 'xu<C-r>');
    expect(s.undos).toBe(2);
    play(s, 'vu<Esc>fu2u');
    expect(s.undos).toBe(3);
    play(s, ':undo<CR>');
    expect(s.undos).toBe(4);
  });

  it('counts bells; restart() clears both counters, restart(true) keeps them', () => {
    const s = new EditSession('abc', { row: 0, col: 0 });
    play(s, 'hxu');
    expect(s.bells).toBe(1);
    s.restart(true);
    expect([s.bells, s.undos]).toEqual([1, 1]);
    s.restart();
    expect([s.bells, s.undos]).toEqual([0, 0]);
  });

  it('restart(true) keeps the keys already spent; restart() forgets them', () => {
    const s = new EditSession('abc', { row: 0, col: 0 });
    play(s, 'xx');
    s.restart(true);
    expect(s.vim.getText()).toBe('abc');
    expect(s.keys).toBe(2);
    play(s, 'x');
    expect(s.keys).toBe(3);
    s.restart();
    expect(s.keys).toBe(0);
  });
});
