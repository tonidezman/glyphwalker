import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Challenge } from '../src/battle/challenges';
import { recordRound } from '../src/learn';
import { repTarget } from '../src/learn/kata';
import { blankEntry, encodeLedger, LEDGER_KEY, loadLedger, type Ledger } from '../src/learn/ledger';
import { loadPlacement } from '../src/learn/placement';
import { skillsOf } from '../src/learn/parse';
import { SKILLS } from '../src/learn/skills';
import { listModes } from '../src/modes/registry';
import { drillable, itemFor, reviewSession, reviewSkills } from '../src/modes/practice/deck';
import '../src/modes/practice';
import { netChanges, placementIntroHtml, summaryHtml } from '../src/modes/practice/cards';
import { clockLine, DrillRun, KataRun, PlacementRun, REVIEW_SECONDS, ReviewRun, type Outcome, type Run } from '../src/modes/practice/runs';
import { tipHtml } from '../src/modes/practice/scene';
import { coverHtml, keysHtml, treeHtml, whenText } from '../src/modes/practice/tree';
import { parseKeys, Vim } from '../src/vim';

class MemoryStorage {
  m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, String(v));
  removeItem = (k: string) => void this.m.delete(k);
}

/** The solution, typed from the start, reaches the target (or the goal cell) in Normal mode without a bell. */
function sound(c: Challenge): boolean {
  const v = new Vim({ text: c.text, cursor: c.cursor });
  for (const k of parseKeys(c.solution)) if (v.feed(k).bell) return false;
  if (v.mode !== 'normal') return false;
  return c.kind === 'edit' ? v.getText() === c.target : v.cursor.row === c.goal!.row && v.cursor.col === c.goal!.col;
}

describe('practice items', () => {
  it('can drill every skill', () => {
    expect(SKILLS.filter((s) => !drillable(s.id)).map((s) => s.id)).toEqual([]);
    expect(drillable('un.undo')).toBe(true);
    expect(drillable('no.such')).toBe(false);
  });

  it('deal primed drills with the keys that prime them', () => {
    const item = itemFor('un.undo', 1)!;
    expect(item.source).toBe('drill');
    expect(item.prime?.keys.length).toBeGreaterThan(0);
    expect(item.challenge.solution).toBe('u');
  });

  it('put the preferred source first', () => {
    for (const seed of [1, 2, 3, 4]) expect(itemFor('op.delete', seed, 'forge')!.source).toBe('forge');
    for (const seed of [1, 2, 3, 4]) expect(itemFor('op.delete', seed, 'drill')!.source).toBe('drill');
  });

  it('deal sound items that use the drilled skill, from the Forge and from recipes', () => {
    const sources = new Set<string>();
    for (const id of ['op.x', 'op.delete', 'to.word', 'in.line-ends', 'mo.word', 'dot.repeat', 'mac.record', 'reg.named', 'ex.sub', 'vis.block'])
      for (const seed of [1, 2, 3, 4]) {
        const item = itemFor(id, seed);
        expect(item, `${id} ${seed}`).not.toBeNull();
        expect(sound(item!.challenge), `${id} ${item!.challenge.solution}`).toBe(true);
        expect(skillsOf(item!.challenge.solution), `${id} ${item!.challenge.solution}`).toContain(id);
        sources.add(item!.source);
      }
    expect(sources).toEqual(new Set(['forge', 'drill']));
  });

  it("never lean a newcomer's drill on an unseen skill from a higher belt (no gu, f or J in a Home-row drill)", () => {
    const belt = (id: string) => SKILLS.find((s) => s.id === id)?.belt ?? 0;
    const white = SKILLS.filter((s) => s.belt === 1 && drillable(s.id)).map((s) => s.id);
    const empty: Ledger = { skills: {} };
    const sources = new Set<string>();
    for (const id of white)
      for (let seed = 1; seed <= 40; seed++) {
        const item = itemFor(id, seed, undefined, empty);
        expect(item, `${id} ${seed}`).not.toBeNull();
        const higher = skillsOf(item!.challenge.solution).filter((s) => belt(s) > 1);
        expect(higher, `${id} ${seed}: ${item!.challenge.solution}`).toEqual([]);
        expect(skillsOf(item!.challenge.solution), id).toContain(id);
        sources.add(item!.source);
      }
    expect(sources).toEqual(new Set(['forge', 'drill']));
    // a skill the player has met may come along: the check is for unseen ones only
    const met: Ledger = { skills: Object.fromEntries(SKILLS.map((s) => [s.id, { ...blankEntry(), stage: 1 }])) };
    const freer = Array.from({ length: 40 }, (_, i) => itemFor('mo.hjkl', i + 1, undefined, met)!.challenge.solution);
    expect(freer.some((sol) => skillsOf(sol).some((s) => belt(s) > 1))).toBe(true);
  });

  it('deal every skill something on a fresh profile (put.put has in-place recipes for it)', () => {
    const empty: Ledger = { skills: {} };
    for (const s of SKILLS.filter((k) => drillable(k.id)))
      for (const seed of [1, 2, 3]) expect(itemFor(s.id, seed, undefined, empty), `${s.id} ${seed}`).not.toBeNull();
  });
});

describe('review sessions', () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.useFakeTimers();
    vi.setSystemTime(Date.UTC(2026, 11, 12, 9));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('start a newcomer on the White belt', () => {
    const plan = reviewSkills();
    expect(plan.length).toBeGreaterThan(4);
    for (const id of plan) expect(SKILLS.find((s) => s.id === id)!.belt).toBe(1);
  });

  it('put due skills first', () => {
    recordRound({ source: 'golf', keys: parseKeys('daw'), solution: 'daw', solved: true, assisted: false });
    vi.setSystemTime(Date.UTC(2026, 11, 12, 10));
    expect(reviewSkills()[0]).toBe('to.a-word');
    expect(reviewSession().mode).toBe('review');
  });

  it('with nothing due, revisit met skills only (never an unseen one), and call a newcomer\'s session a preview', () => {
    expect(reviewSession().mode).toBe('preview');
    recordRound({ source: 'golf', keys: parseKeys('daw'), solution: 'daw', solved: true, assisted: false });
    const s = reviewSession();
    expect(s.mode).toBe('revisit');
    expect(s.skills.length).toBeGreaterThan(0);
    const led = loadLedger();
    for (const id of s.skills) expect(led.skills[id]?.stage ?? 0, id).toBeGreaterThanOrEqual(1);
  });
});

describe('skill rows', () => {
  it('show every key of a short skill, and three and an ellipsis of a long one', async () => {
    const { shortKeysHtml } = await import('../src/modes/practice/tree');
    expect(shortKeysHtml(['h', 'j', 'k', 'l']).match(/<kbd>/g)).toHaveLength(4);
    const long = shortKeysHtml(['a', 'b', 'c', 'd', 'e']);
    expect(long.match(/<kbd>/g)).toHaveLength(3);
    expect(long).toContain('…');
  });
});

describe('the practice screens', () => {
  it('registers in the title menu after the Golf Dojo', () => {
    const mode = listModes().find((m) => m.id === 'practice');
    expect(mode?.label).toBe('Practice');
    expect(mode!.order).toBeGreaterThan(30);
    expect(typeof mode!.note()).toBe('string');
  });

  it('draw the tree with belts, stages and what is due', () => {
    const ledger: Ledger = { skills: { 'op.x': { ...blankEntry(), stage: 2, seen: 4, used: 3, clean: 3, due: 1 } } };
    const sel = SKILLS.findIndex((s) => s.id === 'op.x');
    const html = treeHtml({ sel, ledger, now: Date.UTC(2026, 11, 12), due: new Set(['op.x']), drillable, note: '' });
    expect(html).toContain('White belt');
    expect(html).toContain('Delete characters');
    expect(html).toContain('pr-stage s2');
    expect(html.match(/class="pr-belt[ "]/g)?.length).toBe(9);
    expect(html).toContain('(1 due)');
  });

  it('set coach tips with their keys as keycaps', () => {
    expect(tipHtml('jjjj: try 4j')).toBe('<kbd>jjjj</kbd>: try <kbd>4j</kbd>');
    expect(tipHtml('A;<Esc> twice: try .')).toBe('<kbd>A;&lt;Esc&gt;</kbd> twice: try <kbd>.</kbd>');
    expect(tipHtml('9 keys, par 4: try ciw…')).toBe('9 keys, par 4: try <kbd>ciw…</kbd>');
    // the coach's note on what a key does stays prose, outside the keycap
    expect(tipHtml('19 keys, par 17: try s (substitute a character)')).toBe('19 keys, par 17: try <kbd>s</kbd> (substitute a character)');
  });

  it('show keys as keycaps and times in words', () => {
    expect(keysHtml('A;<Esc>')).toBe('<kbd>A;<span class="sp">Esc</span></kbd>');
    expect(whenText(100, 100 * 60000)).toBe('now');
    expect(whenText(125, 100 * 60000)).toBe('in 25 min');
    expect(whenText(100 + 3 * 1440, 100 * 60000)).toBe('in 3 days');
  });
});

/** A round as the scene would report it. */
const outcome = (skill: string, over: Partial<Outcome> = {}): Outcome => ({
  skill,
  solved: true,
  assisted: false,
  keys: 4,
  par: 4,
  ms: 3000,
  used: true,
  clean: true,
  points: 2,
  ...over,
});

describe('practice runs', () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('a drill deals its one skill until the player stops', () => {
    const run: Run = new DrillRun('op.x');
    for (const seed of [1, 2, 3]) expect(run.next(seed)).toBe('op.x');
    run.settle(outcome('op.x'));
    expect(run.summary().title).toContain('Delete characters');
    expect(run.points()).toBe(2);
  });

  it('a review walks its plan until its clock runs out', () => {
    const run = new ReviewRun(['op.x', 'mo.word']);
    expect(run.clock).toBe(REVIEW_SECONDS);
    expect([run.next(), run.next(), run.next()]).toEqual(['op.x', 'mo.word', 'op.x']);
    run.clock = 0;
    expect(run.next()).toBeNull();
    expect(clockLine(192.2)).toBe('3:13 left');
    expect(clockLine(0)).toContain("time's up");
  });

  it('a speed kata deals five reps, then promotes a transferred skill that beat the clock', () => {
    const led: Ledger = { skills: { 'op.x': { ...blankEntry(), stage: 4, clean: 9 } } };
    storage.setItem(LEDGER_KEY, encodeLedger(led));
    const run = new KataRun('op.x');
    expect(run.strict).toBe(true);
    for (let i = 0; i < 5; i++) {
      expect(run.next()).toBe('op.x');
      const lines = run.settle(outcome('op.x', { ms: repTarget(4) - 200 }));
      expect(lines.join('')).toContain(`rep ${i + 1}`);
    }
    expect(run.next()).toBeNull();
    expect(run.kicker({ round: 2, elapsed: 1200, par: 4, finished: false })).toContain('rep 2 of 5');
    const s = run.summary();
    expect(s.title).toContain('kata passed');
    expect(s.changes).toEqual([{ id: 'op.x', from: 4, to: 5 }]);
    expect(loadLedger().skills['op.x'].stage).toBe(5);
    // the summary settles the kata once, however often it is drawn
    expect(run.summary().changes).toEqual(s.changes);
  });

  it('a kata with a rep given up does not pass', () => {
    const led: Ledger = { skills: { 'op.x': { ...blankEntry(), stage: 4 } } };
    storage.setItem(LEDGER_KEY, encodeLedger(led));
    const run = new KataRun('op.x');
    for (let i = 0; i < 5; i++) run.settle(outcome('op.x', { ms: 1000, solved: i !== 3 }));
    expect(run.summary().title).toContain('missed');
    expect(loadLedger().skills['op.x'].stage).toBe(4);
  });

  it('the placement deals by belt, judges each try and places what passed', () => {
    const run = new PlacementRun();
    expect(run.prefer).toBe('forge');
    let seed = 1;
    for (let skill = run.next(seed); skill; skill = run.next(++seed)) {
      const belt = SKILLS.find((x) => x.id === skill)!.belt;
      const lines = run.settle(outcome(skill, belt <= 2 ? {} : { keys: 9 }));
      expect(lines.join('')).toContain(belt <= 2 ? 'passed' : 'over par');
    }
    expect(run.attempts.length).toBe(8);
    const s = run.summary();
    expect(s.title).toBe('Placement complete');
    const placed = SKILLS.filter((x) => x.belt <= 2);
    expect(s.changes.length).toBe(placed.length);
    for (const k of placed) expect(loadLedger().skills[k.id]?.stage).toBe(2);
    expect(loadPlacement()!.belts.slice(0, 4)).toEqual(['passed', 'passed', 'failed', 'failed']);
    expect(summaryHtml(s, s.changes)).toContain('and ');
  });

  it('a placement stopped before any try places nothing', () => {
    const s = new PlacementRun().summary();
    expect(s.changes).toEqual([]);
    expect(loadPlacement()).toBeNull();
  });
});

describe('practice cards', () => {
  it('brief the placement before it starts', () => {
    expect(placementIntroHtml()).toContain('Expert placement');
  });

  it('sum stage changes over a run', () => {
    expect(
      netChanges([
        { id: 'op.x', from: 1, to: 2 },
        { id: 'op.x', from: 2, to: 3 },
        { id: 'mo.word', from: 2, to: 3 },
        { id: 'mo.word', from: 3, to: 2 },
      ]),
    ).toEqual([['op.x', { from: 1, to: 3 }]]);
  });

  it('say where a skill comes up', () => {
    expect(coverHtml('op.delete')).toContain('battles');
    expect(coverHtml('un.undo')).toContain('drill recipes');
  });
});
