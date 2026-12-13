/**
 * The battle scene driven key by key on a loose DOM (tests/modes-dom.ts): what the clock, the goal pane, the
 * command line and the result card do around a round. Sprites are stubbed (no canvas under node).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/gfx/sprites', () => ({ sprite: () => ({ width: 16, height: 16 }), spriteUrl: () => '' }));

import { BattleScene, type BattleConfig, type BattleResult } from '../src/battle/scene';
import { setDifficulty, type Difficulty } from '../src/rules';
import { parseKeys } from '../src/vim';
import { installLooseDom, looseApp, type MemoryStorage } from './modes-dom';

let storage: MemoryStorage;
beforeEach(() => {
  storage = installLooseDom();
  vi.stubGlobal('window', { innerHeight: 720, innerWidth: 1280 });
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setDifficulty('medium');
});

/** The scene's private state, as the tests read it. */
type SceneState = {
  state: string;
  hp: number;
  round: import('../src/battle/encounters/round').Round | null;
  encounter: { n: number };
  goalWrap: { classList: { contains(c: string): boolean } };
  goalBody: { innerHTML: string };
  noteEl: { textContent: string };
  timerEl: { className: string };
  root: { className: string };
  resultEl: { innerHTML: string };
  announce: { innerHTML: string };
  hintEl: { innerHTML: string };
  score: number;
  outcome: string;
};
const peek = (s: BattleScene) => s as unknown as SceneState;
/** What a pane's HTML reads as, line by line. */
const shown = (html: string) => html.replace(/<\/div>/g, '\n').replace(/<[^>]+>/g, '');

/** A fight on `mode`, with every first meeting already met (no lesson cards), past its intro. */
function fight(mode: Difficulty, cfg: Partial<BattleConfig> = {}, met: string[] = []) {
  setDifficulty(mode);
  storage.setItem('glyphwalker.met', JSON.stringify(met));
  const ended: BattleResult[] = [];
  const scene = new BattleScene(looseApp(), { kind: 'beetle', warden: false, theme: 'meadow', hp: 6, maxHp: 6, seed: 1, onEnd: (r) => ended.push(r), ...cfg });
  scene.enter();
  scene.update(3);
  return { scene, s: peek(scene), ended };
}

const type = (scene: BattleScene, keys: string) => {
  for (const k of parseKeys(keys)) scene.key(k);
};

/** Advance the scene `seconds` in frames of 50 ms, with the timers the scene sets. */
function run(scene: BattleScene, seconds: number) {
  for (let t = 0; t < seconds; t += 0.05) {
    scene.update(0.05);
    vi.advanceTimersByTime(50);
  }
}

/** Every first meeting of the plain beetle fight, so its rounds open without cards. */
const BEETLE = ['enemy:beetle', 'enc:seal', 'enc:ghost'];

/** Run until the scene reaches `state` (or `limit` seconds pass). */
function until(scene: BattleScene, state: string, limit = 120) {
  for (let t = 0; t < limit && peek(scene).state !== state; t += 0.05) run(scene, 0.05);
  expect(peek(scene).state).toBe(state);
}

describe('Easy: the clock waits for the first key that counts', () => {
  it(':hint typed before any key leaves the clock waiting, and full', () => {
    const { scene, s } = fight('easy', {}, BEETLE);
    expect(s.state).toBe('active');
    expect(s.round!.waiting).toBe(true);
    type(scene, ':hint<CR>');
    expect(s.hintEl.innerHTML).toContain('hint 1/');
    expect(s.round!.waiting).toBe(true);
    // reading the hint costs nothing: long past the clock, the round is still waiting
    run(scene, 40);
    expect(s.state).toBe('active');
    expect(s.round!.timeLeft).toBe(s.round!.clockMax);
    // the first key that counts starts it
    type(scene, 'l');
    expect(s.round!.waiting).toBe(false);
    run(scene, 0.5);
    expect(s.round!.timeLeft).toBeLessThan(s.round!.clockMax);
  });

  it('after a key that counts, :hint does not stop the clock', () => {
    const { scene, s } = fight('easy', {}, BEETLE);
    type(scene, 'l');
    run(scene, 0.5);
    type(scene, ':hint<CR>');
    expect(s.round!.waiting).toBe(false);
    const left = s.round!.timeLeft;
    run(scene, 0.5);
    expect(s.round!.timeLeft).toBeLessThan(left);
  });
});

describe('quiet text stays readable on every ground', () => {
  it('the pale grounds (the shore, the Core) mark the battle pale; the others do not', () => {
    for (const [theme, pale] of [
      ['shore', true],
      ['core', true],
      ['meadow', false],
      ['lattice', false],
    ] as const) {
      const { s } = fight('medium', { theme }, BEETLE);
      expect(s.root.className.split(' ').includes('pale'), theme).toBe(pale);
    }
  });
});

describe('Hardcore: the goal fades only once all of it has been on screen', () => {
  const faded = (s: SceneState) => s.goalWrap.classList.contains('recall');
  // the Foreman's first phase: a 21-line goal in panes 14 rows tall, its last lines the oiled gears
  const foreman = () => fight('hardcore', { kind: 'automaton', warden: true, theme: 'foundry', hp: 10, maxHp: 10 });

  it('lines the panes never showed are shown before the goal fades', () => {
    const { scene, s } = foreman();
    expect(s.round!.plan.ch.target!.split('\n').length).toBe(21);
    expect(shown(s.goalBody.innerHTML)).not.toContain('oiled gear-5');
    run(scene, 3.2);
    expect(faded(s)).toBe(false);
    expect(shown(s.goalBody.innerHTML)).toContain('oiled gear-5');
    run(scene, 3.2);
    expect(faded(s)).toBe(true);
  });

  it('a boss phase that times out shows its goal again, then fades it again', () => {
    const { scene, s } = foreman();
    run(scene, 7);
    expect(faded(s)).toBe(true);
    until(scene, 'hurt');
    until(scene, 'active');
    expect(s.round!.plan.phaseNo).toBe(0);
    expect(faded(s)).toBe(false);
    run(scene, 3.2);
    expect(faded(s)).toBe(true);
  });
});

describe('the command line in a fight', () => {
  it(':w, :wq, :x and ZZ answer that there is nothing to write; only :q (and ZQ) flees', () => {
    for (const keys of [':w<CR>', ':wq<CR>', ':x<CR>', 'ZZ', ':up<CR>', ':wqa<CR>']) {
      const { scene, s, ended } = fight('hardcore');
      type(scene, keys);
      expect(s.noteEl.textContent, keys).toMatch(/^Nothing to write/);
      expect(s.hp, keys).toBe(6);
      expect(s.state, keys).toBe('active');
      expect(ended, keys).toEqual([]);
    }
    for (const keys of [':q<CR>', 'ZQ', ':qa!<CR>', ':quit<CR>']) {
      const { scene, s, ended } = fight('hardcore');
      type(scene, keys);
      expect(ended.map((r) => r.outcome), keys).toEqual(['flee']);
      expect(s.hp, keys).toBe(4);
    }
  });
});

describe('the result card', () => {
  it('the Arena shows the answers it hid: the last round in full, and every missed round in full', () => {
    const { scene, s } = fight('hard', { arena: true, kind: 'slime', hp: 6, maxHp: 6 });
    until(scene, 'result');
    const card = s.resultEl.innerHTML;
    expect(card).toContain('Arena over');
    expect(card).toMatch(/The last one \((best|par line)\): <kbd/);
    // during the run a missed round showed only its shape (Hard); now the fight is over, the keys themselves
    expect(card).toContain('missed');
    expect(card).not.toMatch(/<kbd class="best">[#_]<\/kbd>/);
    expect(card).toMatch(/<span>perfects?<\/span>/);
  });

  it('Hardcore keeps its promise: lines "revealed at the end" are shown on the card', () => {
    const { scene, s } = fight('hardcore', { kind: 'slime', hp: 4, maxHp: 4 });
    until(scene, 'result');
    expect(s.resultEl.innerHTML).not.toContain('revealed at the end');
    expect(s.resultEl.innerHTML).toMatch(/missed · par line: <kbd|missed · best: <kbd/);
  });
});

describe('damage glosses carry what they do not round away', () => {
  /** HP after each of `n` timeouts in a Medium slime fight under `damageScale`. */
  const hpAfter = (damageScale: number, n: number) => {
    const { scene, s, ended } = fight('medium', { kind: 'slime', hp: 6, maxHp: 6, mods: { damageScale } }, ['enemy:slime', 'enc:ghost']);
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      until(scene, 'hurt');
      until(scene, 'active');
      out.push(s.hp);
    }
    return { out, s, ended };
  };

  it('Thick Vellum halves a normal timeout: nothing now, a half-heart the next time', () => {
    expect(hpAfter(0.5, 4).out).toEqual([6, 5, 5, 4]);
  });

  it('two glosses never make timeouts free: 0.375 costs a half-heart every third', () => {
    expect(hpAfter(0.375, 3).out).toEqual([6, 6, 5]);
  });

  it('Glass Ink is half again as much, not double', () => {
    expect(hpAfter(1.5, 2).out).toEqual([5, 3]);
  });

  it('the fraction still owed leaves with the result', () => {
    const { scene, s, ended } = fight('medium', { kind: 'slime', hp: 6, maxHp: 6, mods: { damageScale: 0.5 } }, ['enemy:slime', 'enc:ghost']);
    until(scene, 'hurt');
    until(scene, 'active');
    type(scene, ':q<CR>');
    expect(ended).toHaveLength(1);
    expect(ended[0].owed).toBeCloseTo(0.5);
    expect(s.hp).toBe(6);
    // and comes back in with the next fight
    const next = fight('medium', { kind: 'slime', hp: 6, maxHp: 6, mods: { damageScale: 0.5 }, owed: 0.5 }, ['enemy:slime', 'enc:ghost']);
    until(next.scene, 'hurt');
    until(next.scene, 'active');
    expect(next.s.hp).toBe(5);
  });
});

describe('what a round says', () => {
  it('a critical is announced as Perfect!, a run of them with its length, and the result card counts perfects', () => {
    const { scene, s } = fight('easy', { kind: 'slime', hp: 2, maxHp: 6 }, ['enemy:slime', 'enc:ghost']);
    type(scene, s.round!.parKeys);
    expect(s.announce.innerHTML).toContain('Perfect!');
    expect(s.announce.innerHTML).not.toContain('Critical');
    expect(s.announce.innerHTML).not.toContain('×');
    // the next round at par too: the banner counts the run
    until(scene, 'active');
    type(scene, s.round!.parKeys);
    expect(s.announce.innerHTML).toContain('Perfect! ×2');
    // every round at par until the bug falls (Easy fights last at least three rounds)
    for (let i = 0; i < 6 && s.state !== 'result'; i++) {
      for (let t = 0; t < 60 && s.state !== 'active' && s.state !== 'result'; t += 0.05) run(scene, 0.05);
      if (s.state === 'active') type(scene, s.round!.parKeys);
    }
    until(scene, 'result');
    expect(s.resultEl.innerHTML).toMatch(/<b>[3-9]<\/b><span>perfects<\/span>/);
    expect(s.resultEl.innerHTML).not.toContain('critical');
  });

  it('a plain hit is a hit, and the card still says what a critical needs', () => {
    const { scene, s } = fight('medium', { kind: 'slime', hp: 6, maxHp: 6 }, ['enemy:slime', 'enc:ghost']);
    // a round solved the long way: the par line with a wasted step out and back in front of it
    const slow = `lh${'lh'.repeat(s.round!.par)}${s.round!.parKeys}`;
    type(scene, slow);
    expect(s.announce.innerHTML).toMatch(/Hit!|Sloppy!/);
    expect(s.announce.innerHTML).not.toContain('Perfect');
  });

  it("Medium's shape after a timeout says what # and _ stand for", () => {
    const { scene, s } = fight('medium', { kind: 'slime', hp: 6, maxHp: 6 }, ['enemy:slime', 'enc:ghost']);
    until(scene, 'hurt');
    until(scene, 'active');
    expect(s.hintEl.innerHTML).toMatch(/shape \d\/\d/);
    expect(s.hintEl.innerHTML).toMatch(/· (# a number, )?_ a key/);
    expect(s.hintEl.innerHTML).not.toContain('typed text');
  });

  it("Easy's waiting clock is labelled while it waits", () => {
    const { scene, s } = fight('easy', {}, BEETLE);
    expect(s.root.className).toContain('firstkey');
    expect(s.timerEl.className).toContain('wait');
    type(scene, 'l');
    run(scene, 0.1);
    expect(s.timerEl.className).not.toContain('wait');
    // Medium's reading time is not the first key's wait
    expect(fight('medium', {}, BEETLE).s.root.className).not.toContain('firstkey');
  });

  it('under a blot, a par line that needs a jammed key says so', () => {
    // a blot on `j` over Queen Typo's file, whose par line walks down with it
    const { scene, s } = fight('medium', { kind: 'beetle', warden: true, hp: 6, maxHp: 6, mods: { deny: ['j'], sealName: 'Stiff Knee' } }, ['enemy:beetle', 'enc:boss', 'enc:ghost-phase']);
    expect(s.round!.parJammed).toBe(true);
    until(scene, 'hurt', 400);
    until(scene, 'result', 400);
    expect(s.resultEl.innerHTML).toContain('uses jammed keys');
  });
});

describe('Hardcore: a trawl still hides where its fault is', () => {
  it('its goal fades on time, never peeking through the rest of the long file', () => {
    const { scene, s } = fight('hardcore', { kind: 'eel', theme: 'lake' });
    expect(s.round!.plan.type).toBe('trawl');
    run(scene, 3.2);
    expect(s.goalWrap.classList.contains('recall')).toBe(true);
  });
});
