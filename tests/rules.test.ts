import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENEMIES } from '../src/battle/challenges';
import { Encounter } from '../src/battle/encounters/encounter';
import { paceFor, readingGrace } from '../src/battle/encounters/judge';
import { memoryMet } from '../src/battle/encounters/lessons';
import { Round } from '../src/battle/encounters/round';
import { HOME_FLAG, loadArenaBest, newSave, recordArena } from '../src/core/save';
import { rng } from '../src/core/util';
import { DIFFICULTIES, DIFFICULTY_INFO, rules, setDifficulty, type BattleRules, type Difficulty, type Rules } from '../src/rules';
import { DIFFICULTY_WARNING } from '../src/rules/newgame';
import { FAMILIARITIES, FAMILIARITY_INFO, startKit } from '../src/rules/start';
import { hasRune, RUNE_NAMES, SCROLLS, scrollById } from '../src/world/content';
import type { BugKind } from '../src/world/logic';
import { shrineHeals } from '../src/world/stakes';

/** Stands in for the browser's localStorage. */
class MemoryStorage {
  private m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
}

const INF = Number.POSITIVE_INFINITY;
/** Each mode next to the one just harder than it. */
const NEIGHBOURS = DIFFICULTIES.slice(1).map((harder, i) => [DIFFICULTIES[i], harder] as const);
const rank =
  <T extends string>(...order: T[]) =>
  (v: T) =>
    order.indexOf(v);
const PARS = Array.from({ length: 15 }, (_, i) => i + 1);

/** More is kinder: clocks, hearts, heals and help. Easy ≥ Medium ≥ Hard ≥ Hardcore. */
const KINDER: Record<string, (r: Rules) => number> = {
  'battle.grace (waiting for the first key is endless grace)': (r) => (r.battle.clockOnFirstKey ? INF : r.battle.grace),
  // reading time grows with the file where the rules give it, but never past what an easier mode gives
  ...Object.fromEntries(
    [1, 5, 13, 21, 60].map((rows) => [`battle reading time for a ${rows}-line buffer`, (r: Rules) => (r.battle.clockOnFirstKey ? INF : readingGrace(r.battle, rows))]),
  ),
  'battle.critSlack': (r) => r.battle.critSlack,
  'battle.budgetSlack (spare keys in an echo or trial budget)': (r) => r.battle.budgetSlack,
  'battle.healOnWin': (r) => r.battle.healOnWin,
  'battle.hintRungs': (r) => r.battle.hintRungs,
  'battle.freeFirstTimeout': (r) => +r.battle.freeFirstTimeout,
  'battle.timeoutReveals': (r) => rank('none', 'shape', 'solution')(r.battle.timeoutReveals),
  'battle.restart': (r) => rank('sealed', 'keep-count', 'free')(r.battle.restart),
  'battle.arrows': (r) => rank('refused', 'allowed')(r.battle.arrows),
  'battle.repeatLimit (0 = no limit)': (r) => (r.battle.repeatLimit === 0 ? INF : r.battle.repeatLimit),
  'battle.fleeWardens': (r) => +r.battle.fleeWardens,
  'battle.showDiff': (r) => +r.battle.showDiff,
  'battle.lessons': (r) => +r.battle.lessons,
  'battle.coach': (r) => rank('off', 'summary', 'big', 'over-par')(r.battle.coach),
  'world.startHearts': (r) => r.world.startHearts,
  'world.bugStep (slowest)': (r) => r.world.bugStep[1],
  'world.bugStep (fastest)': (r) => r.world.bugStep[0],
  'world.shrineHeal': (r) => rank('never', 'once', 'always')(r.world.shrineHeal),
  'world.heldKeyWalk': (r) => +r.world.heldKeyWalk,
  'world.hud': (r) => +r.world.hud,
  'golf.hints': (r) => rank('none', 'nudge', 'ladder')(r.golf.hints),
  'golf.attempts (null = unlimited)': (r) => r.golf.attempts ?? INF,
  'golf.showPar': (r) => +r.golf.showPar,
  'arena.hearts': (r) => r.arena.hearts,
  'arena.healPerWave': (r) => r.arena.healPerWave,
};

/** More is harsher: costs and damage. Easy ≤ Medium ≤ Hard ≤ Hardcore. */
const HARSHER: Record<string, (r: Rules) => number> = {
  'battle.timeoutDamage': (r) => r.battle.timeoutDamage,
  'battle.timeoutDamageWarden': (r) => r.battle.timeoutDamageWarden,
  'battle.fleeCost': (r) => r.battle.fleeCost,
  'battle.enemyHpScale': (r) => r.battle.enemyHpScale,
  // a half-heart outweighs any clock penalty, so hearts are compared first
  'battle.bell (half-hearts, then clock)': (r) => r.battle.bellHalfHearts * 1000 + r.battle.bellClock,
  'battle.critPar': (r) => rank('teach', 'best')(r.battle.critPar),
  'battle.critClean': (r) => +r.battle.critClean,
  'battle.timeoutNewChallenge': (r) => +r.battle.timeoutNewChallenge,
  'battle.overParHeals': (r) => +r.battle.overParHeals,
  'world.hazardDamage': (r) => r.world.hazardDamage,
  'world.bugChase': (r) => r.world.bugChase,
  'world.defeat': (r) => rank('retry', 'shrine', 'entry', 'rewind')(r.world.defeat),
  'golf.bellIsStroke': (r) => +r.golf.bellIsStroke,
  'golf.clearWith': (r) => rank('any', 'silver', 'gold', 'ace')(r.golf.clearWith),
  'arena.scoreScale (a harder run pays more)': (r) => r.arena.scoreScale,
};

/** Battle clock in seconds; Medium's null means each enemy's own numbers. */
const clock = (r: Rules, e: { timeBase: number; timePerKey: number }, par: number) =>
  (r.battle.clockBase ?? e.timeBase) + (r.battle.clockPerKey ?? e.timePerKey) * par;

/** Keys allowed before the bug strikes at once (no budget = unlimited). */
const budget = (r: Rules, par: number) => (r.battle.overBudget ? Math.max(par + r.battle.overBudget.plus, r.battle.overBudget.factor * par) : INF);

describe('difficulty ladder', () => {
  it('has four modes, each with its own table', () => {
    expect(DIFFICULTIES).toEqual(['easy', 'medium', 'hard', 'hardcore']);
    for (const d of DIFFICULTIES) expect(rules(d).difficulty).toBe(d);
  });

  it('every mode sets exactly the fields Medium does', () => {
    const shape = (r: Rules) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'object' ? Object.keys(v).sort() : typeof v]));
    for (const d of DIFFICULTIES) expect(shape(rules(d)), d).toEqual(shape(rules('medium')));
  });

  for (const [name, kind] of Object.entries(KINDER)) {
    it(`never gets kinder going up: ${name}`, () => {
      for (const [easier, harder] of NEIGHBOURS) expect(kind(rules(easier)), `${easier} vs ${harder}`).toBeGreaterThanOrEqual(kind(rules(harder)));
    });
  }

  for (const [name, harsh] of Object.entries(HARSHER)) {
    it(`never gets cheaper going up: ${name}`, () => {
      for (const [easier, harder] of NEIGHBOURS) expect(harsh(rules(easier)), `${easier} vs ${harder}`).toBeLessThanOrEqual(harsh(rules(harder)));
    });
  }

  it('battle clocks shrink for every enemy at every par', () => {
    for (const e of Object.values(ENEMIES)) {
      for (const par of PARS) {
        for (const [easier, harder] of NEIGHBOURS) {
          expect(clock(rules(easier), e, par), `${e.kind} par ${par}: ${easier} vs ${harder}`).toBeGreaterThanOrEqual(clock(rules(harder), e, par));
        }
      }
    }
  });

  it('key budgets shrink at every par', () => {
    for (const par of PARS) for (const [easier, harder] of NEIGHBOURS) expect(budget(rules(easier), par)).toBeGreaterThanOrEqual(budget(rules(harder), par));
  });

  it('each hint rung costs at least as much in a harder mode, and every rung has a price', () => {
    for (const d of DIFFICULTIES) expect(rules(d).battle.hintCost.length, d).toBe(rules(d).battle.hintRungs);
    for (const [easier, harder] of NEIGHBOURS) {
      const a = rules(easier).battle.hintCost;
      const b = rules(harder).battle.hintCost;
      for (let i = 0; i < Math.min(a.length, b.length); i++) expect(a[i], `rung ${i + 1}: ${easier} vs ${harder}`).toBeLessThanOrEqual(b[i]);
    }
  });
});

describe('Medium', () => {
  it('keeps the numbers in src/rules/index.ts', () => {
    expect(rules('medium')).toEqual({
      difficulty: 'medium',
      battle: {
        clockBase: null,
        clockPerKey: null,
        grace: 2,
        clockOnFirstKey: false,
        gracePerLine: 0,
        graceLineMax: 0,
        critPar: 'teach',
        critSlack: 0,
        critClean: false,
        budgetSlack: 4,
        timeoutDamage: 1,
        timeoutDamageWarden: 2,
        freeFirstTimeout: false,
        timeoutReveals: 'shape',
        timeoutNewChallenge: false,
        hintRungs: 4,
        hintCost: [0, 0, 0, 1],
        hintFrom: 1,
        restart: 'keep-count',
        arrows: 'refused',
        bellClock: 0,
        bellHalfHearts: 0,
        repeatLimit: 0,
        overBudget: null,
        overParHeals: false,
        enemyHpScale: 1,
        enemyHpMin: 1,
        critDamage: 2,
        healOnWin: 2,
        fleeCost: 0,
        fleeWardens: false,
        introSeconds: 0.6,
        hitSeconds: 0.4,
        showDiff: true,
        lessons: true, goalFadeSeconds: null, ghostDuring: true,
        coach: 'big',
      },
      world: { startHearts: 3, hazardDamage: 1, defeat: 'shrine', bugStep: [0.75, 1.35], bugChase: 4, shrineHeal: 'always', heldKeyWalk: true, hud: true },
      golf: { tee: 'Club', hints: 'ladder', attempts: null, bellIsStroke: false, showPar: true, clearWith: 'silver' },
      arena: { hearts: 4, healPerWave: 2, scoreScale: 1 },
    });
  });
});

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Seconds of clock per key of par, median over the timed rounds that seeded fights against one enemy deal. */
function secondsPerParKey(r: BattleRules, kind: BugKind, warden: boolean): number {
  const per: number[] = [];
  for (let seed = 1; seed <= 16; seed++) {
    const enc = new Encounter({ kind, warden, rules: r, met: memoryMet(), r: rng(seed * 7919), lessons: false });
    const pace = paceFor(r, ENEMIES[kind], warden);
    for (let i = 0; i < 4 && !enc.exhausted; i++) {
      const plan = enc.next();
      if (plan.timing === 'untimed') continue;
      const round = new Round(plan, r, pace);
      if (round.par > 0) per.push(round.clockMax / round.par);
    }
  }
  return median(per);
}

describe('Hard and Hardcore', () => {
  it('neither step up the clock ladder is a cliff: Hard keeps over half of Medium\'s clock, and Hardcore over half of Hard\'s', () => {
    const types = (Object.keys(ENEMIES) as BugKind[]).flatMap((kind) => [false, true].map((warden) => [kind, warden] as const));
    const step = (easier: Difficulty, harder: Difficulty) =>
      median(types.map(([kind, warden]) => secondsPerParKey(rules(harder).battle, kind, warden) / secondsPerParKey(rules(easier).battle, kind, warden)));
    // Hard once took 0.50 of Medium's seconds per par key and Hardcore 0.69 of Hard's: Hard took half the clock's
    // step along with all of the damage step. Medium and Hardcore fix the product (about 0.35), so both bounds
    // hold only while Hard sits near the middle.
    expect(step('medium', 'hard')).toBeGreaterThan(0.53);
    expect(step('hard', 'hardcore')).toBeGreaterThan(0.53);
  });

  it('a shrine cleared at gold rests the hero once per region visit, on Hardcore as on Hard', () => {
    const visit = { finished: true, healedThisVisit: false, hp: 1, maxHp: 6 };
    for (const d of ['hard', 'hardcore'] as const) {
      const rule = rules(d).world.shrineHeal;
      expect(shrineHeals(rule, visit), d).toBe(true);
      expect(shrineHeals(rule, { ...visit, healedThisVisit: true }), d).toBe(false);
      expect(shrineHeals(rule, { ...visit, finished: false }), d).toBe(false);
    }
  });
});

describe('DIFFICULTY_INFO', () => {
  it('describes every mode for the picker', () => {
    expect(Object.keys(DIFFICULTY_INFO).sort()).toEqual([...DIFFICULTIES].sort());
    const names = new Set<string>();
    for (const d of DIFFICULTIES) {
      const info = DIFFICULTY_INFO[d];
      expect(info.name.trim(), d).not.toBe('');
      expect(info.tagline.trim(), d).not.toBe('');
      expect(info.points.length, d).toBeGreaterThanOrEqual(1);
      expect(info.points.length, d).toBeLessThanOrEqual(4);
      for (const p of info.points) expect(p.trim(), d).not.toBe('');
      names.add(info.name);
    }
    expect(names.size).toBe(DIFFICULTIES.length);
  });

  it('warns only about real modes, in one line', () => {
    for (const [d, text] of Object.entries(DIFFICULTY_WARNING)) {
      expect(DIFFICULTIES).toContain(d);
      expect(text).not.toMatch(/\n/);
    }
    expect(DIFFICULTY_WARNING.hardcore).toBeTruthy();
  });

  it('says how a mode plays, never how well you know Vim (the setup asks that separately)', () => {
    for (const d of DIFFICULTIES) {
      const words = [DIFFICULTY_INFO[d].tagline, ...DIFFICULTY_INFO[d].points, DIFFICULTY_WARNING[d] ?? ''].join(' ');
      expect(words, d).not.toMatch(/\bVim\b/);
    }
  });
});

describe('newSave', () => {
  beforeEach(() => setDifficulty('medium'));

  it('keeps working without options: the mode in effect, the home row, hearts from the rules', () => {
    const s = newSave();
    expect(s.difficulty).toBe('medium');
    expect(s.runes).toEqual([]);
    expect(s.scrolls).toEqual(['basics']);
    for (const d of DIFFICULTIES) expect(newSave(d).maxHp, d).toBe(rules(d).world.startHearts * 2);
  });

  it('"I know the basics" starts with w b e x 0 $ and the scrolls that teach them', () => {
    const s = newSave('hard', { familiarity: 'basics' });
    expect(s.difficulty).toBe('hard');
    expect(s.runes).toEqual(['w', 'b', 'e', 'x', '0', '$']);
    expect(s.scrolls).toEqual(['basics', 'edits', 'words', 'fixes', 'blade', 'dash']);
    expect(hasRune(s.runes, 'W')).toBe(true);
    expect(hasRune(s.runes, 'gg')).toBe(false);
    expect(hasRune(s.runes, 'f')).toBe(false);
  });

  it('"Vim is my home" starts with every rune and every scroll the road teaches', () => {
    const s = newSave('hardcore', { familiarity: 'home' });
    for (const key of Object.keys(RUNE_NAMES)) expect(hasRune(s.runes, key), key).toBe(true);
    const knowledge = SCROLLS.filter((sc) => sc.keys.length > 0 && !sc.bonus).map((sc) => sc.id);
    expect([...s.scrolls].sort()).toEqual([...knowledge].sort());
    expect(s.scrolls).not.toContain('heart'); // a heart container is found, not known
    // bonus pages stay the reward of their secret vaults
    for (const sc of SCROLLS.filter((x) => x.bonus)) expect(s.scrolls, sc.id).not.toContain(sc.id);
    expect(s.maxHp).toBe(rules('hardcore').world.startHearts * 2);
    // the world skips the newcomer's walking toast for a hero who starts at home
    expect(s.flags).toContain(HOME_FLAG);
    expect(newSave('hard', { familiarity: 'basics' }).flags).not.toContain(HOME_FLAG);
  });

  it('never shares kit arrays between saves', () => {
    const a = newSave('easy', { familiarity: 'basics' });
    a.runes.push('%');
    expect(newSave('easy', { familiarity: 'basics' }).runes).not.toContain('%');
  });

  it('every kit names real runes and scrolls, and every choice is described', () => {
    for (const f of FAMILIARITIES) {
      const kit = startKit(f);
      expect(kit.scrolls[0], f).toBe('basics');
      for (const r of kit.runes) expect(Object.keys(RUNE_NAMES), `${f}: ${r}`).toContain(r);
      for (const id of kit.scrolls) expect(scrollById(id), `${f}: ${id}`).toBeDefined();
      expect(FAMILIARITY_INFO[f].label.trim()).not.toBe('');
    }
    // the basics blurb shows the very keys the kit grants
    for (const r of startKit('basics').runes) expect(FAMILIARITY_INFO.basics.blurb).toContain(`\`${r}\``);
  });
});

describe('Arena bests', () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
    setDifficulty('medium');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('are kept per difficulty', () => {
    expect(recordArena(120, 'hard')).toBe(true);
    expect(recordArena(80, 'easy')).toBe(true);
    expect(loadArenaBest('hard')).toBe(120);
    expect(loadArenaBest('easy')).toBe(80);
    expect(loadArenaBest('medium')).toBe(0);
    expect(recordArena(100, 'hard')).toBe(false);
    expect(recordArena(121, 'hard')).toBe(true);
    expect(loadArenaBest('hard')).toBe(121);
  });

  it('default to the mode in effect, which is what the battle scene relies on', () => {
    setDifficulty('hardcore');
    expect(recordArena(40)).toBe(true);
    expect(loadArenaBest()).toBe(40);
    expect(loadArenaBest('medium')).toBe(0);
  });

  it('count the single best kept before modes existed as the Medium best', () => {
    storage.setItem('glyphwalker.arena.v1', '300');
    expect(loadArenaBest('medium')).toBe(300);
    expect(loadArenaBest('hard')).toBe(0);
    expect(recordArena(250, 'medium')).toBe(false);
    expect(recordArena(50, 'hard')).toBe(true);
    expect(JSON.parse(storage.getItem('glyphwalker.arena.v2')!)).toEqual({ medium: 300, hard: 50 });
    expect(recordArena(301, 'medium')).toBe(true);
    expect(loadArenaBest('medium')).toBe(301);
  });

  it('survive a damaged record and ignore nonsense scores', () => {
    storage.setItem('glyphwalker.arena.v2', '{"hard":"lots","nightmare":9,');
    expect(loadArenaBest('hard')).toBe(0);
    expect(recordArena(Number.NaN, 'hard')).toBe(false);
    expect(recordArena(10, 'hard')).toBe(true);
    expect(loadArenaBest('hard')).toBe(10);
  });
});
