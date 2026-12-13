import { describe, expect, it } from 'vitest';
import { coach, coachTip } from '../src/learn/coach';
import { parseKeys } from '../src/vim';

describe('the habit coach', () => {
  it('turns runs of one key into a count', () => {
    expect(coachTip('jjjj', 'j')).toBe('jjjj: try 4j');
    expect(coachTip('lllllllllx', 'fax')).toBe('llllll…: try 9l');
    expect(coachTip(['<Down>', '<Down>', '<Down>'], 'G')).toBe('↓↓↓: try 3j');
    expect(coachTip('JJJ', '4J')).toBe('JJJ: try 4J');
    expect(coachTip('dddddd', '3dd')).toBe('dddddd: try 3dd');
    expect(coachTip('xxx', '3x')).toBe('xxx: try 3x');
    expect(coachTip('jj', 'jj')).toBeNull();
  });

  it("names the solution's word delete for a run of x", () => {
    expect(coachTip('xxxx', 'dw')).toBe('xxxx: try dw');
  });

  it('spots a selection that one operator does', () => {
    expect(coachTip('viwd', 'diw')).toBe('viwd: try diw');
    expect(coachTip('Vjd', 'dj')).toBe('Vjd: try dj');
    expect(coachTip('vi(cnew<Esc>', 'ci(new<Esc>')).toBe('vi(c: try ci(');
    expect(coachTip('vt;d', 'dt;')).toBe('vt;d: try dt;');
    // vjd is charwise and dj linewise: not the same edit
    expect(coachTip('vjd', 'vjd')).toBeNull();
  });

  it('spots two commands that one command does', () => {
    expect(coachTip('$a;<Esc>', 'A;<Esc>')).toBe('$a: try A');
    expect(coachTip('^i# <Esc>', 'I# <Esc>')).toBe('^i: try I');
    expect(coachTip('xiy<Esc>', 'ry')).toBe('xi: try s');
    expect(coachTip('deinew<Esc>', 'cenew<Esc>')).toBe('dei: try ce');
    expect(coachTip('Danew<Esc>', 'Cnew<Esc>')).toBe('Da: try C');
    expect(coachTip('ddOnew<Esc>', 'ccnew<Esc>')).toBe('ddO: try cc');
    expect(coachTip('bcwnew<Esc>', 'ciwnew<Esc>')).toBe('bcw: try ciw');
    expect(coachTip('A<CR>next<Esc>', 'onext<Esc>')).toBe('A⏎: try o');
  });

  it('spots a change typed twice where the dot would do', () => {
    expect(coachTip('A;<Esc>jA;<Esc>', 'A;<Esc>j.')).toBe('A;<Esc> twice: try .');
    expect(coachTip('dwwdw', 'dww.')).toBe('dw twice: try .');
    // a different change in between means the dot would repeat the wrong thing
    expect(coachTip('dwxdw', 'dwxdw')).toBeNull();
  });

  it('falls back to naming the key command when well over par', () => {
    expect(coachTip('bdwinew <Esc>', 'ciwnew<Esc>')).toBe('9 keys, par 7: try ciw…');
    expect(coachTip('webwex', 'fxx')).toBe('6 keys, par 3: try fx');
    // the player did use fx in the end, after wandering: nothing to name
    expect(coachTip('webwfx', 'fx')).toBeNull();
    expect(coachTip(':s/a/b/<CR>u:%s/a/b/g<CR>', ':%s/a/b/g<CR>')).toBeNull();
  });

  it('over par, points at the repeat or search the par leans on before a plain operator', () => {
    // Very, Very (g71): the idea missed is the star search and its repeats, not dw
    expect(coachTip(':%s/very //g<CR>', '*dwn.n.n.')).toBe('13 keys, par 9: try *');
  });

  it('names Normal-mode s by what it does, so it never reads as the :s just typed', () => {
    // sc-echo: the par substitutes with Normal-mode s and repeats with ; and the dot
    expect(coachTip(':s/-/, /g<CR>jIthe <Esc>j.', 'f-s, <Esc>;.jIthe <Esc>j.')).toBe('19 keys, par 17: try s (substitute a character)');
  });

  it('stays quiet when the keys were already tidy', () => {
    expect(coachTip('ciwnew<Esc>', 'ciwnew<Esc>')).toBeNull();
    expect(coachTip('', 'x')).toBeNull();
    expect(coachTip('wdw', 'wdw')).toBeNull();
  });

  it('keeps tips short', () => {
    for (const keys of ['jjjjjjjjjjjjjjjjjjjj', 'xxxxxxxxxxxxxxx', 'A;<Esc>jA;<Esc>', '$a;<Esc>', 'viwd'])
      expect((coachTip(keys, 'x') ?? '').length).toBeLessThanOrEqual(40);
  });

  it('prefers the biggest saving', () => {
    // jjjjjj saves 4; viwd saves 1
    expect(coach('viwdjjjjjj', 'x')).toEqual({ text: 'jjjjjj: try 6j', saves: 4 });
  });

  it('checks each tip against the buffer when it has one', () => {
    // at the end of a line, x keeps eating leftward but 3x stops: not the same edit
    const eol = { text: 'abc', cursor: { row: 0, col: 2 } };
    expect(coachTip('xxx', 'xxx')).toBe('xxx: try 3x');
    expect(coachTip('xxx', 'xxx', eol)).toBeNull();
    // in the middle of a word it is the same
    expect(coachTip('xxx', 'xxx', { text: 'abcdef', cursor: { row: 0, col: 1 } })).toBe('xxx: try 3x');
    // bcw is only ciw from inside a word
    const inside = { text: 'one two', cursor: { row: 0, col: 5 } };
    const start = { text: 'one two', cursor: { row: 0, col: 4 } };
    expect(coachTip('bcwX<Esc>', 'ciwX<Esc>', inside)).toBe('bcw: try ciw');
    expect(coachTip('bcwX<Esc>', 'ciwX<Esc>', start)).toBeNull();
    // walking: the counted motion must land on the same cell
    expect(coachTip('jjj', 'G', { text: 'a\nb\nc\nd', cursor: { row: 0, col: 0 } })).toBe('jjj: try 3j');
  });

  it('accepts tokens as well as notation', () => {
    expect(coachTip(parseKeys('$a;<Esc>'), 'A;<Esc>')).toBe('$a: try A');
  });

  it('under a rule, only suggests keys the rule allows (No dot, No counts)', () => {
    const shuffle = { text: 'north, south, east, west', cursor: { row: 0, col: 0 } };
    expect(coachTip('f,r;f,r;f,r;', ':s/,/;/g<CR>', shuffle)).toBe('r; twice: try .');
    const noDot = { ...shuffle, obeys: (keys: readonly string[]) => !keys.includes('.') };
    expect(coachTip('f,r;f,r;f,r;', ':s/,/;/g<CR>', noDot) ?? '').not.toMatch(/try \./);
    const lines = { text: 'a\nb\nc\nd\ne\nf', cursor: { row: 0, col: 0 } };
    expect(coachTip('JJJJJ', 'VGJ', lines)).toBe('JJJJJ: try 6J');
    const noCounts = { ...lines, obeys: (keys: readonly string[]) => !keys.some((k) => /^[1-9]$/.test(k)) };
    expect(coachTip('JJJJJ', 'VGJ', noCounts) ?? '').not.toMatch(/6J/);
  });
});

describe('the coach and the Undertext', () => {
  const TEXT = 'a cat\na cat\na cat\na cat';
  const start = { text: TEXT, cursor: { row: 0, col: 0 } };

  it('runs a command line typed line by line over a range instead', () => {
    expect(coachTip(':s/cat/dog/<CR>j:s/cat/dog/<CR>j:s/cat/dog/<CR>', ':.,+2s/cat/dog/<CR>', start)).toBe(':s… on 3 lines: try :.,+2s…');
    expect(coachTip(':norm A;<CR>j:norm A;<CR>', ':.,+1norm A;<CR>', start)).toBe(':norm… on 2 lines: try :.,+1norm…');
    const t = coach(':s/cat/dog/<CR>+:s/cat/dog/<CR>', ':.,+1s/cat/dog/<CR>', start)!;
    expect(t.saves).toBe(parseKeys(':s/cat/dog/<CR>+:s/cat/dog/<CR>').length - parseKeys(':.,+1s/cat/dog/<CR>').length);
  });

  it('never offers the dot for a command line (the dot repeats no command line)', () => {
    expect(coachTip(':s/cat/dog/<CR>j:s/cat/dog/<CR>', ':.,+1s/cat/dog/<CR>')).not.toMatch(/try \.$/);
  });

  it('leaves alone command lines that move lines, and ranges already typed', () => {
    // :d then j skips a line each time: a range would delete different lines
    expect(coachTip(':d<CR>j:d<CR>', ':d<CR>j:d<CR>', start)).toBeNull();
    expect(coachTip(':.,+1s/cat/dog/<CR>', ':.,+1s/cat/dog/<CR>', start)).toBeNull();
  });
});
