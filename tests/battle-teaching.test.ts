/**
 * What the battle teaches by example: par lines, ghost demos and the recap after a round. The Elder's very first
 * lesson is that `3l` beats `l l l`, so nothing the game offers as a model may walk in bare steps, use a motion
 * the road has not taught yet, or call a longer line "best".
 */
import { describe, expect, it } from 'vitest';
import { challengeDeck, EDITS, KEYS_BASIC, makeReach, reachRoute, shortestKeys } from '../src/battle/challenges';
import { TALLY_DUELS } from '../src/battle/encounters/act2/crab';
import { DOT_DUELS, ECHOES } from '../src/battle/encounters/act2/cricket';
import { TRAWLS } from '../src/battle/encounters/act2/eel';
import { HEISTS } from '../src/battle/encounters/act2/owl';
import { TRIALS } from '../src/battle/encounters/act2/wasp';
import { BOSS_FILES } from '../src/battle/encounters/bossfiles';
import { HYDRAS } from '../src/battle/encounters/hydras';
import { coach } from '../src/learn/coach';
import { Encounter } from '../src/battle/encounters/encounter';
import { recapFacts } from '../src/battle/encounters/judge';
import { critRule, howToFight, memoryMet } from '../src/battle/encounters/lessons';
import { Round } from '../src/battle/encounters/round';
import type { RoundPlan } from '../src/battle/encounters/types';
import type { Challenge } from '../src/battle/challenges';
import { rng } from '../src/core/util';
import { rules } from '../src/rules';
import { parseKeys, Vim } from '../src/vim';
import { knowsMotion } from '../src/world/content';

const plan = (ch: Challenge): RoundPlan => ({ type: 'duel', ch, timing: 'clock', seal: null, hydra: null, phase: null, phaseNo: 0, phases: 0, lesson: [], demo: null, shown: false });

/** Replays `keys` from the challenge's start and says where the cursor lands. */
function landing(ch: Challenge, keys: string) {
  const v = new Vim({ text: ch.text, cursor: ch.cursor, readonly: true });
  v.feedKeys(keys);
  return v.cursor;
}

/** The steps of a route in order, each with the count typed before it (1 when bare). */
function steps(keys: string): { n: number; key: string }[] {
  const out: { n: number; key: string }[] = [];
  let count = '';
  for (const k of parseKeys(keys)) {
    if (/^[0-9]$/.test(k) && (count || k !== '0')) count += k;
    else {
      out.push({ n: count ? Number(count) : 1, key: k });
      count = '';
    }
  }
  return out;
}

/** Three bare `l`s (or `h`, `j`, `k`) in a row: the habit a count replaces. */
const spams = (keys: string) => steps(keys).some((s, i, all) => i >= 2 && s.n === 1 && 'hjkl'.includes(s.key) && [all[i - 1], all[i - 2]].every((p) => p.n === 1 && p.key === s.key));

describe('reach routes model counted motions', () => {
  it('a count beats repeated steps', () => {
    const text = 'abcdefgh\nabcdefgh\nabcdefgh';
    expect(shortestKeys(text, { row: 0, col: 0 }, { row: 0, col: 6 }, ['h', 'j', 'k', 'l'])).toBe('6l');
    expect(['2k5h', '5h2k']).toContain(shortestKeys(text, { row: 2, col: 7 }, { row: 0, col: 2 }, ['h', 'j', 'k', 'l']));
    expect(reachRoute(text, { row: 0, col: 0 }, { row: 1, col: 1 }, ['h', 'j', 'k', 'l'])).toEqual(['j', 'l']);
    // a bare word motion still wins when it is shorter
    expect(shortestKeys('one two three', { row: 0, col: 0 }, { row: 0, col: 4 }, KEYS_BASIC)).toBe('w');
  });

  it('generated weak points never ask for bare-step spam or a two-digit count, and their par line replays', () => {
    const r = rng(11);
    for (let i = 0; i < 60; i++) {
      const ch = makeReach(i % 2 ? ['h', 'j', 'k', 'l'] : KEYS_BASIC, r);
      expect(spams(ch.solution), ch.solution).toBe(false);
      expect(steps(ch.solution).every((s) => s.n < 10), ch.solution).toBe(true);
      expect(landing(ch, ch.solution)).toEqual(ch.goal);
    }
  });

  it("Hardcore's no-key-spam rule never refuses a par line", () => {
    const r = rng(3);
    const hc = rules('hardcore').battle;
    for (let i = 0; i < 40; i++) {
      const ch = makeReach(['h', 'j', 'k', 'l'], r);
      const rd = new Round(plan(ch), hc, { base: 5, perKey: 1.5 });
      const bells = parseKeys(ch.solution).flatMap((k) => rd.key(k)).filter((e) => e.t === 'bell');
      expect(bells, ch.solution).toEqual([]);
      expect(rd.done, ch.solution).toBe(true);
    }
  });
});

describe('the Glitch Slime teaches what the hero has found', () => {
  const nothing = (k: string) => knowsMotion([], k);
  const boots = (k: string) => knowsMotion(['w', 'b', 'e'], k);

  it('a hero with only the home row is never asked (or shown) w, b or e, and never bare-step spam', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const next = challengeDeck('slime', false, rng(seed), nothing);
      for (let i = 0; i < 8; i++) {
        const ch = next();
        expect(ch.solution, ch.solution).toMatch(/^([2-9]?[hjkl])+$/);
        expect(spams(ch.solution), ch.solution).toBe(false);
      }
    }
  });

  it('once the Word Boots are found, later rounds may leap by word', () => {
    const next = challengeDeck('slime', false, rng(5), boots);
    const sols = Array.from({ length: 30 }, () => next().solution);
    expect(sols[0]).toMatch(/^([2-9]?[hjkl])+$/);
    expect(sols.some((s) => /[wbe]/.test(s))).toBe(true);
  });

  it("the first slime's lesson demo and hints walk with counts too", () => {
    const enc = new Encounter({ kind: 'slime', warden: false, rules: rules('easy').battle, met: memoryMet(), r: rng(9), knows: nothing });
    const p = enc.next();
    expect(p.lesson.map((c) => c.id)).toEqual(['enemy:slime']);
    const demo = p.demo!.keys.join('');
    expect(demo).toMatch(/^([2-9]?[hjkl])+$/);
    expect(spams(demo)).toBe(false);
    const rd = new Round(p, rules('medium').battle, { base: 5, perKey: 1.5 });
    const hint = rd.hintSubject()!;
    expect(hint.keys.join('')).toBe(p.ch.solution);
    expect(spams(p.ch.solution)).toBe(false);
  });

  it('the Line Dash teaches ^ along with 0 and $', () => {
    expect(knowsMotion([], 'j')).toBe(true);
    expect(knowsMotion([], 'w')).toBe(false);
    expect(knowsMotion(['w'], 'W')).toBe(true);
    expect(knowsMotion([], '^')).toBe(false);
    expect(knowsMotion(['0', '$'], '^')).toBe(true);
  });
});

describe('par lines agree with the coach', () => {
  it('no teaching line in the banks or boss files draws a tip that would save a key', () => {
    const items: { id: string; text: string; cursor: { row: number; col: number }; solution: string }[] = [];
    for (const [k, f] of Object.entries(BOSS_FILES)) f!.phases.forEach((p, i) => items.push({ id: `${k}#${i}`, text: p.text, cursor: p.cursor, solution: p.solution }));
    const banks: readonly (readonly { id?: string; text: string; cursor: { row: number; col: number }; solution: string }[])[] = [
      ...Object.values(EDITS),
      TALLY_DUELS,
      DOT_DUELS,
      TRAWLS,
      HEISTS,
      ECHOES,
      TRIALS,
      HYDRAS,
    ];
    for (const bank of banks) for (const c of bank) items.push({ id: c.id ?? c.text, text: c.text, cursor: c.cursor, solution: c.solution });
    expect(items.length).toBeGreaterThan(100);
    for (const it of items) {
      const tip = coach(parseKeys(it.solution), it.solution, { text: it.text, cursor: it.cursor });
      expect(tip && tip.saves > 0 ? `${it.solution}: ${tip.text}` : null, it.id).toBeNull();
    }
  });
});

describe('the first-time tip', () => {
  it('states the critical rule of the mode it is played in', () => {
    expect(howToFight('edit', rules('medium').battle)).toBe('Match the goal, and finish in Normal mode. Par or better is a critical.');
    expect(critRule(rules('easy').battle)).toBe('Up to 2 keys over par is a critical.');
    expect(critRule(rules('hard').battle)).toBe('Matching the best known line, with no undo or bell, is a critical.');
    expect(critRule(rules('hardcore').battle)).toBe(critRule(rules('hard').battle));
    expect(howToFight('reach', rules('medium').battle)).toMatch(/^Move onto the glowing cell/);
  });
});

describe('the recap after a round', () => {
  it("never calls a longer line 'best': the playtest's 4 keys beside a 7-key par", () => {
    expect(recapFacts({ solved: true, keys: 4, par: 7, lineLen: 7 })).toEqual({ beatBy: 3, line: null });
  });

  it('shows the par line after a solve at par, and the best line only when it is shorter than what you typed', () => {
    expect(recapFacts({ solved: true, keys: 4, par: 4, lineLen: 4 })).toEqual({ beatBy: 0, line: 'par line' });
    expect(recapFacts({ solved: true, keys: 4, par: 4, lineLen: 3 })).toEqual({ beatBy: 0, line: 'best' });
    expect(recapFacts({ solved: true, keys: 9, par: 4, lineLen: 4 })).toEqual({ beatBy: 0, line: 'par line' });
    // under par and matching the best known line: nothing shorter to show
    expect(recapFacts({ solved: true, keys: 3, par: 4, lineLen: 3 })).toEqual({ beatBy: 1, line: null });
    // under par, but a shorter line exists
    expect(recapFacts({ solved: true, keys: 5, par: 7, lineLen: 3 })).toEqual({ beatBy: 2, line: 'best' });
  });

  it('a miss always shows the line, named for what it is', () => {
    expect(recapFacts({ solved: false, keys: 12, par: 4, lineLen: 3 }).line).toBe('best');
    expect(recapFacts({ solved: false, keys: 0, par: 4, lineLen: 4 }).line).toBe('par line');
  });
});
