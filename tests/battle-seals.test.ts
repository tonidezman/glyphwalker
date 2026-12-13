import { describe, expect, it } from 'vitest';
import type { Challenge } from '../src/battle/challenges';
import { HEISTS } from '../src/battle/encounters/act2/owl';
import { modSeal } from '../src/battle/encounters/mods';
import { Round, type RoundEvent } from '../src/battle/encounters/round';
import { SEALS } from '../src/battle/encounters/seals';
import type { RoundPlan, Seal } from '../src/battle/encounters/types';
import { rules, type BattleRules } from '../src/rules';
import { parseKeys } from '../src/vim';

const pace = { base: 5, perKey: 1.5 };
const medium = rules('medium').battle;
const easy = rules('easy').battle;

const plan = (ch: Challenge, o: Partial<RoundPlan> = {}): RoundPlan => ({
  type: 'duel',
  ch,
  timing: 'clock',
  seal: null,
  hydra: null,
  phase: null,
  phaseNo: 0,
  phases: 0,
  lesson: [],
  demo: null,
  shown: false,
  ...o,
});

const open: Challenge = { kind: 'edit', prompt: '', text: 'The quick brrown fox\njumps over\nthe lazy dog.', target: 'unreachable', cursor: { row: 0, col: 0 }, solution: '' };

/** Plays `keys` under a seal (or a fight's ban): which keys were refused, and the round. */
function play(keys: string, o: { seal?: Seal; ban?: Seal; heist?: boolean; tally?: boolean; r?: BattleRules; ch?: Challenge } = {}) {
  const rd = new Round(plan(o.ch ?? open, { seal: o.seal ?? null, ban: o.ban ?? null, heist: o.heist, tally: o.tally }), o.r ?? medium, pace);
  const refused: string[] = [];
  for (const k of parseKeys(keys)) {
    const ev: RoundEvent[] = rd.key(k);
    if (ev.some((e) => e.t === 'bell' && e.msg)) refused.push(k);
  }
  return { rd, refused };
}

const blot = (deny: string[], name: string) => modSeal({ deny, sealName: name })!;

describe('seals jam the keys that do the same job', () => {
  it('the Sideways Seal jams Space, Backspace and Ctrl-H, and the arrows where arrows are allowed', () => {
    const { rd, refused } = play('l <BS><C-h>', { seal: SEALS.sideways });
    expect(refused).toEqual(['l', ' ', '<BS>', '<C-h>']);
    expect(rd.vim.cursor).toEqual({ row: 0, col: 0 });
    expect(play('<Right><Left>', { seal: SEALS.sideways, r: easy }).refused).toEqual(['<Right>', '<Left>']);
    // typed text, an argument and Insert-mode Backspace stay free
    const free = play('f A x<BS>y<Esc>', { seal: SEALS.sideways });
    expect(free.refused).toEqual([]);
    expect(free.rd.vim.lines[0]).toBe('The quick brrown fox y');
  });

  it('the Stone Seal jams Del, in Normal and Visual mode', () => {
    const { rd, refused } = play('fr<Del>vl<Del>', { seal: SEALS.stone });
    expect(refused).toEqual(['<Del>', '<Del>']);
    expect(rd.vim.lines[0]).toBe('The quick brrown fox');
  });

  it('a two-key command doing a jammed job is jammed: gp, gP, g*, g#, gv', () => {
    expect(play('yygpgP', { ban: blot(['p', 'P'], 'Empty Hands') }).refused).toEqual(['p', 'P']);
    expect(play('g*g#', { ban: blot(['/', '?', '*', '#', 'n', 'N'], 'Dark Lantern') }).refused).toEqual(['*', '#']);
    // (a refused key is not fed: the g it followed still waits, so Esc clears it)
    expect(play('v<Esc>gv<Esc><C-q>', { ban: blot(['v', 'V', '<C-v>'], 'Blind Eye') }).refused).toEqual(['v', 'v', '<C-q>']);
    // gu is an operator, not an undo
    expect(play('guiw', { ban: blot(['u', 'U', '<C-r>'], 'Indelible') }).refused).toEqual([]);
  });

  it('Short Leash jams Home and End, but not the 0 of a count', () => {
    const leash = blot(['0', '^', '$'], 'Short Leash');
    expect(play('<End><Home>', { ban: leash }).refused).toEqual(['<End>', '<Home>']);
    const { rd, refused } = play('10l', { ban: leash });
    expect(refused).toEqual([]);
    expect(rd.vim.cursor.col).toBe(10);
  });

  it('Numb Fingers jams a count after an operator too, never a digit typed as an argument', () => {
    const numb = blot(['1', '2', '3', '4', '5', '6', '7', '8', '9'], 'Numb Fingers');
    const { rd, refused } = play('d3<Esc>"a2yy', { ban: numb });
    expect(refused).toEqual(['3', '2']);
    expect(rd.vim.lines[0]).toBe('The quick brrown fox');
    expect(play('f3r2"3yy:2<CR>d0', { ban: numb }).refused).toEqual([]);
  });

  it('a command line doing a jammed job is jammed: :undo, :redo, :put, and the keys of :normal (also under :g)', () => {
    const indelible = blot(['u', 'U', '<C-r>'], 'Indelible');
    const undo = play('x:u<CR>', { ban: indelible });
    expect(undo.refused).toEqual(['<CR>']);
    expect(undo.rd.vim.lines[0]).toBe('he quick brrown fox');
    expect(play(':undo<CR><Esc>:redo<CR><Esc>:red<CR><Esc>:norm u<CR>', { ban: indelible }).refused).toEqual(['<CR>', '<CR>', '<CR>', '<CR>']);
    const hands = blot(['p', 'P'], 'Empty Hands');
    expect(play('yy:put<CR><Esc>:pu<CR><Esc>:2pu! a<CR><Esc>:norm p<CR>', { ban: hands }).refused).toEqual(['<CR>', '<CR>', '<CR>', '<CR>']);
    const mute = blot(['.'], 'Mute Dot');
    const dot = play('x:norm .<CR><Esc>:%norm! .<CR><Esc>:g/o/norm .<CR><Esc>:norm.<CR>', { ban: mute });
    expect(dot.refused).toEqual(['<CR>', '<CR>', '<CR>', '<CR>']);
    expect(dot.rd.vim.lines).toEqual(['he quick brrown fox', 'jumps over', 'the lazy dog.']);
    // typed text in a :normal, a pattern, and a command doing other work are fine
    const fine = play(':norm A.<CR>:s/\\./!/<CR>:g/o/s/o/0/<CR>', { ban: mute });
    expect(fine.refused).toEqual([]);
    expect(play(':norm 3x<CR>', { ban: blot(['3'], 'Numb') }).refused).toEqual(['<CR>']);
    expect(play(':norm lx<CR>', { seal: SEALS.sideways }).refused).toEqual(['<CR>']);
  });

  it('Dark Lantern jams a search typed as a line address', () => {
    const dark = blot(['/', '?', '*', '#', 'n', 'N'], 'Dark Lantern');
    expect(play(':/lazy<CR><Esc>:?jumps?<CR>', { ban: dark }).refused).toEqual(['<CR>', '<CR>']);
    expect(play(':3<CR>:s/o/0/g<CR>', { ban: dark }).refused).toEqual([]);
  });

  it('a register played as a macro is checked key by key', () => {
    const ch: Challenge = { ...open, text: 'x marks\nthe spot' };
    // `"ayy` copies "x marks", whose x would run as a command
    expect(play('"ayyj@a', { seal: SEALS.stone, ch }).refused).toEqual(['a']);
    expect(play('qbiab<Esc>q@b', { seal: SEALS.stone, ch }).refused).toEqual([]);
  });
});

describe('the heist', () => {
  const motto = HEISTS.find((h) => h.id === 'owl.motto')!;

  it(':put needs a named register too, and so do :normal and macros', () => {
    for (const keys of ['yyG:pu<CR>', 'yyG:put<CR>', 'yyG:norm p<CR>', 'yyG:pu "<CR>']) {
      const { rd, refused } = play(keys, { heist: true, ch: motto });
      expect(refused, keys).toEqual(['<CR>']);
      expect(rd.vim.getText(), keys).toBe(motto.text);
    }
    expect(play('"ayyG:pu a<CR>', { heist: true, ch: motto }).refused).toEqual([]);
    const ch: Challenge = { ...open, text: 'p\nq' };
    expect(play('"ayyyyj@a', { heist: true, ch }).refused).toEqual(['a']);
  });

  it('Ctrl-R literally (Ctrl-R Ctrl-O ", Ctrl-R Ctrl-R ") still names the unnamed register', () => {
    const { rd, refused } = play('yiwA<C-r><C-o>"<C-r><C-r>"<C-r><C-p>"<Esc>', { heist: true });
    expect(refused).toEqual(['"', '"', '"']);
    expect(rd.vim.lines[0]).toBe('The quick brrown fox');
  });
});

describe('a key doing another key\'s job counts as that key', () => {
  it('for the Tally Crab: l, Space, l is the same step a third time', () => {
    const { rd, refused } = play('l l3j3<C-n>3j', { tally: true, ch: { ...open, text: Array.from({ length: 12 }, () => 'abcdef').join('\n') } });
    expect(refused).toEqual(['l', 'j']);
    expect(rd.vim.cursor).toEqual({ row: 6, col: 2 });
  });
});
