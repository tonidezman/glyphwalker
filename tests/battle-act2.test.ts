import { describe, expect, it } from 'vitest';
import type { Challenge } from '../src/battle/challenges';
import { TALLY_DUELS } from '../src/battle/encounters/act2/crab';
import { DOT_DUELS, ECHOES } from '../src/battle/encounters/act2/cricket';
import { TRAWLS } from '../src/battle/encounters/act2/eel';
import { HEISTS } from '../src/battle/encounters/act2/owl';
import { TRIALS } from '../src/battle/encounters/act2/wasp';
import { woundStart } from '../src/battle/encounters/boss';
import { BOSS_FILES } from '../src/battle/encounters/bossfiles';
import { budgetSlack, echoBudget, trialBudget } from '../src/battle/encounters/decks';
import { Encounter, phaseChallenge, roundType } from '../src/battle/encounters/encounter';
import { heistRefuses } from '../src/battle/encounters/heist';
import { memoryMet } from '../src/battle/encounters/lessons';
import { Round, type RoundEvent } from '../src/battle/encounters/round';
import { Tally } from '../src/battle/encounters/tally';
import type { RoundPlan } from '../src/battle/encounters/types';
import { rules, type BattleRules } from '../src/rules';
import { parseKeys, Vim } from '../src/vim';

const len = (k: string) => parseKeys(k).length;
const pace = { base: 5, perKey: 1.5 };
const medium = rules('medium').battle;
/** Medium without lessons, so an Encounter deals its rounds straight away. */
const plain: BattleRules = { ...medium, lessons: false };

const plan = (ch: Challenge, o: Partial<RoundPlan> = {}): RoundPlan => ({
  type: 'duel',
  ch,
  timing: 'untimed',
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

const type = (rd: Round, keys: string) => {
  const ev: RoundEvent[] = [];
  for (const k of parseKeys(keys)) ev.push(...rd.key(k));
  return ev;
};

/** Plays `keys` through a round and says how it went. */
function play(p: RoundPlan, keys: string, r: BattleRules = medium) {
  const rd = new Round(p, r, pace);
  const ev = type(rd, keys);
  return { rd, ev, refused: ev.filter((e) => e.t === 'bell' && e.msg), strikes: ev.filter((e) => e.t === 'strike').length };
}

/** A hand-written challenge replays its solution (and its best) to the target, or onto the goal. */
function replays(c: Challenge) {
  for (const keys of [c.solution, ...(c.best ? [c.best] : [])]) {
    const v = new Vim({ text: c.text, cursor: c.cursor, readonly: c.kind === 'reach' });
    v.feedKeys(keys);
    expect(v.mode, `${c.id}: ${keys}`).toBe('normal');
    if (c.kind === 'edit') expect(v.getText(), `${c.id}: ${keys}`).toBe(c.target);
    else expect(v.cursor, `${c.id}: ${keys}`).toEqual(c.goal);
    expect(v.keyCount).toBe(len(keys));
  }
  if (c.best) expect(len(c.best)).toBeLessThan(len(c.solution));
}

describe('Tally Crab', () => {
  const ch: Challenge = { kind: 'reach', prompt: '', text: 'one two three four\n'.repeat(12).trim(), cursor: { row: 0, col: 0 }, goal: { row: 9, col: 0 }, solution: '9j' };
  const crab = (keys = '', kind: Challenge['kind'] = 'reach') => {
    const rd = new Round(plan({ ...ch, kind, target: kind === 'edit' ? 'unreachable' : undefined }, { tally: true }), medium, pace);
    type(rd, keys);
    return rd;
  };

  it('refuses a third identical motion key in a row, and a count goes through', () => {
    const rd = crab('jj');
    expect(rd.key('j')).toEqual([{ t: 'bell', msg: expect.stringMatching(/Tally Crab.*count/) }]);
    expect(rd.vim.cursor.row).toBe(2);
    type(rd, '3j');
    expect(rd.vim.cursor.row).toBe(5);
    const words = crab('ww');
    expect(words.key('w')[0]).toMatchObject({ t: 'bell' });
    expect(words.vim.cursor.col).toBe(8);
  });

  it('counts whole commands: a counted motion, a doubled operator', () => {
    const counted = crab('2j2j2');
    expect(counted.key('j')[0]).toMatchObject({ t: 'bell' });
    expect(counted.vim.cursor.row).toBe(4);
    const lines = crab('dddd', 'edit');
    expect(lines.key('d')).toEqual([]);
    expect(lines.key('d')[0]).toMatchObject({ t: 'bell' });
    expect(lines.vim.lines.length).toBe(10);
  });

  it('lets other commands break the run; inserts, command lines and cancels do not count', () => {
    const broken = crab('jjkjj');
    expect(broken.bells).toBe(0);
    expect(broken.vim.cursor.row).toBe(3);
    const cancelled = crab('jjd<Esc>');
    expect(cancelled.key('j')[0]).toMatchObject({ t: 'bell' });
    const typed = crab('ijjj<Esc>ijjj<Esc>ijjj<Esc>', 'edit');
    expect(typed.vim.lines[0].startsWith('jjjjjjjjj')).toBe(true);
    expect(typed.bells).toBe(0);
  });

  it('the Tally forgets everything on reset', () => {
    const t = new Tally();
    const v = new Vim({ text: 'a\nb\nc\nd', cursor: { row: 0, col: 0 } });
    for (const k of ['j', 'j']) {
      v.feed(k);
      t.after(v, k);
    }
    expect(t.refuses(v, 'j')).toBe('j');
    t.reset();
    expect(t.refuses(v, 'j')).toBeNull();
  });

  for (const c of TALLY_DUELS) {
    it(`${c.id} replays its counted solution, which the tally rule allows`, () => {
      replays(c);
      expect(c.solution).toMatch(/\d/);
      const { rd, refused } = play(plan(c, { tally: true }), c.solution);
      expect(refused).toEqual([]);
      expect(rd.done).toBe(true);
    });
  }
});

describe('Echo Cricket', () => {
  for (const c of DOT_DUELS) {
    it(`${c.id} replays its solution, which repeats a change with the dot`, () => {
      replays(c);
      expect(c.solution).toContain('.');
    });
  }

  for (const e of ECHOES) {
    describe(e.id, () => {
      const ch: Challenge = { kind: 'edit', prompt: e.prompt, text: e.text, target: e.target, cursor: e.cursor, solution: e.solution, id: e.id };
      const echo = plan(ch, { type: 'echo', budget: echoBudget(e) });

      it('the dot route and the retyped route both reach the target', () => {
        replays(ch);
        replays({ ...ch, solution: e.retyped });
        expect(e.solution).toContain('.');
      });

      it('the budget fits one typed change plus dots, retyping the change blows it', () => {
        expect(len(e.solution)).toBeLessThanOrEqual(echoBudget(e));
        expect(len(e.retyped)).toBeGreaterThan(echoBudget(e));
        const smart = play(echo, e.solution);
        expect(smart.strikes).toBe(0);
        expect(smart.rd.done).toBe(true);
        const retyped = play(echo, e.retyped);
        expect(retyped.strikes).toBe(1);
      });
    });
  }
});

describe('Grep Eel', () => {
  for (const t of TRAWLS) {
    describe(t.id ?? t.prompt, () => {
      it('replays its search solution', () => {
        replays(t);
        expect(t.solution).toMatch(/^[/?*#]/);
      });

      it('is a long file (30 to 60 lines) and the fault lies far from the cursor', () => {
        const rows = t.text.split('\n');
        expect(rows.length).toBeGreaterThanOrEqual(30);
        expect(rows.length).toBeLessThanOrEqual(60);
        const target = t.target?.split('\n');
        const at = target ? rows.findIndex((l, i) => l !== target[i]) : t.goal!.row;
        expect(Math.abs(at - t.cursor.row)).toBeGreaterThanOrEqual(12);
        if (target) expect(rows.filter((l, i) => l !== target[i])).toHaveLength(1);
      });
    });
  }

  it('the trawls are unique', () => {
    expect(new Set(TRAWLS.map((t) => t.id)).size).toBe(TRAWLS.length);
  });
});

describe('Loop Wasp', () => {
  for (const t of TRIALS) {
    describe(t.id ?? t.prompt, () => {
      const ch: Challenge = { kind: 'edit', prompt: t.prompt, text: t.text, target: t.target, cursor: t.cursor, solution: t.solution, id: t.id };
      const trial = plan(ch, { type: 'trial', budget: trialBudget(t) });

      it('has 6 to 12 lines needing the same edit, and every route reaches the target', () => {
        const a = t.text.split('\n');
        const b = t.target.split('\n');
        const faulty = a.filter((l, i) => l !== b[i]).length;
        expect(faulty).toBeGreaterThanOrEqual(6);
        expect(faulty).toBeLessThanOrEqual(12);
        for (const keys of [t.solution, t.relay, t.lineByLine]) replays({ ...ch, solution: keys });
      });

      it('the macro routes fit the budget, line by line exceeds it', () => {
        const budget = trialBudget(t);
        expect(len(t.solution)).toBeLessThanOrEqual(budget);
        expect(len(t.relay)).toBeLessThanOrEqual(budget);
        expect(len(t.lineByLine)).toBeGreaterThan(budget);
        for (const keys of [t.solution, t.relay]) {
          const r = play(trial, keys);
          expect(r.strikes).toBe(0);
          expect(r.rd.done).toBe(true);
          expect(r.rd.bells).toBe(0);
        }
        expect(play(trial, t.lineByLine).strikes).toBe(1);
      });
    });
  }

  it('a macro that runs off the end of the buffer stops quietly, as in Vim', () => {
    const t = TRIALS[0];
    const ch: Challenge = { kind: 'edit', prompt: '', text: t.text.split('\n').slice(0, -1).join('\n'), target: '', cursor: t.cursor, solution: '' };
    const { rd, ev } = play(plan(ch), `${t.solution.replace(/\d+@q$/, '')}99@q`);
    expect(ev.some((e) => e.t === 'bell')).toBe(false);
    expect(rd.bells).toBe(0);
    // a macro that fails before changing anything is still a bell
    const none = play(plan({ ...ch, text: 'x' }), '@q');
    expect(none.rd.bells).toBe(1);
  });
});

describe('Cipher Owl', () => {
  it('the heist rule refuses a put from the unnamed register only', () => {
    const v = new Vim({ text: 'abc', cursor: { row: 0, col: 0 } });
    expect(heistRefuses(v, 'p')).toBe(true);
    expect(heistRefuses(v, 'P')).toBe(true);
    for (const [prefix, refused] of [['"a', false], ['"0', false], ['"A', false], ['""', true], ['3', true], ['"a3', false], ['g', true], ['f', false], ['r', false]] as const) {
      const w = new Vim({ text: 'abc', cursor: { row: 0, col: 0 } });
      w.feedKeys(prefix);
      expect(heistRefuses(w, 'p'), prefix).toBe(refused);
    }
    const ins = new Vim({ text: 'abc', cursor: { row: 0, col: 0 } });
    ins.feedKeys('i');
    expect(heistRefuses(ins, 'p')).toBe(false);
  });

  for (const c of HEISTS) {
    it(`${c.id} replays its solution under the heist rule`, () => {
      replays(c);
      const { rd, refused } = play(plan(c, { type: 'heist', heist: true }), c.solution);
      expect(refused).toEqual([]);
      expect(rd.done).toBe(true);
      expect(c.solution).toMatch(/"[a-zA-Z0-9]|<C-r>/);
    });
  }

  it('in a heist, ]p and Insert-mode Ctrl-R " are refused too, a named register is not', () => {
    const ch: Challenge = { kind: 'edit', prompt: '', text: 'one\ntwo', target: 'unreachable', cursor: { row: 0, col: 0 }, solution: '' };
    const r = play(plan(ch, { heist: true }), 'yy]p<Esc>"ayiwo<C-r>"');
    expect(r.refused).toHaveLength(2);
    type(r.rd, 'a<Esc>');
    expect(r.rd.vim.lines).toEqual(['one', 'one', 'two']);
  });

  it('a plain put is refused in a heist', () => {
    const motto = HEISTS.find((h) => h.id === 'owl.motto')!;
    const { rd, refused } = play(plan(motto, { heist: true }), 'yyGp');
    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatchObject({ msg: expect.stringMatching(/Cipher Owl/) });
    expect(rd.vim.getText()).toBe(motto.text);
  });
});

describe('echo and macro-trial budgets by difficulty', () => {
  it('give Easy 6 spare keys, Medium 4, Hard and Hardcore 2, never so many that retyping fits', () => {
    expect(['easy', 'medium', 'hard', 'hardcore'].map((d) => budgetSlack(rules(d as 'easy').battle))).toEqual([6, 4, 2, 2]);
    const signposts = ECHOES.find((e) => e.id === 'echo-signposts')!;
    expect(echoBudget(signposts, budgetSlack(medium))).toBe(18);
    expect(echoBudget(signposts, budgetSlack(rules('hard').battle))).toBe(16);
    // echo-very retypes in 22 keys: Easy's room stops two short of it
    const very = ECHOES.find((e) => e.id === 'echo-very')!;
    expect(echoBudget(very, budgetSlack(rules('easy').battle))).toBe(20);
    for (const d of ['easy', 'medium', 'hard', 'hardcore'] as const) {
      const slack = budgetSlack(rules(d).battle);
      for (const e of ECHOES) expect(len(e.retyped), `${d} ${e.id}`).toBeGreaterThan(echoBudget(e, slack) + 1);
      for (const t of TRIALS) expect(len(t.lineByLine), `${d} ${t.id}`).toBeGreaterThan(trialBudget(t, slack) + 1);
    }
  });

  it('an Encounter deals them by its rules', () => {
    for (const d of ['easy', 'hard'] as const) {
      const enc = new Encounter({ kind: 'cricket', warden: false, rules: { ...rules(d).battle, lessons: false }, met: memoryMet() });
      const echo = enc.next();
      expect(echo.budget, d).toBe(echoBudget(ECHOES.find((e) => e.id === echo.ch.id)!, budgetSlack(rules(d).battle)));
    }
  });
});

describe('echoes and heists refuse a command line that does their work', () => {
  const echo = (id: string) => {
    const e = ECHOES.find((x) => x.id === id)!;
    const ch: Challenge = { kind: 'edit', prompt: e.prompt, text: e.text, target: e.target, cursor: e.cursor, solution: e.solution, id: e.id };
    return { e, p: plan(ch, { type: 'echo', budget: echoBudget(e) }) };
  };

  it('echo-very: :%s is refused, so it cannot beat the dot route; the dot route still wins', () => {
    const { e, p } = echo('echo-very');
    // [keys, the keys charged for them]: a refused line is handed back whole, so only the recording's q q and q count
    const tries: [string, number][] = [[':%s/very //<CR>', 0], [':g/very/norm wdaw<CR>', 0], [':%norm wdaw<CR>', 0], [':v/^$/s/very //<CR>', 0], ['qq:%s/very //<CR>q', 3]];
    for (const [keys, charged] of tries) {
      const { rd, refused, strikes } = play(p, keys);
      expect(refused, keys).toHaveLength(1);
      expect(refused[0]).toMatchObject({ msg: expect.stringMatching(/crickets/) });
      expect(rd.vim.getText(), keys).toBe(e.text);
      expect(rd.done).toBe(false);
      expect([rd.vim.mode, rd.keys, strikes], keys).toEqual(['normal', charged, 0]);
    }
    expect(play(p, e.solution).rd.done).toBe(true);
  });

  it('a refused line costs no keys: it closes with the lesson and a bell, and the dot route after it fits the budget', () => {
    const { e, p } = echo('echo-very');
    const rd = new Round(p, medium, pace);
    // typed with a slip and mended, then run: every key of it is handed back
    const ev = type(rd, ':%s/vrey<BS><BS><BS>ery //<CR>');
    expect(ev.filter((x) => x.t === 'bell')).toEqual([{ t: 'bell', msg: expect.stringMatching(/fix it once, then repeat it with the dot/) }]);
    expect(ev.some((x) => x.t === 'strike')).toBe(false);
    expect([rd.vim.mode, rd.keys, rd.settledKeys, rd.session.log.length, rd.bells]).toEqual(['normal', 0, 0, 0, 1]);
    expect(rd.vim.getText()).toBe(e.text);
    // before, the line's keys stayed charged and closing it overspent the echo's budget: now the dot route still wins
    expect(len(':%s/vrey<BS><BS><BS>ery //')).toBeGreaterThan(p.budget! - len(e.solution));
    const after = type(rd, e.solution);
    expect(after.some((x) => x.t === 'strike')).toBe(false);
    expect(rd.done).toBe(true);
    expect(rd.keys).toBe(len(e.solution));
  });

  it('a count before a refused line stays paid (it was typed in Normal mode); a free colon is not taken off twice', () => {
    const { p } = echo('echo-very');
    const counted = play(p, '2:s/very //<CR>');
    expect(counted.refused).toHaveLength(1);
    expect([counted.rd.vim.mode, counted.rd.keys]).toEqual(['normal', 1]);
    // a gloss that makes : free: the refused line still costs nothing, never less than nothing
    const free = play({ ...p, free: [':'] }, ':%s/very //<CR>');
    expect(free.refused).toHaveLength(1);
    expect(free.rd.keys).toBe(0);
    expect(type(free.rd, 'x')).toEqual([]);
    expect(free.rd.keys).toBe(1);
  });

  it('a macro that would run a refused command line is refused when played', () => {
    const { p } = echo('echo-lantern');
    // the line is typed as text (Enter included), cut into q and played back as keys (no budget, to see it through)
    const { rd, refused } = play({ ...p, budget: undefined }, 'O:%s/lamp/lantern/g<C-v><CR><Esc>0"qD"_dd@q');
    expect(refused).toHaveLength(1);
    expect(rd.vim.getText()).toBe(p.ch.text);
  });

  it('owl.stamp: :%s is refused in a heist, the register route is not', () => {
    const stamp = HEISTS.find((h) => h.id === 'owl.stamp')!;
    const p = plan(stamp, { type: 'heist', heist: true });
    const { rd, refused } = play(p, ':%s/?\\+/HOOT<CR>');
    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatchObject({ msg: expect.stringMatching(/owl/) });
    expect(rd.vim.getText()).toBe(stamp.text);
    // handed back: the line is closed and none of its keys are charged
    expect([rd.vim.mode, rd.keys]).toEqual(['normal', 0]);
    expect(play(p, stamp.solution).refused).toEqual([]);
    // the owl's own refusal of a line (:put from the register it snatched) is handed back too
    const put = play(p, 'yy:pu<CR>');
    expect(put.refused).toEqual([{ t: 'bell', msg: expect.stringMatching(/Cipher Owl/) }]);
    expect([put.rd.vim.mode, put.rd.keys]).toEqual(['normal', 2]);
  });

  it('other rounds keep every command line (a duel, a hydra, the owl warden)', () => {
    const soft = DOT_DUELS.find((d) => d.id === 'cricket.soft')!;
    expect(play(plan(soft), ':%s/loud/soft<CR>').rd.done).toBe(true);
    // search, :m and friends stay open in an echo
    const { p } = echo('echo-very');
    expect(play(p, ':2<CR>:1<CR>').refused).toEqual([]);
  });
});

describe('Act II encounters', () => {
  const seq =(kind: Parameters<typeof roundType>[0]) => [0, 1, 2, 3, 4, 5, 6, 7].map((n) => roundType(kind, false, n));

  it('each family deals its own kind of round and races a ghost every fourth', () => {
    expect(seq('crab')).toEqual(['duel', 'duel', 'duel', 'ghost', 'duel', 'duel', 'duel', 'ghost']);
    expect(seq('cricket')).toEqual(['echo', 'duel', 'echo', 'ghost', 'echo', 'duel', 'echo', 'ghost']);
    expect(seq('eel')).toEqual(['trawl', 'trawl', 'trawl', 'ghost', 'trawl', 'trawl', 'trawl', 'ghost']);
    expect(seq('wasp')).toEqual(['trial', 'duel', 'trial', 'ghost', 'trial', 'duel', 'trial', 'ghost']);
    expect(seq('owl')).toEqual(['heist', 'duel', 'heist', 'ghost', 'heist', 'duel', 'heist', 'ghost']);
  });

  it('rounds carry their family rules and budgets', () => {
    const deal = (kind: 'crab' | 'cricket' | 'wasp' | 'owl' | 'eel') => {
      const enc = new Encounter({ kind, warden: false, rules: plain, met: memoryMet() });
      return [enc.next(), enc.next(), enc.next(), enc.next()];
    };
    expect(deal('crab').every((p) => p.tally)).toBe(true);
    const [echo] = deal('cricket');
    expect(echo.budget).toBe(echoBudget(ECHOES.find((e) => e.id === echo.ch.id)!));
    const [trial] = deal('wasp');
    expect(trial.budget).toBe(trialBudget(TRIALS.find((t) => t.id === trial.ch.id)!));
    const owl = deal('owl');
    expect(owl.map((p) => !!p.heist)).toEqual([true, false, true, false]);
    const [trawl] = deal('eel');
    if (TRAWLS.some((t) => t.id === trawl.ch.id)) expect(trawl.file).toMatch(/\./);
  });

  it('first meetings teach the family with a card and a demo of another round', () => {
    const met = memoryMet();
    const enc = new Encounter({ kind: 'wasp', warden: false, rules: medium, met });
    const first = enc.next();
    expect(first.lesson.map((c) => c.id)).toEqual(['enemy:wasp', 'enc:trial']);
    expect(first.timing).toBe('untimed');
    expect(first.demo!.text).not.toBe(first.ch.text);
  });

  for (const [kind, file] of Object.entries(BOSS_FILES).filter(([k]) => ['crab', 'cricket', 'eel', 'wasp', 'owl'].includes(k))) {
    it(`the ${kind} warden's phases win with their solutions under the family's rules`, () => {
      const enc = new Encounter({ kind: kind as 'crab', warden: true, rules: plain, met: memoryMet() });
      for (let i = 0; i < file.phases.length; i++) {
        const p = enc.next();
        expect(p.phase).toBe(file.phases[i]);
        expect(!!p.tally).toBe(kind === 'crab');
        expect(!!p.heist).toBe(kind === 'owl');
        const { rd, refused } = play(p, p.ch.solution);
        expect(refused).toEqual([]);
        expect(rd.done).toBe(true);
        expect(rd.verdict().crit).toBe(true);
        // a best line (the ghost's, Hard's par) is shorter, and wins under the same rules
        if (p.ch.best) {
          expect(len(p.ch.best)).toBeLessThan(len(p.ch.solution));
          const best = play(p, p.ch.best);
          expect(best.refused, p.ch.best).toEqual([]);
          expect(best.rd.done, p.ch.best).toBe(true);
        }
        // each wound's own fix passes the family's rules too
        const ph = file.phases[i];
        if (ph.kind !== 'edit') continue;
        for (const w of ph.wounds) {
          const from = { ...p, ch: { ...phaseChallenge(ph, file.id, i), cursor: woundStart(ph, w) } };
          expect(play(from, w.fix).refused, w.name).toEqual([]);
        }
      }
      expect(enc.exhausted).toBe(true);
    });
  }
});
