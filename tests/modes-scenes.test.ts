/**
 * The mode scenes driven key by key on a loose DOM (tests/modes-dom.ts): what reaches a kata, a hole or a drill,
 * what a result card lets through, and what a round writes to the ledger.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RULE_CARDS, ruleHole } from '../src/golf/club';
import { GolfScene } from '../src/golf/scene';
import { blankEntry, DAY, loadLedger, neededSkills, saveLedger, type Ledger } from '../src/learn/ledger';
import { SKILLS } from '../src/learn/skills';
import { blankTally, encodeTally, loadTally, TALLY_KEY } from '../src/learn/tally';
import { drillable } from '../src/modes/practice/deck';
import { DrillRun } from '../src/modes/practice/runs';
import { PracticeScene } from '../src/modes/practice/scene';
import type { Puzzle, PuzzleResult } from '../src/modes/shared/puzzle';
import { PuzzleRunner, type RunnerConfig } from '../src/modes/shared/runner';
import { setDifficulty } from '../src/rules';
import type { EditSession } from '../src/ui/session';
import { parseKeys } from '../src/vim';
import { installLooseDom, looseApp, typeKeys } from './modes-dom';

beforeEach(() => {
  installLooseDom();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const TRIM: Puzzle = { id: 'test:trim', kind: 'edit', title: 'Trim', prompt: 'Delete the first word.', text: 'alpha beta', cursor: { row: 0, col: 0 }, target: 'beta', solution: 'dw', source: 'bank' };

/** The runner's private state, as the tests read it. */
type RunnerState = { view: string; session: EditSession; counted: number; free: number };
const peek = (r: PuzzleRunner) => r as unknown as RunnerState;

/** A runner on its first ready card, past the card's guard. */
function runner(cfg: Partial<RunnerConfig> = {}) {
  const results: PuzzleResult[] = [];
  const r = new PuzzleRunner(looseApp(), { source: 'daily', heading: 'Daily Kata #1', puzzles: [TRIM], onResult: (_i, x) => results.push(x), onDone() {}, onQuit() {}, ...cfg });
  r.enter();
  r.update(1);
  return { r, results };
}

describe('the puzzle runner', () => {
  it('a held Enter that began the kata types nothing into it; a fresh press arms the keys again', () => {
    const { r } = runner();
    r.key('<CR>');
    expect(peek(r).view).toBe('play');
    // the Enter that began it, still held: the game's own repeat
    for (let i = 0; i < 5; i++) r.key('<CR>', true);
    expect(peek(r).session.log).toEqual([]);
    expect(peek(r).counted).toBe(0);
    // a key pressed in the kata and then held repeats as usual
    r.key('x');
    r.key('x', true);
    expect(peek(r).session.log).toEqual(['x', 'x']);
  });

  it('a free colon that opens a host command is not taken off twice (Loop Charm+)', () => {
    const { r, results } = runner({ source: 'gauntlet', freeKeys: ['q', '@', ':'] });
    r.key('<CR>');
    for (let i = 0; i < 6; i++) typeKeys(r, parseKeys(':hint<CR>'));
    expect(peek(r).counted).toBe(0);
    expect(peek(r).free).toBe(0);
    typeKeys(r, parseKeys('dw'));
    expect(results[0]).toMatchObject({ solved: true, keys: 2, par: 2 });
  });

  it('a free colon that runs a real command line still saves its key', () => {
    const { r, results } = runner({ source: 'gauntlet', freeKeys: [':'] });
    r.key('<CR>');
    typeKeys(r, parseKeys(':s/alpha //<CR>'));
    expect(results[0]).toMatchObject({ solved: true, keys: 11 });
  });

  it('a host command typed after a free key keeps that key free', () => {
    const { r, results } = runner({ source: 'gauntlet', freeKeys: ['w'] });
    r.key('<CR>');
    typeKeys(r, parseKeys('w:hint<CR>bdw'));
    expect(peek(r).free).toBe(1);
    expect(results[0]).toMatchObject({ solved: true, keys: 3 });
  });

  describe('under a deny list (a trial policy, a blot)', () => {
    const LINES: Puzzle = { id: 'test:lines', kind: 'edit', title: 'Lines', prompt: 'Change it.', text: 'alpha beta\ngamma delta\nzeta eta', cursor: { row: 0, col: 0 }, target: 'done', solution: 'ggdG', source: 'bank' };
    const STILL = ['h', 'j', 'k', 'l'];
    const DRY = ['i', 'a', 'I', 'A', 'o', 'O', 's', 'S', 'c', 'C', 'R'];
    const cases: [string, readonly string[], string, string[]][] = [
      // [rule, the keys it denies, keys typed, the keys that reach the buffer and stay in the log] (a command line
      // refused as it runs is handed back whole: none of its keys stay)
      ['Still Hands: space', STILL, '<Space><Space>', []],
      ['Still Hands: backspace and CTRL-H', STILL, 'w<BS><C-h>', ['w']],
      ['Still Hands: gj and gk', STILL, 'gj<Esc>gk', ['g', '<Esc>', 'g']],
      ['Still Hands: CTRL-N, CTRL-J and CTRL-P', STILL, '<C-n><C-j>+<C-p>', ['+']],
      ['Still Hands: :normal', STILL, ':norm l<CR>', []],
      ['Still Hands: still allows words, finds and l as an argument', STILL, 'wfldl', ['w', 'f', 'l', 'd', 'l']],
      ['Lame Step: space and backspace', ['h', 'l'], '<Space>w<BS>', ['w']],
      ['Dry Quill: gI and gi', DRY, 'gI<Esc>gi', ['g', '<Esc>', 'g']],
      ['Dry Quill: :normal that inserts', DRY, ':%norm Ahi<CR>', []],
      ['Bare Count: CTRL-Q, gv and gn', ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'v', 'V', '<C-v>'], '<C-q>gv<Esc>gn', ['g', '<Esc>', 'g']],
      ['Stone Thumbs: Del, and x by :normal', ['x', 'X'], '<Del>:norm x<CR>', []],
      ['Stone Thumbs: :normal that types no x', ['x', 'X'], ':norm dw<CR>', [':', 'n', 'o', 'r', 'm', ' ', 'd', 'w', '<CR>']],
      ['Stone Thumbs: a macro of a yanked x', ['x', 'X'], 'ix<Esc>"ayl@a', ['i', 'x', '<Esc>', '"', 'a', 'y', 'l', '@']],
      ['Stone Thumbs: a macro that types no x', ['x', 'X'], 'qawq@a', ['q', 'a', 'w', 'q', '@', 'a']],
      ['Indelible: :undo and :redo', ['u', 'U', '<C-r>'], 'x:u<CR>', ['x']],
      ['Empty Hands: gp and :put', ['p', 'P'], 'yygp<Esc>:pu<CR>', ['y', 'y', 'g', '<Esc>']],
      ['Dark Lantern: g* and g#', ['/', '?', '*', '#', 'n', 'N'], 'g*<Esc>g#', ['g', '<Esc>', 'g']],
      ['Short Leash: Home and End', ['0', '^', '$'], '<End><Home>', []],
    ];
    for (const [name, deny, keys, reached] of cases) {
      it(name, () => {
        const { r } = runner({ source: 'gauntlet', puzzles: [LINES], deny, denyName: 'Rule' });
        r.key('<CR>');
        typeKeys(r, parseKeys(keys));
        expect(peek(r).session.log).toEqual(reached);
      });
    }

    it('arrows walk like h j k l even where the difficulty allows arrows', () => {
      setDifficulty('easy');
      try {
        const { r } = runner({ source: 'gauntlet', puzzles: [LINES], deny: STILL, denyName: 'Still Hands' });
        r.key('<CR>');
        typeKeys(r, parseKeys('<Down><Right>w<Left><Up>'));
        expect(peek(r).session.log).toEqual(['w']);
      } finally {
        setDifficulty('medium');
      }
    });
  });

  describe('what it writes to the ledger', () => {
    const now = Math.floor(Date.now() / 60000);
    /** Every skill the trim needs, fluent and not due for days. */
    function fluent(): Ledger {
      const led: Ledger = { skills: {} };
      for (const id of neededSkills({ solution: TRIM.solution })) {
        led.skills[id] = { ...blankEntry(), stage: 3, seen: 9, used: 9, clean: 9, last: now - 60, box: 4, due: now + 5 * DAY, hist: 31, histN: 5, sources: 3, first: now - 30 * DAY };
      }
      return led;
    }

    it('practice (a replay of shown solutions, or the learner trio) is not recorded: no failure, no demotion, no broken run', () => {
      saveLedger(fluent());
      localStorage.setItem(TALLY_KEY, encodeTally({ ...blankTally(), run: 7, bestRun: 7 }));
      const before = loadLedger();
      for (let round = 0; round < 2; round++) {
        const { r, results } = runner({ practice: true });
        r.key('<CR>');
        typeKeys(r, parseKeys('dw'));
        expect(results[0]).toMatchObject({ solved: true, keys: 2 });
      }
      expect(loadLedger()).toEqual(before);
      expect(loadTally().run).toBe(7);
    });

    it('a counted kata is recorded', () => {
      saveLedger(fluent());
      const [id] = neededSkills({ solution: TRIM.solution });
      const { r } = runner();
      r.key('<CR>');
      typeKeys(r, parseKeys('dw'));
      const e = loadLedger().skills[id];
      expect(e.seen).toBe(10);
      expect(e.fails).toBe(0);
      expect(e.stage).toBe(3);
      expect(loadTally().by.daily.clean).toBe(1);
    });
  });
});

type GolfState = { view: string; session: EditSession };
const golf = (g: GolfScene) => g as unknown as GolfState;

describe('the golf scene', () => {
  it('a held Enter on the hole list, or on the medal card, types nothing into the hole it opens', () => {
    const g = new GolfScene(looseApp(), { onExit() {} });
    g.enter();
    g.key('<CR>');
    expect(golf(g).view).toBe('play');
    for (let i = 0; i < 5; i++) g.key('<CR>', true);
    expect(golf(g).session.log).toEqual([]);
    typeKeys(g, parseKeys('Wx'));
    expect(golf(g).view).toBe('done');
    g.update(1);
    g.key('<CR>');
    expect(golf(g).view).toBe('play');
    for (let i = 0; i < 5; i++) g.key('<CR>', true);
    expect(golf(g).session.log).toEqual([]);
  });

  it("a Club Rules card's coach never recommends the keys the card refuses", () => {
    const card = RULE_CARDS.find((c) => c.policy === 'no-dot')!;
    const row = card.rows.find((r) => r.hole === 'g21')!;
    const g = new GolfScene(looseApp(), { onExit() {} });
    g.enter();
    (g as unknown as { play(h: unknown, c: unknown): void }).play(ruleHole(card, row), card);
    typeKeys(g, parseKeys(row.naive));
    expect(golf(g).view).toBe('done');
    const html = (g as unknown as { root: { querySelector(s: string): { innerHTML: string } } }).root.querySelector('.gp-result').innerHTML;
    expect(html).toContain('No dot');
    // the tip reads "r; twice: try ." on the plain hole
    expect(html).not.toContain('try <kbd>.</kbd>');
  });

  it('on the Iron tee a held key that rings pays its bell once and stops repeating', () => {
    setDifficulty('hardcore');
    try {
      const g = new GolfScene(looseApp(), { holeId: 'h1', onExit() {} });
      g.enter();
      const strokes = () => (g as unknown as { strokes: number }).strokes;
      g.key('k'); // up from the top line: a key and, on the Iron tee, a bell's stroke
      expect(strokes()).toBe(2);
      for (let i = 0; i < 20; i++) g.key('k', true);
      // the first repeat is typed (and rings for free); the rest never reach the hole
      expect(strokes()).toBe(3);
      g.key('k'); // a fresh press pays again
      expect(strokes()).toBe(5);
    } finally {
      setDifficulty('medium');
    }
  });

  it('a key typed just after the solve does not dismiss the medal card', () => {
    const g = new GolfScene(looseApp(), { holeId: 'h2', onExit() {} });
    g.enter();
    typeKeys(g, parseKeys('wwireally <Esc>'));
    expect(golf(g).view).toBe('done');
    // the habitual second Esc, or an Enter typed ahead
    g.key('<Esc>');
    g.key('<CR>');
    g.update(0.2);
    g.key('n');
    expect(golf(g).view).toBe('done');
    // a held key never dismisses it either
    g.update(1);
    g.key('q', true);
    expect(golf(g).view).toBe('done');
    g.key('q');
    expect(golf(g).view).toBe('list');
  });
});

type PracticeState = { view: string; finished: boolean; seed: number; session: EditSession; item: { challenge: { solution: string } }; begin(run: DrillRun): void };
const practice = (s: PracticeScene) => s as unknown as PracticeState;
const DRILLED = SKILLS.find((k) => k.id === 'op.delete' && drillable(k.id))!.id;

describe('the Practice scene', () => {
  function drilling() {
    const s = new PracticeScene(looseApp());
    s.enter();
    // the same rounds every time (the scene seeds from the clock)
    practice(s).seed = 7;
    practice(s).begin(new DrillRun(DRILLED));
    return s;
  }

  it('a held Enter that started a drill types nothing into its round', () => {
    const s = new PracticeScene(looseApp());
    s.enter();
    s.key('<CR>');
    expect(practice(s).view).toBe('round');
    for (let i = 0; i < 5; i++) s.key('<CR>', true);
    expect(practice(s).session.log).toEqual([]);
  });

  it('a second Esc right after a solve neither ends the run nor deals the next round', () => {
    const s = drilling();
    typeKeys(s, parseKeys(practice(s).item.challenge.solution));
    expect(practice(s).finished).toBe(true);
    const solved = practice(s).session;
    s.key('<Esc>');
    s.key('<CR>');
    expect(practice(s).view).toBe('round');
    expect(practice(s).session).toBe(solved);
    // later, Esc still does not end the run: q does (and Enter deals the next round)
    s.update(1);
    s.key('<Esc>');
    expect(practice(s).view).toBe('round');
    s.key('q');
    expect(practice(s).view).toBe('summary');
  });

  it('the next round deals once the guard has passed, and a held Enter does not type into it', () => {
    const s = drilling();
    typeKeys(s, parseKeys(practice(s).item.challenge.solution));
    const solved = practice(s).session;
    s.update(1);
    s.key('<CR>');
    expect(practice(s).finished).toBe(false);
    expect(practice(s).session).not.toBe(solved);
    for (let i = 0; i < 5; i++) s.key('<CR>', true);
    expect(practice(s).session.log).toEqual([]);
  });
});
