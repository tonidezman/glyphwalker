import { describe, expect, it } from 'vitest';
import type { Challenge } from '../src/battle/challenges';
import { arenaFoe } from '../src/battle/encounters/arena';
import { Encounter } from '../src/battle/encounters/encounter';
import { arenaSpeed, judge, paceFor, type Verdict } from '../src/battle/encounters/judge';
import { avoids } from '../src/battle/encounters/keyshape';
import { memoryMet } from '../src/battle/encounters/lessons';
import { hurtScale, modPace, modRules, modSeal, roundPoints, scorePoints, scoreShare, solveDamage } from '../src/battle/encounters/mods';
import { combineMods } from '../src/modes/gauntlet/boons';
import type { BattleMods } from '../src/battle/scene';
import { Round, type RoundEvent } from '../src/battle/encounters/round';
import type { RoundPlan } from '../src/battle/encounters/types';
import { ENEMIES } from '../src/battle/challenges';
import { rng } from '../src/core/util';
import { rules, type BattleRules } from '../src/rules';
import { parseKeys } from '../src/vim';

const medium = rules('medium').battle;
const plain: BattleRules = { ...medium, lessons: false };
const pace = { base: 5, perKey: 1.5 };

const semis: Challenge = {
  kind: 'edit',
  prompt: 'Every line needs a semicolon.',
  text: 'a\nb\nc',
  target: 'a;\nb;\nc;',
  cursor: { row: 0, col: 0 },
  solution: 'A;<Esc>j.j.',
  id: 'test.semis',
};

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

const type = (rd: Round, keys: string) => {
  const ev: RoundEvent[] = [];
  for (const k of parseKeys(keys)) ev.push(...rd.key(k));
  return ev;
};

describe('BattleMods', () => {
  it('leave everything alone when absent', () => {
    expect(modRules(medium)).toBe(medium);
    expect(modPace(pace)).toBe(pace);
    expect(modSeal()).toBeNull();
    expect(modSeal({ deny: [] })).toBeNull();
    const crit: Verdict = { crit: true, damage: 2, regrow: false };
    expect(solveDamage(crit)).toBe(2);
    expect(solveDamage({ crit: false, damage: 1, regrow: false })).toBe(1);
    expect(hurtScale(4)).toEqual({ dmg: 4, owed: 0 });
    expect(scorePoints(100, 1.5)).toBe(150);
  });

  it('critSlack widens (or narrows) the critical allowance', () => {
    const wide = modRules(medium, { critSlack: 2 });
    expect(wide.critSlack).toBe(medium.critSlack + 2);
    expect(judge({ keys: 6, par: 4, assisted: false, clean: true }, wide).crit).toBe(true);
    expect(judge({ keys: 6, par: 4, assisted: false, clean: true }, medium).crit).toBe(false);
    const easy = rules('easy').battle;
    expect(modRules(easy, { critSlack: -1 }).critSlack).toBe(easy.critSlack - 1);
    // the rest of the rules are untouched
    expect({ ...wide, critSlack: medium.critSlack }).toEqual(medium);
  });

  it('clockScale stretches the clock and the ghost with it', () => {
    const p = modPace(paceFor(medium, ENEMIES.beetle, false), { clockScale: 1.5 });
    expect(p.base).toBeCloseTo(ENEMIES.beetle.timeBase * 1.5);
    expect(p.perKey).toBeCloseTo(ENEMIES.beetle.timePerKey * 1.5);
    const rd = new Round(plan(semis), medium, modPace(pace, { clockScale: 2 }));
    expect(rd.clockMax).toBeCloseTo(2 * (pace.base + pace.perKey * 7));
    const ghost = new Round(plan(semis, { timing: 'ghost' }), medium, modPace(pace, { clockScale: 2 }));
    ghost.tick(medium.grace);
    ghost.tick(2 * (pace.base + pace.perKey) + 0.01);
    expect(ghost.ghostTyped).toBe(1);
  });

  it('critDamage and hitDamage set what a solve takes off; a regrow stays a regrow; rounds take one each', () => {
    const crit: Verdict = { crit: true, damage: 2, regrow: false };
    const hit: Verdict = { crit: false, damage: 1, regrow: false };
    const regrow: Verdict = { crit: false, damage: -1, regrow: true };
    expect(solveDamage(crit, { critDamage: 3 })).toBe(3);
    expect(solveDamage(hit, { hitDamage: 2 })).toBe(2);
    expect(solveDamage(regrow, { hitDamage: 2 })).toBe(-1);
    expect(solveDamage(crit, { critDamage: 3 }, true)).toBe(1);
    expect(solveDamage(regrow, {}, true)).toBe(1);
  });

  it('damageScale scales timeouts and strikes, and carries the fraction to the next hit instead of rounding it away', () => {
    expect(hurtScale(2, { damageScale: 0.5 })).toEqual({ dmg: 1, owed: 0 });
    expect(hurtScale(4, { damageScale: 1.5 })).toEqual({ dmg: 6, owed: 0 });
    expect(hurtScale(2, { damageScale: 0 })).toEqual({ dmg: 0, owed: 0 });
    expect(hurtScale(1, { damageScale: 0.25 })).toEqual({ dmg: 0, owed: 0.25 });
    /** What `n` hits of `half` half-hearts cost in a row under `damageScale`. */
    const hits = (half: number, damageScale: number, n: number) => {
      let owed = 0;
      return Array.from({ length: n }, () => {
        const h = hurtScale(half, { damageScale }, owed);
        owed = h.owed;
        return h.dmg;
      });
    };
    // Medium's normal timeout is one half-heart: each gloss costs what its card says, on average
    expect(hits(1, 0.5, 4)).toEqual([0, 1, 0, 1]);
    expect(hits(1, 0.75, 4)).toEqual([0, 1, 1, 1]);
    expect(hits(1, 0.375, 3)).toEqual([0, 0, 1]);
    expect(hits(1, 0.25, 4)).toEqual([0, 0, 0, 1]);
    expect(hits(1, 1.5, 4)).toEqual([1, 2, 1, 2]);
    expect(hits(4, 0.75, 2)).toEqual([3, 3]);
  });

  it('a round scores the HP it took, against what it takes without boons: damage boons change the rounds, not the score', () => {
    const crit: Verdict = { crit: true, damage: 2, regrow: false };
    const hit: Verdict = { crit: false, damage: 1, regrow: false };
    // no boon: a round earns its full share; a critical on the last HP took only half of what it could
    expect(scoreShare(crit, undefined, 6)).toBe(1);
    expect(scoreShare(crit, undefined, 1)).toBe(0.5);
    expect(scoreShare(hit, undefined, 1)).toBe(1);
    // Easy's criticals take 1, and earn their whole share
    expect(scoreShare({ crit: true, damage: 1, regrow: false }, undefined, 1)).toBe(1);
    // Dull Nib: a critical takes 1 where it would take 2; Heavy Quill 3 where it would take 2
    expect(scoreShare(crit, { critDamage: 1 }, 6)).toBe(0.5);
    expect(scoreShare(crit, { critDamage: 3 }, 6)).toBe(1.5);
    expect(scoreShare(crit, { critDamage: 3 }, 1)).toBe(0.5);
    expect(scoreShare(hit, { hitDamage: 2 }, 6)).toBe(2);
    // a regrow, and a fight of rounds, are scored as they always were
    expect(scoreShare({ crit: false, damage: -1, regrow: true }, { critDamage: 3 }, 6)).toBe(1);
    expect(scoreShare(crit, { critDamage: 3 }, 6, true)).toBe(1);
    expect(roundPoints(true, 0.6, 3)).toBe(150 + 24 + 60);
    expect(roundPoints(false, 0.5, 0, 0.5)).toBe(40);
  });

  it('an all-critical fight scores about the same under Dull Nib as under any blot, and Heavy Quill is no loss', () => {
    /** A Medium fight of `hp` won by criticals only, scored as the scene scores it. */
    const fightScore = (hp: number, m: BattleMods) => {
      let left = hp;
      let combo = 0;
      let score = 0;
      const v: Verdict = { crit: true, damage: medium.critDamage, regrow: false };
      while (left > 0) {
        combo++;
        score += scorePoints(roundPoints(true, 0.6, combo, scoreShare(v, m, left)), 1, m);
        left -= solveDamage(v, m);
      }
      return score;
    };
    for (const hp of [3, 4, 5, 6]) {
      const none = fightScore(hp, combineMods([]));
      // Glass Ink is a blot worth the same score as Dull Nib that changes nothing for a player who never times out
      const blot = fightScore(hp, combineMods(['glass-ink']));
      const dull = fightScore(hp, combineMods(['dull-nib']));
      const heavy = fightScore(hp, combineMods(['heavy-quill']));
      expect(dull / blot, `hp ${hp}`).toBeLessThan(1.2);
      expect(heavy / none, `hp ${hp}`).toBeGreaterThan(0.9);
    }
  });

  it('scoreScale multiplies on top of the mode', () => {
    expect(scorePoints(100, 1.5, { scoreScale: 2 })).toBe(300);
    expect(scorePoints(60, 1, { scoreScale: 1.25 })).toBe(75);
  });

  it('freeKeys do not count toward par, the clock or the budget', () => {
    const rd = new Round(plan(semis, { free: ['.'] }), medium, pace);
    type(rd, 'A;<Esc>j.j.');
    expect(rd.done).toBe(true);
    expect(rd.keys).toBe(5);
    expect(rd.verdict().crit).toBe(true);
    // a free key typed as text still counts
    const text = new Round(plan({ ...semis, target: 'a.\nb\nc' }, { free: ['.'] }), medium, pace);
    type(text, 'A.<Esc>');
    expect(text.keys).toBe(3);
  });

  it('a round times itself from the first key to the solve, for the mastery records', () => {
    const rd = new Round(plan(semis, { timing: 'untimed' }), medium, pace);
    rd.tick(5);
    expect(rd.elapsed).toBe(0);
    type(rd, 'A;<Esc>');
    rd.tick(1.5);
    type(rd, 'j.j.');
    expect(rd.done).toBe(true);
    rd.tick(3);
    expect(rd.elapsed).toBeCloseTo(1.5);
  });

  it('deny seals keys over every round, refused with a message naming the seal', () => {
    const seal = modSeal({ deny: ['x', 'X'], sealName: 'Iron Quill' })!;
    expect(seal).toMatchObject({ name: 'Iron Quill', keys: ['x', 'X'] });
    const rd = new Round(plan({ ...semis, target: 'a\nb\nc' }, { ban: seal }), medium, pace);
    expect(rd.key('x')).toEqual([{ t: 'bell', msg: expect.stringMatching(/Iron Quill/) }]);
    expect(rd.keys).toBe(0);
    expect(modSeal({ deny: ['.'] })!.name).toBe('Seal');
  });

  it('an Encounter deals around denied keys where its deck allows, and every round carries the ban and free keys', () => {
    const ban = modSeal({ deny: ['x'] });
    const enc = new Encounter({ kind: 'beetle', warden: false, rules: plain, met: memoryMet(), r: rng(3), ban, free: ['.'] });
    for (let i = 0; i < 8; i++) {
      const p = enc.next();
      expect(p.ban).toBe(ban);
      expect(p.free).toEqual(['.']);
      expect(avoids(p.ch.solution, ['x'])).toBe(true);
    }
  });
});

describe('BattleConfig deck and seed', () => {
  const deck = () => {
    let n = 0;
    return (): Challenge => ({ ...semis, id: `deck.${n++}` });
  };

  it('a custom deck deals every round: duels and ghost duels only', () => {
    const enc = new Encounter({ kind: 'wasp', warden: false, rules: plain, met: memoryMet(), deck: deck() });
    const plans = Array.from({ length: 8 }, () => enc.next());
    expect(plans.map((p) => p.ch.id)).toEqual(['deck.0', 'deck.1', 'deck.2', 'deck.3', 'deck.4', 'deck.5', 'deck.6', 'deck.7']);
    expect(plans.map((p) => p.type)).toEqual(['duel', 'duel', 'duel', 'ghost', 'duel', 'duel', 'duel', 'ghost']);
    expect(plans.every((p) => !p.hydra && !p.budget && !p.heist)).toBe(true);
  });

  it('a warden keeps its boss file with a custom deck', () => {
    const enc = new Encounter({ kind: 'beetle', warden: true, rules: plain, met: memoryMet(), deck: deck() });
    expect(enc.boss?.id).toBe('boss-queen-typo');
    expect(enc.next().type).toBe('boss');
  });

  it('a lesson demo never draws from the custom deck', () => {
    const enc = new Encounter({ kind: 'crab', warden: false, rules: medium, met: memoryMet(), deck: deck() });
    const first = enc.next();
    expect(first.lesson.length).toBeGreaterThan(0);
    expect(first.ch.id).toBe('deck.0');
    expect(enc.next().ch.id).toBe('deck.1');
  });

  it('a scored fight has no lessons: the same timed rounds for everyone, and nothing marked met', () => {
    const met = memoryMet();
    const enc = new Encounter({ kind: 'wraith', warden: false, rules: medium, met, deck: deck(), lessons: false });
    const first = enc.next();
    expect(first.lesson).toEqual([]);
    expect(first.timing).toBe('clock');
    expect(first.demo).toBeNull();
    expect(met.has('enemy:wraith')).toBe(false);
    // a warden's ghost race gets no card either
    const boss = new Encounter({ kind: 'beetle', warden: true, rules: medium, met, lessons: false });
    expect([boss.next(), boss.next()].flatMap((p) => p.lesson)).toEqual([]);
    expect(met.has('enc:ghost-phase')).toBe(false);
  });

  it('the same seed deals the same fight, with or without lessons', () => {
    const ids = (r: BattleRules, seed: number, kind: 'crab' | 'cricket' | 'golem') => {
      const enc = new Encounter({ kind, warden: false, rules: r, met: memoryMet(), r: rng(seed) });
      return Array.from({ length: 7 }, () => {
        const p = enc.next();
        return p.ch.id ?? p.ch.text;
      });
    };
    for (const kind of ['crab', 'cricket', 'golem'] as const) {
      expect(ids(plain, 11, kind)).toEqual(ids(plain, 11, kind));
      expect(ids(medium, 11, kind)).toEqual(ids(plain, 11, kind));
    }
  });
});

describe('Arena', () => {
  it('its clock shrinks 5% a wave down to 75%: the first six waves as before, no wave below three quarters', () => {
    for (let w = 0; w <= 5; w++) expect(arenaSpeed(w)).toBeCloseTo(Math.pow(0.95, w));
    expect(arenaSpeed(6)).toBe(0.75);
    expect(arenaSpeed(40)).toBe(0.75);
  });

  it('runs through Act I to the king, then Act II and its wardens, then Act III up to the Overwriter, forging at level 4 and then 5', () => {
    expect(arenaFoe(0)).toEqual({ kind: 'slime', warden: false });
    expect(arenaFoe(7)).toEqual({ kind: 'klik', warden: true });
    expect(arenaFoe(8)).toEqual({ kind: 'crab', warden: false, forgeLevel: 4 });
    expect(arenaFoe(12)).toEqual({ kind: 'owl', warden: false, forgeLevel: 4 });
    expect(arenaFoe(17)).toEqual({ kind: 'owl', warden: true, forgeLevel: 4 });
    expect(arenaFoe(18)).toEqual({ kind: 'spider', warden: false, forgeLevel: 5 });
    expect(arenaFoe(22)).toEqual({ kind: 'automaton', warden: false, forgeLevel: 5 });
    expect(arenaFoe(27)).toEqual({ kind: 'automaton', warden: true, forgeLevel: 5 });
    expect(arenaFoe(28)).toEqual({ kind: 'overwriter', warden: true, forgeLevel: 5 });
    // then Act II and Act III in turn, forever
    expect(arenaFoe(29)).toEqual({ kind: 'crab', warden: false, forgeLevel: 5 });
    expect(arenaFoe(39)).toEqual({ kind: 'spider', warden: false, forgeLevel: 5 });
    expect(arenaFoe(50)).toEqual({ kind: 'crab', warden: false, forgeLevel: 5 });
    expect(arenaFoe(100).forgeLevel).toBe(5);
    const act2 = ['crab', 'cricket', 'eel', 'wasp', 'owl'];
    const act3 = ['spider', 'mole', 'shifter', 'toad', 'automaton', 'overwriter'];
    for (let w = 8; w < 18; w++) expect(act2).toContain(arenaFoe(w).kind);
    for (let w = 18; w < 29; w++) expect(act3).toContain(arenaFoe(w).kind);
    for (let w = 29; w < 120; w++) expect([...act2, ...act3]).toContain(arenaFoe(w).kind);
  });
});

describe('sealed rounds of an Act II family', () => {
  it('forge inside the enemy family when the forge can build around the seal', async () => {
    const { OPS } = await import('../src/forge/ops');
    const { parseForgeId } = await import('../src/forge/ids');
    const familyOf = new Map(OPS.map((op) => [op.id, op.family]));
    const cases = [
      ['crab', 'counts'],
      ['eel', 'search'],
    ] as const;
    for (const [kind, family] of cases) {
      const ban = modSeal({ deny: ['x'] });
      const enc = new Encounter({ kind, warden: false, rules: plain, met: memoryMet(), r: rng(11), ban });
      let forged = 0;
      for (let i = 0; i < 6; i++) {
        const p = enc.next();
        expect(avoids(p.ch.solution, ['x']), `${kind} round ${i}`).toBe(true);
        const id = p.ch.id ? parseForgeId(p.ch.id) : null;
        if (!id) continue;
        forged++;
        expect(familyOf.get(id.op), `${kind}: ${p.ch.id}`).toBe(family);
      }
      expect(forged, kind).toBeGreaterThan(0);
    }
  });
});
