/**
 * One rule for the Gauntlet: a kata under a blot (or a trial's policy) refuses exactly the keys a fight under the
 * same blot refuses, because the puzzle runner asks the battle's seal (src/battle/encounters/seals.ts). Played
 * side by side, key by key, a runner and a battle round refuse the same keys; and nothing the run pool deals
 * under a blot leans on a key a fight would refuse.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Challenge } from '../src/battle/challenges';
import { modSeal } from '../src/battle/encounters/mods';
import { Round, type RoundEvent } from '../src/battle/encounters/round';
import { pressesSealed, sealRefuses } from '../src/battle/encounters/seals';
import type { RoundPlan } from '../src/battle/encounters/types';
import { skillsOf } from '../src/learn/parse';
import { UNDERTEXT } from '../src/learn/undertext';
import { BLOTS, BOONS, combineMods, MAX_BLOTS } from '../src/modes/gauntlet/boons';
import { CURRENT_POOL } from '../src/modes/gauntlet/code';
import { deckItems, fightSpec, nodePuzzles, trialFor } from '../src/modes/gauntlet/content';
import { buildMap, QUIRES } from '../src/modes/gauntlet/map';
import { POLICIES } from '../src/modes/gauntlet/trials';
import { loadRunPool, type RunPool } from '../src/modes/pools';
import { refusal } from '../src/modes/shared/deny';
import { pressesDenied, type Puzzle } from '../src/modes/shared/puzzle';
import { PuzzleRunner } from '../src/modes/shared/runner';
import { mix } from '../src/modes/shared/seed';
import { rules, setDifficulty } from '../src/rules';
import type { EditSession } from '../src/ui/session';
import { parseKeys, Vim } from '../src/vim';
import type { BugKind } from '../src/world/logic';
import { installLooseDom, looseApp } from './modes-dom';

let pool: RunPool;
beforeAll(async () => {
  pool = await loadRunPool(CURRENT_POOL);
});

/** Every deny list a run can meet: each blot alone, each trial policy, and the four blots that deny the most. */
const DENYING = BLOTS.filter((b) => b.mods.deny?.length);
const WORST = [...new Set([...DENYING].sort((a, b) => b.mods.deny!.length - a.mods.deny!.length).slice(0, MAX_BLOTS).flatMap((b) => b.mods.deny!))];
const LISTS: [string, readonly string[]][] = [
  ...DENYING.map((b): [string, readonly string[]] => [b.name, combineMods([b.id]).deny!]),
  ...POLICIES.filter((p) => p.deny.length).map((p): [string, readonly string[]] => [p.name, p.deny]),
  ['the worst four blots', WORST],
];

const TEXT = 'alpha beta (gamma) 12\ndelta, epsilon zeta\neta theta 7 iota\nkappa [lambda] mu';
const CURSOR = { row: 0, col: 0 };

/**
 * Key scripts that probe every corner of the rule: synonyms and two-key spellings, counts (after an operator,
 * the 0 of a count, in Visual mode), searches as addresses, command lines and macros that type a key for you,
 * and denied keys as typed text or as arguments (which stay free).
 */
const SCRIPTS: readonly string[] = [
  'hjkl', ' <BS><C-h>', '<Left><Right><Up><Down>', 'gjgk<C-n><C-p><C-j>', 'wbe', 'WBE',
  'd3w', '2d3w', '10j', '3x', 'y2j', 'c2wnew<Esc>', '"a3yy', '"ap', 'v3ld', 'vjd', 'V2jd', '<C-v>jd', '<C-q>jd',
  'gv', 'gn', 'gN', 'g*', 'g#', '*', '#', 'nN', '/eta<CR>', '?beta<CR>',
  ':/eta/d<CR>', ':?beta?d<CR>', ':2;/iota/d<CR>', ':g/eta/d<CR>', ':g/a/norm x<CR>', ':%norm A;<CR>', ':norm l<CR>',
  'yyp', 'yyP', 'yy]p', 'yy[P', 'yygp', 'yygP', ':pu<CR>', ':put!<CR>', ':2t.<CR>',
  'x', 'X', '<Del>', 'dl', 'ix<Esc>"ayl@a', 'qaxq', 'qawq@a', 'qawq2@a', '@@',
  'xu', 'x:u<CR>', 'x:undo<CR>', 'xu<C-r>', 'xu:red<CR>', 'xU',
  '.', 'x.', 'fa', 'ta', 'Fa', 'Ta', 'dta', 'cfaz<Esc>', 'rx', 'ihello world<Esc>', 'Ahjkl<Esc>',
  '0', '^', '$', '<Home>', '<End>', 'd$', 'd0', 'v$d',
  'iab<Esc>', 'aab<Esc>', 'Iab<Esc>', 'Aab<Esc>', 'oab<Esc>', 'Oab<Esc>', 'sab<Esc>', 'Sab<Esc>', 'Cab<Esc>', 'Rab<Esc>', 'giab<Esc>', 'gIab<Esc>',
  ':s/a/b/<CR>', ':%s/eta/ETA/g<CR>', '&', 'g&', 'J', 'gJ', '>>', '<C-a>', '<C-x>', 'ma`a', "ma'a", 'zz',
];

const PUZZLE: Puzzle = { id: 'test:agree', kind: 'edit', title: 'Agree', prompt: 'Never solved.', text: TEXT, cursor: CURSOR, target: 'never', solution: 'ggdG', source: 'bank' };
const CHALLENGE: Challenge = { kind: 'edit', prompt: '', text: TEXT, cursor: CURSOR, target: 'never', solution: 'ggdG' };
const plan = (deny: readonly string[]): RoundPlan => ({
  type: 'duel',
  ch: CHALLENGE,
  timing: 'clock',
  seal: null,
  hydra: null,
  phase: null,
  phaseNo: 0,
  phases: 0,
  lesson: [],
  demo: null,
  shown: false,
  ban: modSeal({ deny, sealName: 'Rule' }),
});

/**
 * The keys of `script` a kata under `deny` refuses: a refused key never reaches the buffer, so the log does not grow
 * (a command line refused as it runs is handed back whole, so the log loses its keys too).
 */
function kataRefuses(deny: readonly string[], script: string): string[] {
  const r = new PuzzleRunner(looseApp(), { source: 'gauntlet', heading: 'Gauntlet', puzzles: [PUZZLE], deny, denyName: 'Rule', onDone() {}, onQuit() {} });
  r.enter();
  r.update(1);
  r.key('<CR>', false);
  const session = () => (r as unknown as { session: EditSession }).session;
  const refused: string[] = [];
  for (const k of parseKeys(script)) {
    const before = session().log.length;
    r.key(k, false);
    if (session().log.length <= before) refused.push(k);
  }
  return refused;
}

/** The keys of `script` a fight under the same blot refuses (each rings the bell with the seal's message). */
function fightRefuses(deny: readonly string[], script: string): string[] {
  const rd = new Round(plan(deny), rules('easy').battle, { base: 60, perKey: 5 });
  const refused: string[] = [];
  for (const k of parseKeys(script)) {
    const ev: RoundEvent[] = rd.key(k);
    if (ev.some((e) => e.t === 'bell' && e.msg)) refused.push(k);
  }
  return refused;
}

describe('katas and fights refuse the same keys', () => {
  beforeEach(() => {
    installLooseDom();
    // Easy lets arrows through and never refuses key spam, so only the blot is left to refuse anything
    setDifficulty('easy');
  });
  afterEach(() => {
    setDifficulty('medium');
    vi.unstubAllGlobals();
  });

  for (const [name, deny] of LISTS)
    it(`under ${name}`, () => {
      let refusedSomewhere = 0;
      for (const script of SCRIPTS) {
        const kata = kataRefuses(deny, script);
        expect(kata, `${name}: ${script}`).toEqual(fightRefuses(deny, script));
        refusedSomewhere += kata.length;
      }
      // every list refuses something in the scripts, so the comparison is never vacuous
      expect(refusedSomewhere, name).toBeGreaterThan(0);
    });

  it('with no blot, nothing is refused', () => {
    for (const script of SCRIPTS) expect(kataRefuses([], script), script).toEqual([]);
  });

  it('a command line refused as it runs costs no keys in either: both close it and charge only what came before', () => {
    const cases: [readonly string[], string, number][] = [
      [['x', 'X'], 'w:norm x<CR>', 1],
      [['u', 'U', '<C-r>'], 'dw:undo<CR>', 2],
      [['p', 'P'], 'yy:pu<CR>', 2],
      [['h', 'j', 'k', 'l'], ':%norm l<CR>', 0],
    ];
    for (const [deny, script, before] of cases) {
      const r = new PuzzleRunner(looseApp(), { source: 'gauntlet', heading: 'Gauntlet', puzzles: [PUZZLE], deny, denyName: 'Rule', onDone() {}, onQuit() {} });
      r.enter();
      r.update(1);
      r.key('<CR>', false);
      for (const k of parseKeys(script)) r.key(k, false);
      const kata = r as unknown as { session: EditSession; counted: number };
      expect([kata.session.vim.mode, kata.counted], `kata: ${script}`).toEqual(['normal', before]);
      const rd = new Round(plan(deny), rules('easy').battle, { base: 60, perKey: 5 });
      for (const k of parseKeys(script)) rd.key(k);
      expect([rd.vim.mode, rd.keys], `fight: ${script}`).toEqual(['normal', before]);
    }
  });
});

/** Is `tok` refused after typing `before` (from the test buffer) under `deny`? */
function refusedAfter(deny: readonly string[], before: string, tok: string): ReturnType<typeof refusal> {
  const v = new Vim({ text: TEXT, cursor: CURSOR });
  for (const k of parseKeys(before)) v.feed(k);
  return refusal(deny, v, tok);
}
const denyOf = (id: string) => BOONS.get(id)!.mods.deny!;

describe('the rule the katas follow is the seal rule, corners included', () => {
  it('a count after an operator is a count (Numb Fingers)', () => {
    expect(refusedAfter(denyOf('numb-fingers'), 'd', '3')).toBe('key');
    expect(refusedAfter(denyOf('numb-fingers'), 'd', 'w')).toBeNull();
  });

  it('the 0 of a count is not the 0 motion (Short Leash)', () => {
    expect(refusedAfter(denyOf('short-leash'), '1', '0')).toBeNull();
    expect(refusedAfter(denyOf('short-leash'), '', '0')).toBe('key');
    expect(refusedAfter(denyOf('short-leash'), '"a', '0')).toBe('key');
  });

  it('a search used as a line address is a search (Dark Lantern)', () => {
    expect(refusedAfter(denyOf('dark-lantern'), ':/eta/d', '<CR>')).toBe('line');
    expect(refusedAfter(denyOf('dark-lantern'), ':?beta?d', '<CR>')).toBe('line');
    expect(refusedAfter(denyOf('dark-lantern'), ':2d', '<CR>')).toBeNull();
  });

  it('two-key spellings of a denied key are refused (Empty Hands, Blind Eye)', () => {
    for (const two of [']', '[', 'g']) expect(refusedAfter(denyOf('empty-hands'), `yy${two}`, 'p'), two).toBe('key');
    expect(refusedAfter(denyOf('empty-hands'), 'yy', ':')).toBeNull();
    expect(refusedAfter(denyOf('empty-hands'), ':put!', '<CR>')).toBe('line');
    expect(refusedAfter(denyOf('blind-eye'), 'g', 'v')).toBe('key');
    expect(refusedAfter(denyOf('blind-eye'), 'g', 'n')).toBe('key');
  });

  it('what a command line or a macro would type for you is refused, and named for it', () => {
    expect(refusedAfter(denyOf('stone-thumbs'), ':norm x', '<CR>')).toBe('line');
    expect(refusedAfter(denyOf('stone-thumbs'), 'ix<Esc>"ayl@', 'a')).toBe('macro');
    expect(refusedAfter(denyOf('indelible'), 'x:redo', '<CR>')).toBe('line');
    // typed text and arguments stay free
    expect(refusedAfter(denyOf('stone-thumbs'), 'f', 'x')).toBeNull();
    expect(refusedAfter(denyOf('stone-thumbs'), 'i', 'x')).toBeNull();
  });
});

describe('the run pool deals nothing a fight would refuse', () => {
  const SEEDS = Array.from({ length: 8 }, (_, i) => mix(i, 0x5ea1) % 2 ** 30);

  it('every item replays the same under the kata rule and the fight rule, for every deny list', () => {
    for (const [name, deny] of LISTS)
      for (const it of pool.items)
        for (const keys of [it.solution, ...(it.best ? [it.best] : [])]) expect(pressesDenied(it, keys, deny), `${name} ${it.id} ${keys}`).toBe(pressesSealed(it, keys, deny));
  });

  it('decks, katas and trials under every deny list press nothing a fight refuses', () => {
    for (const [name, deny] of LISTS) {
      for (let act = 0; act < QUIRES.length; act++)
        for (const kind of new Set([...QUIRES[act].fights, ...QUIRES[act].elites]))
          for (const it of deckItems(pool, act, kind, deny)) {
            expect(pressesSealed(it, it.solution, deny), `${name} ${kind} ${it.id}`).toBe(false);
            if (it.best) expect(pressesSealed(it, it.best, deny), `${name} ${kind} ${it.id} best`).toBe(false);
          }
      for (const seed of SEEDS)
        for (const node of buildMap(seed, pool).acts.flatMap((a) => a.rows.flat())) {
          if (node.kind === 'puzzle') for (const p of nodePuzzles(seed, node, deny, pool)) expect(pressesSealed(p, p.solution, deny), `${name} ${p.id}`).toBe(false);
          if (node.kind === 'trial') {
            const t = trialFor(seed, node, deny, pool);
            expect(pressesSealed(t.puzzle, t.puzzle.solution, t.deny), `${name} ${t.puzzle.id}`).toBe(false);
          }
        }
    }
  });

  it('the kata rule is the fight rule for every key of every item', () => {
    const [, deny] = LISTS[LISTS.length - 1];
    const seal = modSeal({ deny, sealName: 'Rule' });
    for (const it of pool.items.slice(0, 200)) {
      const v = new Vim({ text: it.text, cursor: it.cursor, readonly: it.kind === 'reach' });
      for (const k of parseKeys(it.solution)) {
        expect(refusal(deny, v, k) !== null, `${it.id} ${k}`).toBe(sealRefuses(seal, v, k));
        v.feed(k);
      }
    }
  });
});

describe("Act III's families in the Gauntlet", () => {
  const ACT3: readonly BugKind[] = UNDERTEXT.map((r) => r.kind);

  it('each is fought in a quire, in the order the Undertext teaches them, with a frozen deck', () => {
    const quireOf = (k: BugKind) => QUIRES.findIndex((q) => q.fights.includes(k));
    for (const k of ACT3) {
      const act = quireOf(k);
      expect(act, k).toBeGreaterThan(0);
      expect(pool.quires[act].decks[k]?.length ?? 0, k).toBeGreaterThanOrEqual(12);
    }
    const order = ACT3.map(quireOf);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("deals its own family's skills: the pool was baked from Act III's decks, not stand-ins", () => {
    for (const region of UNDERTEXT) {
      const act = QUIRES.findIndex((q) => q.fights.includes(region.kind));
      const deck = pool.quires[act].decks[region.kind]!.map((i) => pool.items[i]);
      const own = deck.filter((it) => skillsOf(it.solution).some((id) => region.skills.includes(id)));
      expect(own.length / deck.length, region.kind).toBeGreaterThanOrEqual(2 / 3);
    }
  });

  it('turns up in the frozen maps: every family as a foe, and an Undertext warden as a boss', () => {
    const foes = new Set<string>();
    const bosses = new Set<string>();
    pool.quires.forEach((q, act) =>
      q.layouts.forEach((_, i) => {
        const map = buildMap(i, { ...pool, quires: pool.quires.map((x, j) => (j === act ? { ...x, layouts: [x.layouts[i]] } : x)) });
        for (const n of map.acts[act].rows.flat()) {
          if (n.enemy && n.kind !== 'boss') foes.add(n.enemy);
          if (n.enemy && n.kind === 'boss') bosses.add(n.enemy);
        }
      }),
    );
    for (const k of ACT3) expect(foes.has(k), k).toBe(true);
    expect(bosses.has('mole') || bosses.has('automaton')).toBe(true);
  });

  it('a fight against one still deals under the worst blots', () => {
    for (const k of ACT3) {
      const act = QUIRES.findIndex((q) => q.fights.includes(k));
      const node = { id: `${act}.1.0`, act, row: 1, lane: 0, kind: 'fight' as const, next: [], enemy: k };
      const spec = fightSpec(1, node, rules('medium').battle);
      expect(spec.kind).toBe(k);
      expect(deckItems(pool, act, k, WORST).length, k).toBeGreaterThanOrEqual(5);
    }
  });
});
