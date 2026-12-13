import { describe, expect, it } from 'vitest';
import type { Challenge } from '../src/battle/challenges';
import { Encounter } from '../src/battle/encounters/encounter';
import { HYDRAS } from '../src/battle/encounters/hydras';
import { memoryMet } from '../src/battle/encounters/lessons';
import { Round, type RoundEvent } from '../src/battle/encounters/round';
import type { RoundPlan } from '../src/battle/encounters/types';
import { rng } from '../src/core/util';
import { rules, type BattleRules } from '../src/rules';
import { parseKeys } from '../src/vim';

const pace = { base: 5, perKey: 1.5 };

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

/** Types `keys` the way the scene does: an ex event for `:e!` restarts the round. */
const type = (rd: Round, keys: string) => {
  const ev: RoundEvent[] = [];
  for (const k of parseKeys(keys)) {
    const out = rd.key(k);
    ev.push(...out);
    for (const e of out) if (e.t === 'ex' && e.cmd === 'e!') rd.restart();
  }
  return ev;
};

const tiny: Challenge = {
  kind: 'edit',
  prompt: 'Close the line.',
  text: 'abc',
  target: 'abc;',
  cursor: { row: 0, col: 0 },
  solution: 'A;<Esc>',
  id: 'test.tiny',
};

describe('free keys and host commands (Loop Charm+: q, @ and : start free)', () => {
  const loop = (b: BattleRules) => new Round(plan(tiny, { free: ['q', '@', ':'] }), b, pace);

  it('a host command typed after a free : costs nothing, and never less than nothing', () => {
    const rd = loop(rules('hard').battle);
    type(rd, ':foo<CR>:foo<CR>:hint<CR>');
    expect(rd.keys).toBe(0);
    // a sloppy solve stays sloppy: 10 keys typed for a par of 3 is past twice par
    const sloppy = loop(rules('hard').battle);
    type(sloppy, ':foo<CR>'.repeat(9));
    expect(type(sloppy, 'xuxuxulA;<Esc>')).toContainEqual({ t: 'solved' });
    expect(sloppy.keys).toBe(10);
    expect(sloppy.verdict().crit).toBe(false);
  });

  it('a real command line still gets its free :', () => {
    const rd = loop(rules('medium').battle);
    type(rd, ':s/$/;/<CR>');
    expect(rd.done).toBe(true);
    expect(rd.keys).toBe(parseKeys(':s/$/;/<CR>').length - 1);
  });

  it('an open command line is not counted until it runs, its free : included', () => {
    const rd = loop(rules('medium').battle);
    type(rd, 'x:');
    expect(rd.settledKeys).toBe(1);
    type(rd, 'hin');
    expect(rd.settledKeys).toBe(1);
    type(rd, 't<CR>');
    expect([rd.keys, rd.settledKeys]).toEqual([1, 1]);
    // without free keys the open line is left out the same way
    const plainRd = new Round(plan(tiny), rules('medium').battle, pace);
    type(plainRd, 'x:hi');
    expect([plainRd.keys, plainRd.settledKeys]).toEqual([4, 1]);
  });

  it('Hardcore strikes by the true count: a free : refunded with its host command is not a discount', () => {
    const b = rules('hardcore').battle;
    const rd = loop(b);
    type(rd, ':foo<CR>'.repeat(6));
    expect(rd.keys).toBe(0);
    // par 3, strike past 6: seven real keys strike once, whatever host commands came first
    const ev = type(rd, 'xxuuxxu');
    expect(ev.filter((e) => e.t === 'strike')).toHaveLength(1);
  });
});

describe('a reflexive Esc', () => {
  it('in Normal mode with nothing pending is a no-op, so a round neither charges nor logs it', () => {
    const rd = new Round(plan(tiny, { budget: 5 }), rules('medium').battle, pace);
    const ev = type(rd, '<Esc><Esc><Esc>A;<Esc>');
    expect(ev).toContainEqual({ t: 'solved' });
    expect(ev.filter((e) => e.t === 'strike')).toHaveLength(0);
    expect(rd.keys).toBe(3);
    expect(rd.session.log).toEqual(['A', ';', '<Esc>']);
    expect(rd.verdict().crit).toBe(true);
    // an Esc that cancels something (a count, an operator) is a real key, as is the Esc that leaves Insert mode
    const counted = new Round(plan(tiny), rules('medium').battle, pace);
    type(counted, '2<Esc>d<Esc>');
    expect(counted.keys).toBe(4);
  });

  it('still counts in golf, where every keystroke is the score', async () => {
    const { EditSession } = await import('../src/ui/session');
    const s = new EditSession('abc', { row: 0, col: 0 });
    for (const k of ['<Esc>', 'x']) s.feed(k);
    expect(s.keys).toBe(2);
  });
});

describe('hydra heads', () => {
  it('a free :e! (Easy) starts the hydra over: no heads left over in the footer', () => {
    const h = HYDRAS[0];
    const ch: Challenge = { kind: 'edit', prompt: h.prompt, text: h.text, target: h.target, cursor: h.cursor, solution: h.solution, best: h.best, id: h.id };
    const rd = new Round(plan(ch, { type: 'hydra', hydra: h }), rules('easy').battle, pace);
    const grown = type(rd, h.lineByLine);
    expect(grown.some((e) => e.t === 'head')).toBe(true);
    expect(rd.heads).toBeGreaterThan(0);
    type(rd, ':e!<CR>');
    expect(rd.keys).toBe(0);
    expect(rd.vim.getText()).toBe(h.text);
    expect(rd.heads).toBe(0);
    // Medium's :e! keeps the count, and with it the heads already grown
    const m = new Round(plan(ch, { type: 'hydra', hydra: h }), rules('medium').battle, pace);
    type(m, h.lineByLine);
    const heads = m.heads;
    type(m, ':e!<CR>');
    expect(m.heads).toBe(heads);
  });
});

describe('boss-file wounds', () => {
  const phaseOne = (b: BattleRules) => {
    const enc = new Encounter({ kind: 'beetle', warden: true, rules: { ...b, lessons: false }, met: memoryMet(), r: rng(1) });
    const p = enc.next();
    expect(p.phase?.kind).toBe('edit');
    return new Round(p, b, pace);
  };
  const scored = (ev: RoundEvent[]) => ev.reduce((n, e) => n + (e.t === 'wounds' ? e.scored : 0), 0);

  it('score a wound once per phase: undo, redo and :e! cannot farm it', () => {
    const rd = phaseOne(rules('medium').battle);
    // the first wound: a missing comma on line 1
    const first = type(rd, 'A,<Esc>');
    expect(first).toContainEqual({ t: 'wounds', open: 2, delta: -1, scored: 1 });
    const again = type(rd, 'u<C-r>'.repeat(10));
    expect(again.filter((e) => e.t === 'wounds' && e.delta < 0)).toHaveLength(10);
    expect(scored(again)).toBe(0);
    expect(rd.open).toBe(2);
    // :e! reopens it; closing it again scores nothing either
    const reset = type(rd, ':e!<CR>A,<Esc>');
    expect(scored(reset)).toBe(0);
    // a wound closed for the first time still scores
    expect(scored(type(rd, '2j03wex'))).toBe(1);
  });
});

/** A challenge whose teaching line is far longer than its best (as the Overwriter's last phase is). */
const verbose: Challenge = {
  kind: 'edit',
  prompt: 'Close every line.',
  text: 'a\nb\nc\nd\ne\nf',
  target: 'a;\nb;\nc;\nd;\ne;\nf;',
  cursor: { row: 0, col: 0 },
  solution: 'A;<Esc>jA;<Esc>jA;<Esc>jA;<Esc>jA;<Esc>jA;<Esc>',
  best: ':%s/$/;<CR>',
  id: 'test.verbose',
};

describe('a ghost race is timed by the line criticals are judged against', () => {
  it('teaching modes size the clock by par, and the ghost types its shorter line across all of it', () => {
    const b = rules('medium').battle;
    const rd = new Round(plan(verbose, { timing: 'ghost' }), b, pace);
    const par = parseKeys(verbose.solution).length;
    const ghost = parseKeys(verbose.best!).length;
    expect(rd.par).toBe(par);
    expect(rd.clockMax).toBeCloseTo(pace.base + pace.perKey * par);
    rd.tick(b.grace);
    // the ghost finishes exactly as the clock runs out, never before
    rd.tick(rd.clockMax - 0.01);
    expect(rd.ghostTyped).toBe(ghost - 1);
    expect(rd.tick(0.02)).toBe(true);
    expect(rd.ghostTyped).toBe(ghost);
  });

  it('Hard judges against the best line, so its race is unchanged', () => {
    const b = rules('hard').battle;
    const rd = new Round(plan(verbose, { timing: 'ghost' }), b, pace);
    const ghost = parseKeys(verbose.best!).length;
    expect(rd.clockMax).toBeCloseTo(pace.base + pace.perKey * ghost);
    rd.tick(rd.graceMax);
    rd.tick(pace.base + pace.perKey + 0.001);
    expect(rd.ghostTyped).toBe(1);
  });
});

describe('Hard and Hardcore never punish the taught line', () => {
  it('a solve with the teaching solution does not regrow the bug on Hard', () => {
    const rd = new Round(plan(verbose), rules('hard').battle, pace);
    expect(rd.par).toBe(parseKeys(verbose.best!).length);
    const ev = type(rd, verbose.solution);
    expect(ev).toContainEqual({ t: 'solved' });
    const v = rd.verdict();
    expect(v.crit).toBe(false);
    expect(v.regrow).toBe(false);
    // past twice the longer of the two it still does
    const sloppy = new Round(plan(verbose), rules('hard').battle, pace);
    type(sloppy, 'xu'.repeat(13) + verbose.solution);
    expect(sloppy.verdict().regrow).toBe(true);
  });

  it("Hardcore's strike budget leaves room for the teaching solution", () => {
    const ev = type(new Round(plan(verbose), rules('hardcore').battle, pace), verbose.solution);
    expect(ev.filter((e) => e.t === 'strike')).toHaveLength(0);
    expect(ev).toContainEqual({ t: 'solved' });
  });
});

describe('a par line that needs a jammed key (a Gauntlet blot over a boss file)', () => {
  const shout: Challenge = { kind: 'edit', prompt: '', text: 'abc def', target: 'abc DEF', cursor: { row: 0, col: 0 }, solution: '$bgUiw', id: 'test.shout' };
  const ban = { id: 'mods', name: 'Short Leash', keys: ['0', '^', '$'] };

  it('is flagged, gets a longer clock and a wider critical allowance', () => {
    const b = rules('medium').battle;
    const open = new Round(plan(shout), b, pace);
    const jammed = new Round(plan(shout, { ban }), b, pace);
    expect(open.parJammed).toBe(false);
    expect(jammed.parJammed).toBe(true);
    expect(jammed.clockMax).toBeCloseTo(open.clockMax * 1.25);
    // par is 6 (`$bgUiw`): with the blot, up to 2 keys over it is still a critical, 3 over is not
    type(jammed, 'wllhhgUiw');
    expect(jammed.done).toBe(true);
    expect(jammed.keys).toBe(par(shout) + 3);
    expect(jammed.verdict().crit).toBe(false);
    const ok = new Round(plan(shout, { ban }), b, pace);
    type(ok, 'wlhgUiw');
    expect(ok.keys).toBe(par(shout) + 1);
    expect(ok.verdict().crit).toBe(true);
  });

  it('a par line clear of the blot changes nothing', () => {
    const b = rules('medium').battle;
    const rd = new Round(plan({ ...shout, solution: 'wgUiw' }, { ban }), b, pace);
    expect(rd.parJammed).toBe(false);
  });
});
const par = (c: Challenge) => parseKeys(c.solution).length;

describe('free keys (the Gauntlet glosses)', () => {
  const far: Challenge = { kind: 'reach', prompt: '', text: 'a b c d e f g h i j k', cursor: { row: 0, col: 0 }, goal: { row: 0, col: 18 }, solution: '9w', id: 'test.far' };

  it('a free key typed a third time in a row counts: mashing it is not a critical', () => {
    const rd = new Round(plan(far, { free: ['w', 'b', 'e'] }), rules('hardcore').battle, pace);
    type(rd, 'wwwwwwwww');
    expect(rd.done).toBe(true);
    expect(rd.keys).toBe(7);
    expect(rd.verdict().crit).toBe(false);
    // twice in a row stays free, and so does a key that alternates
    const two = new Round(plan(far, { free: ['w', 'b', 'e'] }), rules('medium').battle, pace);
    type(two, 'wwbwwbww');
    expect(two.keys).toBe(0);
    type(two, 'wwwww');
    expect(two.done).toBe(true);
  });

  it("Visual u and U change case: Second Thoughts does not make them free, Indelible does not refuse them", () => {
    const ch: Challenge = { kind: 'edit', prompt: '', text: 'abc def', target: 'ABC def', cursor: { row: 0, col: 0 }, solution: 'veU', id: 'test.case' };
    const free = new Round(plan(ch, { free: ['u', '<C-r>', 'U'] }), rules('medium').battle, pace);
    type(free, 'veU');
    expect(free.done).toBe(true);
    expect(free.keys).toBe(3);
    const indelible = { id: 'mods', name: 'Indelible', keys: ['u', 'U', '<C-r>'] };
    const sealed = new Round(plan(ch, { ban: indelible }), rules('medium').battle, pace);
    const ev = type(sealed, 'veU');
    expect(ev.filter((e) => e.t === 'bell')).toEqual([]);
    expect(sealed.done).toBe(true);
    // in Normal mode they are undo, and stay refused (and free)
    const undo = new Round(plan(ch, { ban: indelible }), rules('medium').battle, pace);
    expect(type(undo, 'xu').filter((e) => e.t === 'bell' && e.msg)).toHaveLength(1);
    const undoFree = new Round(plan(ch, { free: ['u', '<C-r>', 'U'] }), rules('medium').battle, pace);
    type(undoFree, 'xu');
    expect(undoFree.keys).toBe(1);
  });
});
