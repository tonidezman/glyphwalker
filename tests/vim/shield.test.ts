import { describe, expect, it } from 'vitest';
import { parseKeys } from '../../src/vim';
import { run } from './helpers';

const TEXT = ['alpha beta', 'gamma delta', 'epsilon'];
const AFTER_X = ['lpha beta', 'gamma delta', 'epsilon'];

/**
 * Real Vim commands the emulator does not implement must ring the bell, say
 * why, change nothing, and use up all of their keys: the `x` typed afterwards
 * has to be an ordinary `x`, not part of a half-read command.
 */
describe('unsupported commands are refused as a whole', () => {
  it.each<[string, RegExp]>([
    ['gqip', /^gq \(format lines\)/],
    ['gwap', /^gw /],
    ['g@j', /^g@ /],
    ['=G', /^= \(re-indent\)/],
    ['==', /^= /],
    ['=ip', /^= /],
    ['zfj', /^zf \(folding\)/],
    ['zfip', /^zf /],
    ['"*yy', /clipboard register \*/],
    ['"+p', /clipboard register \+/],
    ['"%p', /file name register %/],
    ['"=5*5<CR>p', /expression register/],
    ['U', /^U \(undo line\)/],
    ['K', /^K /],
    ['Q', /^Q \(Ex mode\)/],
    ['[[', /^\[\[ /],
    [']]', /^\]\] /],
    ['d]m', /^\]m /],
    ['g0', /screen-line motion/],
    ['dg$', /screen-line motion/],
    ['gd', /go to definition/],
    ['gh', /Select mode/],
    ['g<C-a>', /Visual selection/],
    ['<C-w>j', /Window commands/],
    ['<C-w><C-w>', /Window commands/],
    ['q:', /command-line window/],
    ['!jsort<CR>', /Filtering through an external command/],
    ['!!tr a b<CR>', /Filtering/],
    [':.!sort<CR>', /Filtering/],
    [':s/a/b/gc<CR>', /The c flag/],
    [':s/a/\\=1/<CR>', /\\= \(an expression as replacement\)/],
    [':sort x<CR>', /:sort x/],
    [':<Left><Esc>', /^$/],
    [':<Tab><Esc>', /^$/],
  ])('%s', (keys, message) => {
    const r = run(TEXT, keys);
    expect(r.result.bell).toBe(true);
    expect(r.lines).toEqual(TEXT);
    expect(r.mode).toBe('normal');
    if (message.source !== '^$') expect(r.vim.message).toMatch(message);
    expect(run(TEXT, keys + 'x').lines).toEqual(AFTER_X);
  });

  it.each<[string, RegExp]>([
    ['vgq', /^gq /],
    ['v=', /^= /],
    ['vzf', /^zf /],
  ])('%s keeps the Visual selection', (keys, message) => {
    const r = run(TEXT, keys);
    expect(r.result.bell).toBe(true);
    expect(r.vim.message).toMatch(message);
    expect(r.lines).toEqual(TEXT);
    expect(r.mode).toBe('visual');
    expect(run(TEXT, keys + '<Esc>x').lines).toEqual(AFTER_X);
  });

  it('opens the command line for ! like Vim, then refuses the filter', () => {
    const r = run(TEXT, '!j');
    expect(r.mode).toBe('cmdline');
    expect(r.vim.cmdline).toBe(':.,.+1!');
    expect(run(TEXT, '!!').vim.cmdline).toBe(':.!');
    expect(run(TEXT, 'Vj!').vim.cmdline).toBe(":'<,'>!");
  });

  it('asks for the "= expression, then refuses the command that uses it', () => {
    const r = run(TEXT, '"=');
    expect(r.mode).toBe('cmdline');
    expect(r.vim.cmdline).toBe('=');
    const done = run(TEXT, '"=1+1<CR>');
    expect(done.mode).toBe('normal');
    expect(done.vim.pending).toBe('"=');
    expect(run(TEXT, '"=1+1<Esc>p').result.bell).toBe(true);
  });
});

describe('unsupported Insert-mode keys use up their arguments', () => {
  it.each<[string, string, RegExp]>([
    ['A<C-k>a:z<Esc>', 'alpha betaz', /Digraphs/],
    ['A<C-x><C-n>z<Esc>', 'alpha betaz', /Ctrl-X completion/],
    ['A<C-x>z<Esc>', 'alpha betaz', /Ctrl-X completion/],
    ['A<C-g>uz<Esc>', 'alpha betaz', /Ctrl-G/],
    ['A<C-n>z<Esc>', 'alpha betaz', /Completion/],
    ['A<C-r>=1+1<CR>z<Esc>', 'alpha betaz', /expression register/],
  ])('%s', (keys, first, message) => {
    const r = run(TEXT, keys);
    expect(r.result.bell).toBe(true);
    expect(r.lines[0]).toBe(first);
    expect(r.mode).toBe('normal');
    // The message shows up while the keys are typed.
    const v = run(TEXT, '').vim;
    const shown: string[] = [];
    for (const tok of parseKeys(keys)) {
      v.feed(tok);
      if (v.message) shown.push(v.message);
    }
    expect(shown.join(' | ')).toMatch(message);
  });

  it('a dot repeat of an insert with a refused key does not open a prompt', () => {
    const r = run(['ab', 'ab'], 'A<C-r>=x<CR>!<Esc>j.');
    expect(r.lines).toEqual(['ab!', 'ab!']);
    expect(r.mode).toBe('normal');
  });
});
