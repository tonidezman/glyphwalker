import { describe, expect, it } from 'vitest';
import { Vim } from '../../src/vim';
import { run } from './helpers';

// The buffer may not grow past 10,000 lines or 1,000,000 characters: a command that would is refused
// with Vim's E1240 before anything is built, and nothing throws on the way (no argument spreads that
// overflow the stack, no strings past the engine's maximum length).
const E1240 = 'E1240: Resulting text too long';

function size(vim: Vim): number {
  return vim.lines.reduce((n, l) => n + l.length + 1, 0);
}

describe('E1240: resulting text too long', () => {
  it.each([
    ['a', 'yy99999p'],
    ['a', 'yy99999P'],
    ['a', 'yy10000p'],
    ['abcdefghijk', 'y$99999p'],
    ['abcdefghijk', 'y$99999gp'],
    ['abc\ndef', 'yjVj99999p'],
    ['abc\ndef', 'yjvj99999p'],
    ['abcdefghijk\nabcdefghijk', '<C-v>j$y<C-v>j99999p'],
    ['abcdefghijk\nabcdefghijk', '<C-v>j$y99999p'],
    ['a', '99999o<Esc>'],
    ['a', '99999Oab<Esc>'],
  ])('%j %s', (text, keys) => {
    let r!: ReturnType<typeof run>;
    expect(() => {
      r = run(text, keys);
    }).not.toThrow();
    expect(r.vim.message).toBe(E1240);
    expect(r.result.bell).toBe(true);
    expect(r.vim.lines.length).toBeLessThanOrEqual(10000);
    expect(r.mode).toBe('normal');
  });

  it('refuses a put that would make a line too long, without throwing', () => {
    const vim = new Vim({ text: 'a' });
    vim.feedKeys('9999ia<Esc>0y$');
    const before = vim.getText();
    expect(() => vim.feedKeys('99999p')).not.toThrow();
    expect(vim.message).toBe(E1240);
    expect(vim.getText()).toBe(before);
    // the key after it runs normally
    expect(vim.feedKeys('x').bell).toBe(false);
  });

  it('still puts what fits, as Vim does', () => {
    expect(run('a', 'yy5000p').lines).toHaveLength(5001);
    expect(run('ab', 'yl9999p').lines[0]).toHaveLength(10001);
    expect(run('a', '5000o<Esc>').lines).toHaveLength(5001);
  });

  it('stops a doubling :global in a few steps instead of growing without end', () => {
    const vim = new Vim({ text: 'a\nb' });
    const t0 = performance.now();
    vim.feedKeys(':g/^/t.<CR>10@:');
    for (let i = 0; i < 5; i++) vim.feedKeys('@:');
    expect(performance.now() - t0).toBeLessThan(3000);
    expect(vim.lines.length).toBeLessThanOrEqual(10000);
    expect(vim.message).toBe(E1240);
  });

  it('bounds :s that multiplies lines or text', () => {
    const vim = new Vim({ text: 'ab\ncd' });
    vim.feedKeys(':%s/$/\\r/<CR>');
    for (let i = 0; i < 20; i++) vim.feedKeys('@:');
    expect(vim.lines.length).toBeLessThanOrEqual(10000);
    const w = new Vim({ text: 'ab' });
    w.feedKeys(':s/.*/&&/<CR>');
    for (let i = 0; i < 30; i++) w.feedKeys('@:');
    expect(size(w)).toBeLessThanOrEqual(1_000_000);
    expect(w.message).toBe(E1240);
  });

  it('bounds Insert-mode CTRL-R, register appends and the command line', () => {
    const vim = new Vim({ text: 'xy' });
    vim.feedKeys('y$qqA<C-r>"<Esc>0y$q');
    expect(() => vim.feedKeys('40@q')).not.toThrow();
    expect(size(vim)).toBeLessThanOrEqual(1_000_000);
    expect(vim.message).toBe(E1240);
    // as after any error in Insert mode, the rest of the macro is dropped and Insert mode goes on
    expect(vim.mode).toBe('insert');

    const app = new Vim({ text: 'x'.repeat(5000) });
    expect(() => app.feedKeys('qa"Ay$q300@a')).not.toThrow();
    expect(app.register('a')!.text.length).toBeLessThanOrEqual(1_000_000);

    const cmd = new Vim({ text: 'x'.repeat(5000) });
    cmd.feedKeys('y$:');
    expect(() => {
      for (let i = 0; i < 300; i++) cmd.feedKeys('<C-r>"');
    }).not.toThrow();
    expect(cmd.cmdline!.length).toBeLessThanOrEqual(1_000_001);
  });

  it('bounds a shift by a huge count', () => {
    const r = run(Array(20).fill('x'), 'VG99999>');
    expect(r.vim.message).toBe(E1240);
    expect(r.lines).toEqual(Array(20).fill('x'));
  });

  it('bounds a counted insert and a block insert copied to many rows', () => {
    const r = run('a', 'y$999ia<C-r>"<C-r>"<C-r>"<Esc>');
    expect(r.result.bell).toBe(false);
    const big = run(Array(5000).fill('ab'), '<C-v>G999Ixxxxxxxxx<Esc>');
    expect(big.vim.message).toBe(E1240);
    expect(size(big.vim)).toBeLessThanOrEqual(1_000_000);
  });
});
