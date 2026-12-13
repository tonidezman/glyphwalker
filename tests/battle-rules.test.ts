import { describe, expect, it } from 'vitest';
import type { Challenge } from '../src/battle/challenges';
import { ENEMIES } from '../src/battle/challenges';
import { Encounter, roundType, watchDemo } from '../src/battle/encounters/encounter';
import { ASSIST_RUNG, nextHint } from '../src/battle/encounters/hints';
import { clockSeconds, fleeCheck, judge, paceFor, parKeys, strikeBudget, timeoutDamage } from '../src/battle/encounters/judge';
import { avoids, familyOf, shapeOf } from '../src/battle/encounters/keyshape';
import { memoryMet } from '../src/battle/encounters/lessons';
import { Round, type RoundEvent } from '../src/battle/encounters/round';
import { SEALS } from '../src/battle/encounters/seals';
import type { RoundPlan, Seal, Timing } from '../src/battle/encounters/types';
import { rng } from '../src/core/util';
import { DIFFICULTIES, rules, type BattleRules } from '../src/rules';
import { parseKeys } from '../src/vim';

const doubled: Challenge = {
  kind: 'edit',
  prompt: 'A letter got doubled.',
  text: 'The quick brrown fox',
  target: 'The quick brown fox',
  cursor: { row: 0, col: 0 },
  solution: 'wwlx',
  best: 'frx',
};

const plan = (ch: Challenge, o: { timing?: Timing; seal?: Seal } = {}): RoundPlan => ({
  type: o.seal ? 'seal' : 'duel',
  ch,
  timing: o.timing ?? 'clock',
  seal: o.seal ?? null,
  hydra: null,
  phase: null,
  phaseNo: 0,
  phases: 0,
  lesson: [],
  demo: null,
  shown: false,
});

const pace = { base: 5, perKey: 1.5 };
const round = (r: BattleRules, ch = doubled, o: { timing?: Timing; seal?: Seal } = {}) => new Round(plan(ch, o), r, pace);
const type = (rd: Round, keys: string) => {
  const ev: RoundEvent[] = [];
  for (const k of parseKeys(keys)) ev.push(...rd.key(k));
  return ev;
};

describe('clock', () => {
  const beetle = ENEMIES.beetle;
  it('follows each mode\'s formula, or the enemy\'s own numbers (wardens a tenth less) when the rules leave it null', () => {
    // a flat formula (Easy, Hard, Hardcore) is the same for wardens. The numbers are pinned on purpose: a retune
    // changes them here too (Hard is 4 s + 0.8 s a key since the polish pass's clock-ladder change)
    expect(clockSeconds(paceFor(rules('easy').battle, beetle, false), 4)).toBeCloseTo(9 + 2.2 * 4);
    expect(clockSeconds(paceFor(rules('medium').battle, beetle, false), 4)).toBeCloseTo(beetle.timeBase + beetle.timePerKey * 4);
    expect(clockSeconds(paceFor(rules('medium').battle, beetle, true), 4)).toBeCloseTo((beetle.timeBase + beetle.timePerKey * 4) * 0.9);
    expect(clockSeconds(paceFor(rules('hard').battle, beetle, true), 4)).toBeCloseTo(4 + 0.8 * 4);
    expect(clockSeconds(paceFor(rules('hardcore').battle, beetle, false), 4)).toBeCloseTo(3 + 0.45 * 4);
  });

  it('measures par against the teaching solution or the best one', () => {
    expect(parKeys(doubled, rules('medium').battle)).toBe('wwlx');
    expect(parKeys(doubled, rules('hard').battle)).toBe('frx');
    expect(round(rules('hard').battle).clockMax).toBeCloseTo(pace.base + pace.perKey * 3);
  });

  it('gives reading grace before it runs', () => {
    const r = round(rules('medium').battle);
    r.tick(1.5);
    expect(r.timeLeft).toBe(r.clockMax);
    r.tick(1);
    r.tick(1);
    expect(r.timeLeft).toBeCloseTo(r.clockMax - 1);
  });

  it('gives Hard and Hardcore reading time that grows with the file, capped, and again after a timeout', () => {
    const lines = (n: number): Challenge => ({ ...doubled, text: Array(n).fill('The quick brrown fox').join('\n'), target: Array(n).fill('The quick brown fox').join('\n') });
    const hard = rules('hard').battle;
    expect(round(hard, lines(1)).graceMax).toBeCloseTo(0.15);
    expect(round(hard, lines(5)).graceMax).toBeCloseTo(0.75);
    expect(round(hard, lines(21)).graceMax).toBeCloseTo(2);
    expect(round(rules('hardcore').battle, lines(5)).graceMax).toBeCloseTo(0.5);
    expect(round(rules('hardcore').battle, lines(21)).graceMax).toBeCloseTo(1.5);
    // Medium keeps its flat two seconds, which is never less than Hard's
    expect(round(rules('medium').battle, lines(21)).graceMax).toBe(2);
    const r = round(hard, lines(5));
    r.tick(0.5);
    expect(r.timeLeft).toBe(r.clockMax);
    r.tick(0.3);
    r.tick(1);
    expect(r.timeLeft).toBeCloseTo(r.clockMax - 1);
    r.retry();
    expect(r.graceLeft).toBeCloseTo(0.75);
  });

  it('waits for the first key when the rules say so', () => {
    const r = round(rules('easy').battle);
    r.tick(5);
    expect(r.timeLeft).toBe(r.clockMax);
    r.key('w');
    r.tick(1);
    expect(r.timeLeft).toBeCloseTo(r.clockMax - 1);
  });

  it('runs out, and untimed rounds never do', () => {
    const r = round(rules('hard').battle);
    r.tick(r.graceMax); // Hard's reading time for a one-line buffer
    expect(r.tick(r.clockMax + 1)).toBe(true);
    expect(r.expired).toBe(true);
    expect(r.key('w')).toEqual([]);
    const u = round(rules('hard').battle, doubled, { timing: 'untimed' });
    expect(u.tick(1e6)).toBe(false);
  });

  it('a ghost duel is timed by par, the ghost typing the best solution across the whole clock', () => {
    const r = round(rules('medium').battle, doubled, { timing: 'ghost' });
    expect(r.ghostKeys).toBe('frx');
    // Medium judges against the teaching line (4 keys): the ghost's 3 keys take as long as par would
    expect(r.clockMax).toBeCloseTo(pace.base + pace.perKey * 4);
    r.tick(2); // grace
    r.tick(pace.base + ((pace.perKey * 4) / 3) * 2 + 0.01);
    expect(r.ghostTyped).toBe(2);
  });
});

describe('criticals', () => {
  it('obey critPar: the teaching par in Medium, the best par in Hard', () => {
    const m = round(rules('medium').battle);
    type(m, 'wwlx');
    expect(m.done).toBe(true);
    expect(m.verdict().crit).toBe(true);
    const h = round(rules('hard').battle);
    type(h, 'wwlx');
    expect(h.verdict().crit).toBe(false);
    const h2 = round(rules('hard').battle);
    type(h2, 'frx');
    expect(h2.verdict()).toEqual({ crit: true, damage: 2, regrow: false });
  });

  it('allow critSlack extra keys', () => {
    const e = rules('easy').battle;
    expect(judge({ keys: 6, par: 4, assisted: false, clean: true }, e).crit).toBe(true);
    expect(judge({ keys: 7, par: 4, assisted: false, clean: true }, e).crit).toBe(false);
  });

  it('obey critClean: an undo, a bell or a restart spoils it where the rules ask for a clean round', () => {
    const dirty = { keys: 3, par: 3, assisted: false, clean: false };
    expect(judge(dirty, rules('medium').battle).crit).toBe(true);
    expect(judge(dirty, rules('hard').battle).crit).toBe(false);
    expect(judge(dirty, rules('hardcore').battle).crit).toBe(false);

    const undo = round(rules('hard').battle);
    type(undo, 'xu');
    expect(undo.clean).toBe(false);
    const bell = round(rules('hard').battle);
    type(bell, 'h');
    expect(bell.bells).toBe(1);
    expect(bell.clean).toBe(false);
    const restart = round(rules('hard').battle);
    restart.restart();
    expect(restart.clean).toBe(false);
  });

  it('assisted rounds are never critical, in any mode', () => {
    for (const d of DIFFICULTIES) {
      expect(judge({ keys: 1, par: 9, assisted: true, clean: true }, rules(d).battle).crit).toBe(false);
    }
    const r = round(rules('easy').battle);
    r.hint(10);
    r.hint(10);
    expect(r.assisted).toBe(false);
    r.hint(10);
    expect(r.hintShown).toBe(ASSIST_RUNG);
    expect(r.assisted).toBe(true);
    type(r, 'wwlx');
    expect(r.verdict().crit).toBe(false);
    expect(r.verdict().damage).toBe(1);
  });

  it('a sloppy solve makes the enemy regrow where the rules say so', () => {
    expect(judge({ keys: 9, par: 4, assisted: false, clean: true }, rules('hard').battle)).toEqual({ crit: false, damage: -1, regrow: true });
    expect(judge({ keys: 9, par: 4, assisted: false, clean: true }, rules('medium').battle).damage).toBe(1);
  });
});

describe('hint ladder', () => {
  for (const d of DIFFICULTIES) {
    it(`${d}: rungs and costs follow the rules`, () => {
      const b = rules(d).battle;
      const r = round(b);
      if (b.hintRungs === 0) {
        expect(nextHint(0, b)).toBeNull();
        expect(r.hint(10)).toEqual({ ok: false, msg: expect.stringMatching(/sealed/) });
        return;
      }
      // the ladder starts at the mode's first rung (Hard's one hint is the shape)
      for (let rung = b.hintFrom; rung <= b.hintRungs; rung++) {
        const out = r.hint(10);
        expect(out.ok).toBe(true);
        if (!out.ok) return;
        expect(out.step).toEqual({ rung, cost: b.hintCost[rung - 1] ?? 0, repeat: false });
        expect(r.assisted).toBe(rung >= ASSIST_RUNG);
      }
      const top = r.hint(10);
      expect(top.ok && top.step).toEqual({ rung: b.hintRungs, cost: 0, repeat: true });
    });
  }

  it('says the family, then the shape, then the keys, then plays a demo of the solution', () => {
    const r = round(rules('medium').battle);
    const out = r.hint(10);
    if (!out.ok) throw new Error(out.msg);
    expect(out.content.family).toBe('a character delete');
    expect(out.content.shape).toEqual(['_', '_', '_', 'x']);
    expect(out.content.keys).toEqual(['w', 'w', 'l', 'x']);
    expect(out.content.demo).toMatchObject({ text: doubled.text, cursor: doubled.cursor, keys: ['w', 'w', 'l', 'x'] });
  });

  it("Hard's one hint is worth its half heart: the shape of the answer, not a nudge in words", () => {
    const hard = rules('hard').battle;
    expect(nextHint(0, hard)).toEqual({ rung: 2, cost: 1, repeat: false });
    const r = round(hard);
    const out = r.hint(10);
    if (!out.ok) throw new Error(out.msg);
    expect(out.step.rung).toBe(2);
    // the shape of the line Hard judges criticals against (the best known one, `frx`)
    expect(out.content.shape).toEqual(shapeOf('frx'));
    expect(r.assisted).toBe(false);
    // the ladder ends there: asking again repeats it for free
    const again = r.hint(10);
    expect(again.ok && again.step).toEqual({ rung: 2, cost: 0, repeat: true });
  });

  it('refuses a rung the player cannot pay for', () => {
    const r = round({ ...rules('hard').battle });
    expect(r.hint(1)).toEqual({ ok: false, msg: expect.stringMatching(/hurt/) });
    expect(r.hint(2).ok).toBe(true);
  });

  it('timeouts reveal what the rules say', () => {
    const e = round(rules('easy').battle);
    expect(e.retry()).toBe(3);
    expect(e.assisted).toBe(true);
    const m = round(rules('medium').battle);
    expect(m.retry()).toBe(2);
    expect(m.assisted).toBe(false);
    expect(m.hint(10).ok && m.hintShown).toBe(3);
    const hc = round(rules('hardcore').battle);
    expect(hc.retry()).toBe(0);
  });
});

describe('refusals and bells', () => {
  it('arrows are refused with a bell where the rules say so, and never reach the buffer', () => {
    const m = round(rules('medium').battle);
    const ev = m.key('<Right>');
    expect(ev).toEqual([{ t: 'bell', msg: expect.stringMatching(/Arrow/) }]);
    expect(m.keys).toBe(0);
    expect(m.vim.cursor.col).toBe(0);
    const e = round(rules('easy').battle);
    e.key('<Right>');
    expect(e.vim.cursor.col).toBe(1);
  });

  it('a third identical h/j/k/l in a row is refused in Hardcore, counts and typed text are fine', () => {
    const ch: Challenge = { kind: 'reach', prompt: '', text: 'abcdef\nabcdef\nabcdef\nabcdef', cursor: { row: 0, col: 0 }, goal: { row: 3, col: 5 }, solution: '3j$' };
    const r = round(rules('hardcore').battle, ch);
    type(r, 'll');
    expect(r.key('l')).toEqual([{ t: 'bell', msg: expect.stringMatching(/spam/) }]);
    expect(r.vim.cursor.col).toBe(2);
    type(r, 'hl');
    expect(r.vim.cursor.col).toBe(2);
    type(r, '3l');
    expect(r.vim.cursor.col).toBe(5);
    const m = round(rules('medium').battle, ch);
    type(m, 'lll');
    expect(m.vim.cursor.col).toBe(3);
    const text = round(rules('hardcore').battle);
    type(text, 'ijjjj<Esc>');
    expect(text.vim.getText()).toBe('jjjjThe quick brrown fox');
    // a key that takes the same step is the same spam: Space is l, Ctrl-N is j
    const same = round(rules('hardcore').battle, ch);
    type(same, 'l ');
    expect(same.key('l')).toEqual([{ t: 'bell', msg: expect.stringMatching(/spam: l /) }]);
    type(same, 'j<C-n>');
    expect(same.key('<C-j>')).toEqual([{ t: 'bell', msg: expect.stringMatching(/spam: j /) }]);
    expect(same.vim.cursor).toEqual({ row: 2, col: 2 });
  });

  it('bells cost clock time where the rules say so', () => {
    const r = round(rules('hard').battle);
    r.key('h');
    expect(r.timeLeft).toBeCloseTo(r.clockMax - rules('hard').battle.bellClock);
  });

  it('a seal refuses its keys only where they start a command', () => {
    const r = round(rules('medium').battle, doubled, { seal: SEALS.stone });
    expect(r.key('x')).toEqual([{ t: 'bell', msg: expect.stringMatching(/Stone Seal/) }]);
    expect(r.keys).toBe(0);
    type(r, '2');
    expect(r.key('x')[0]).toMatchObject({ t: 'bell' });
    // `fx` (an argument) and `ix` (typed text) both pass the seal
    type(r, '<Esc>fxix<Esc>');
    expect(r.vim.getText()).toBe('The quick brrown foxx');
    expect(avoids('fxP', ['x'])).toBe(true);
    expect(avoids('ix<Esc>', ['x'])).toBe(true);
    expect(avoids('wwlx', ['x'])).toBe(false);
    expect(avoids('vlx', ['x'])).toBe(false);
  });

  it('the bug strikes once the key budget is spent (Hardcore)', () => {
    const b = rules('hardcore').battle;
    expect(strikeBudget(4, b)).toBe(6);
    expect(strikeBudget(10, b)).toBe(15);
    expect(strikeBudget(4, rules('medium').battle)).toBeNull();
    // par is the best line (3), but the budget leaves room for the teaching one (4): it strikes past 6
    const r = round(b);
    const ev = type(r, 'lllhlhlh');
    expect(ev.filter((e) => e.t === 'strike')).toHaveLength(1);
    // typing a free host command never counts toward the budget
    const free = round(b);
    expect(type(free, 'll:hint<CR>:hint<CR>').filter((e) => e.t === 'strike')).toHaveLength(0);
    expect(free.keys).toBe(2);
  });

  it('Insert mode with the right text asks for Esc', () => {
    const ch: Challenge = { kind: 'edit', prompt: '', text: 'ab', target: 'abc', cursor: { row: 0, col: 0 }, solution: 'Ac<Esc>' };
    const r = round(rules('medium').battle, ch);
    expect(type(r, 'Ac')).toContainEqual({ t: 'escape' });
    expect(type(r, '<Esc>')).toContainEqual({ t: 'solved' });
  });
});

describe(':e!', () => {
  it('is free in Easy, keeps the count in Medium, and is sealed in Hardcore', () => {
    const e = round(rules('easy').battle);
    type(e, 'xx');
    expect(e.restart()).toBeNull();
    expect(e.keys).toBe(0);
    const m = round(rules('medium').battle);
    type(m, 'xx');
    expect(m.restart()).toBeNull();
    expect(m.keys).toBe(2);
    expect(m.vim.getText()).toBe(doubled.text);
    const hc = round(rules('hardcore').battle);
    type(hc, 'xx');
    expect(hc.restart()).toMatch(/sealed/);
    expect(hc.vim.getText()).not.toBe(doubled.text);
  });
});

describe('timeouts, fleeing and hit points', () => {
  it('timeout damage, with a free first one where the rules give it', () => {
    expect(timeoutDamage(rules('easy').battle, false, true)).toBe(0);
    expect(timeoutDamage(rules('easy').battle, false, false)).toBe(1);
    expect(timeoutDamage(rules('medium').battle, true, true)).toBe(2);
    expect(timeoutDamage(rules('hard').battle, false, true)).toBe(2);
    expect(timeoutDamage(rules('hardcore').battle, true, false)).toBe(4);
  });

  it('flee costs and warden rules', () => {
    expect(fleeCheck(rules('easy').battle, true, 6)).toEqual({ ok: true, hp: 6 });
    expect(fleeCheck(rules('medium').battle, true, 6)).toEqual({ ok: false, why: 'warden' });
    expect(fleeCheck(rules('hard').battle, false, 6)).toEqual({ ok: true, hp: 5 });
    expect(fleeCheck(rules('hardcore').battle, false, 2)).toEqual({ ok: true, hp: 1 });
  });

  it('Easy fights last at least three rounds, even when every round is a critical', () => {
    const easy = rules('easy').battle;
    for (const kind of ['slime', 'beetle', 'wraith', 'golem'] as const) {
      const hp = new Encounter({ kind, warden: false, rules: easy, met: memoryMet() }).hpFor(ENEMIES[kind].hp);
      const crit = judge({ keys: 1, par: 9, assisted: false, clean: true }, easy);
      expect(crit.crit).toBe(true);
      expect(Math.ceil(hp / crit.damage), kind).toBeGreaterThanOrEqual(3);
      // and never longer than the same bug on Medium takes in plain hits
      expect(hp, kind).toBeLessThanOrEqual(ENEMIES[kind].hp);
    }
    expect(judge({ keys: 4, par: 4, assisted: false, clean: true }, rules('medium').battle).damage).toBe(2);
  });

  it('enemy HP scales with the rules; a boss file\'s HP is its wounds', () => {
    const met = memoryMet();
    const slime = new Encounter({ kind: 'slime', warden: false, rules: rules('hardcore').battle, met });
    expect(slime.hpFor(4)).toBe(6);
    const easy = new Encounter({ kind: 'slime', warden: false, rules: rules('easy').battle, met });
    expect(easy.hpFor(4)).toBe(3);
    const klik = new Encounter({ kind: 'klik', warden: true, rules: rules('hardcore').battle, met });
    expect(klik.hpFor(14)).toBe(9);
    expect(klik.phaseCount).toBe(3);
  });
});

describe('encounters', () => {
  it('map enemies to round types', () => {
    const seq = (kind: Parameters<typeof roundType>[0], warden = false, arena = false) => [0, 1, 2, 3, 4, 5].map((n) => roundType(kind, warden, n, arena));
    expect(seq('slime')).toEqual(['duel', 'duel', 'duel', 'duel', 'duel', 'duel']);
    expect(seq('beetle')).toEqual(['duel', 'duel', 'seal', 'duel', 'duel', 'seal']);
    expect(seq('wraith')).toEqual(['duel', 'hydra', 'duel', 'ghost', 'hydra', 'duel']);
    expect(seq('golem')).toEqual(['duel', 'seal', 'duel', 'seal', 'duel', 'seal']);
    expect(seq('beetle', true)).toEqual(Array(6).fill('boss'));
    expect(seq('klik')).toEqual(Array(6).fill('boss'));
    expect(seq('slime', false, true)[3]).toBe('ghost');
  });

  it('sealed rounds only deal challenges that avoid the sealed keys', () => {
    const enc = new Encounter({ kind: 'golem', warden: false, rules: rules('hardcore').battle, met: memoryMet(), r: rng(7) });
    for (let i = 0; i < 12; i++) {
      const p = enc.next();
      if (p.type !== 'seal') continue;
      expect(p.seal).toBe(SEALS.stone);
      expect(avoids(p.ch.solution, p.seal!.keys)).toBe(true);
    }
  });

  it('the first meeting is a lesson: cards, a demo, an untimed round; never in Hardcore', () => {
    const met = memoryMet();
    const enc = new Encounter({ kind: 'wraith', warden: false, rules: rules('medium').battle, met });
    const first = enc.next();
    expect(first.lesson.map((c) => c.id)).toEqual(['enemy:wraith']);
    expect(first.timing).toBe('untimed');
    expect(first.demo?.keys.length).toBeGreaterThan(0);
    const second = enc.next();
    expect(second.type).toBe('hydra');
    expect(second.lesson.map((c) => c.id)).toEqual(['enc:hydra']);
    expect(second.demo?.text).not.toBe(second.ch.text);
    expect(enc.next().lesson).toEqual([]);
    expect(met.has('enemy:wraith') && met.has('enc:hydra')).toBe(true);

    const again = new Encounter({ kind: 'wraith', warden: false, rules: rules('medium').battle, met });
    expect(again.next().timing).toBe('clock');

    const hc = new Encounter({ kind: 'beetle', warden: false, rules: rules('hardcore').battle, met: memoryMet() });
    const p = hc.next();
    expect(p.lesson).toEqual([]);
    expect(p.timing).toBe('clock');
  });

  // (this test used to expect every boss lesson to be assisted at deal time, which is the playtest's bug:
  // skipping the demo with Esc cost phase 1 its critical)
  it('a boss lesson demos one wound on the boss file; only watching the demo assists the phase', () => {
    const enc = new Encounter({ kind: 'beetle', warden: true, rules: rules('easy').battle, met: memoryMet() });
    const p = enc.next();
    expect(p.lesson.map((c) => c.id)).toEqual(['enemy:beetle', 'enc:boss']);
    expect(p.demo?.text).toBe(p.ch.text);
    expect(p.demoAssists).toBe(true);
    // skipped with Esc: nothing was shown, so a solve at par is still a critical
    expect(p.shown).toBe(false);
    const skipped = new Round(p, rules('easy').battle, pace);
    type(skipped, p.ch.solution);
    expect(skipped.done).toBe(true);
    expect(skipped.verdict().crit).toBe(true);
    // watched: the demo closed a wound of this very file, so the phase is assisted
    expect(watchDemo(p)).toBe(p.demo);
    expect(p.shown).toBe(true);
    const watched = new Round(p, rules('easy').battle, pace);
    type(watched, p.ch.solution);
    expect(watched.done).toBe(true);
    expect(watched.verdict().crit).toBe(false);
    expect(enc.woundsAfter()).toBe(3);
    const p2 = enc.next();
    expect(p2.phaseNo).toBe(1);
    expect(enc.exhausted).toBe(true);
  });

  it('skipping a boss lesson keeps phase 1 eligible for a critical (Elder Glitch on Easy, Grand Tally on Hard)', () => {
    const elder = new Encounter({ kind: 'slime', warden: true, rules: rules('easy').battle, met: memoryMet() }).next();
    expect(elder.lesson.map((c) => c.id)).toContain('enc:boss');
    // a file of weak points: its card speaks of striking, not of wounds to repair
    const card = elder.lesson.find((c) => c.id === 'enc:boss')!;
    expect(card.body).toMatch(/weak points/);
    expect(card.body).not.toMatch(/wound|fault/);
    const e = new Round(elder, rules('easy').battle, pace);
    type(e, '5j4wjb5jw');
    expect(e.done).toBe(true);
    expect(e.verdict().crit).toBe(true);

    const hard = rules('hard').battle;
    const tally = new Encounter({ kind: 'crab', warden: true, rules: hard, met: memoryMet() }).next();
    expect(tally.lesson.length).toBeGreaterThan(0);
    const t = new Round(tally, hard, pace);
    expect(type(t, t.parKeys).filter((ev) => ev.t === 'bell')).toEqual([]);
    expect(t.done).toBe(true);
    expect(t.verdict().crit).toBe(true);
  });

  it('a lesson demo of another buffer never assists the round', () => {
    const p = new Encounter({ kind: 'beetle', warden: false, rules: rules('medium').battle, met: memoryMet() }).next();
    expect(p.demo).not.toBeNull();
    expect(watchDemo(p)).toBe(p.demo);
    expect(p.shown).toBe(false);
  });
});

describe('reading keys', () => {
  it('names the skill family', () => {
    expect(familyOf('ci"hello<Esc>')).toBe('a change with a text object');
    expect(familyOf('dw')).toBe('an operator with a motion');
    expect(familyOf('dt:')).toBe('an operator with a find motion');
    expect(familyOf('jdd')).toBe('a whole-line operator');
    expect(familyOf('A;<Esc>j.j.')).toBe('an insert at one end of the line, repeated with the dot');
    expect(familyOf(':%s/a/b/<CR>')).toBe('a substitute command');
    expect(familyOf('3~')).toBe('a case flip (a count helps)');
    expect(familyOf('jjb')).toBe('word motions');
    expect(familyOf('fa')).toBe('a find motion');
    expect(familyOf('lxp')).toBe('a delete and a put');
  });

  it('hides the specifics in the shape', () => {
    expect(shapeOf('ciwsum<Esc>')).toEqual(['c', 'i', '_', '…', '<Esc>']);
    expect(shapeOf('5eil<Esc>')).toEqual(['#', '_', 'i', '…', '<Esc>']);
    expect(shapeOf('dt:')).toEqual(['d', 't', '_']);
    expect(shapeOf(':%s/$/;<CR>')).toEqual([':', '…', '<CR>']);
  });
});
