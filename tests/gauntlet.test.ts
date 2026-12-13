import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BattleMods } from '../src/battle/scene';
import {
  BLOTS,
  BOONS,
  baseId,
  blotCount,
  blotOffer,
  canHold,
  canTemper,
  combineMods,
  DENY_SCORE,
  GLOSSES,
  glossCount,
  glossOffer,
  MAX_BLOTS,
  MAX_GLOSSES,
  NUMBER_SCORE,
  MOD_FIELDS,
  scoreMultiplier,
  temper,
  TEMPERED,
  temperable,
  type Boon,
} from '../src/modes/gauntlet/boons';
import { CURRENT_POOL, daySeed, parseRunCode, runCode, SEED_SPACE, weekOf, weekSeed, weekStart } from '../src/modes/gauntlet/code';
import { deckItems, fightDeck, fightSpec, hollowDeck, nodePuzzles, trialFor } from '../src/modes/gauntlet/content';
import { bestScore, HISTORY_SIZE, loadHistory, loadRun, loadWeekly, pushRecord, recordWeekly, saveRun, weeklyBest, withWeekly, WEEKS_KEPT, type RunRecord } from '../src/modes/gauntlet/history';
import { buildMap, decodeAct, encodeAct, generateAct, mapProblems, nodeById, QUIRES, ROWS, type RunNode } from '../src/modes/gauntlet/map';
import {
  anvilStudy,
  blotStands,
  beginFight,
  beginKata,
  breakdown,
  buy,
  cannotBuy,
  choices,
  closeKatas,
  enter,
  heals,
  keepKata,
  leave,
  MEND,
  newRun,
  owedOf,
  PASS,
  provisional,
  puzzlePoints,
  resolveFight,
  resolveTrial,
  rest,
  restDefault,
  rewardOptions,
  settle,
  swapOptions,
  takeReward,
  temperAt,
  type RunCtx,
  type RunState,
} from '../src/modes/gauntlet/run';
import { POLICIES } from '../src/modes/gauntlet/trials';
import { loadRunPool, type RunPool } from '../src/modes/pools';
import { itemPuzzle } from '../src/modes/pools/items';
import { parOf, pressesDenied, solves } from '../src/modes/shared/puzzle';
import { mix, rng } from '../src/modes/shared/seed';
import { DIFFICULTIES, rules, type Difficulty } from '../src/rules';
import { parseKeys } from '../src/vim';

const SEEDS = Array.from({ length: 20 }, (_, i) => mix(i, 0x9a7e) % SEED_SPACE);
let pool: RunPool;
beforeAll(async () => {
  pool = await loadRunPool(CURRENT_POOL);
});

const ctxOf = (seed: number, d: Difficulty = 'medium'): RunCtx => ({ map: buildMap(seed, pool), pool, rules: rules(d) });
const denyOf = (s: RunState) => combineMods(s.boons).deny ?? [];
/** Every blot that denies keys, and the four whose union denies the most (the worst a run can hold). */
const DENYING = BLOTS.filter((b) => b.mods.deny?.length);
const WORST = [...DENYING].sort((a, b) => b.mods.deny!.length - a.mods.deny!.length).slice(0, MAX_BLOTS);
const WORST_DENY = [...new Set(WORST.flatMap((b) => b.mods.deny!))];
/** The four blots that leave the fewest ways to move along a line: h l, w b e, 0 ^ $, f t F T. */
const LAME_DENY = [...new Set(['lame-step', 'hobbled', 'short-leash', 'blurred-lens'].flatMap((id) => BOONS.get(id)!.mods.deny!))];

/** Play a whole run with a fixed policy: win every fight at a cost of half a heart, solve every kata at par. */
function simulate(seed: number, d: Difficulty = 'medium') {
  const ctx = ctxOf(seed, d);
  const { map } = ctx;
  let s: RunState = newRun(seed, ctx.rules, pool.version);
  const log: string[] = [];
  const playKata = (i: number, par: number, id: string) => {
    s = beginKata(s, map, i, { id, par });
    s = keepKata(s, map, i, { id, solved: true, keys: par, par, ms: 1000 });
  };
  for (let guard = 0; s.outcome === 'running' && guard < 300; guard++) {
    if (s.reward) {
      const take = s.reward.blot && s.offers % 3 === 0 ? s.reward.blot : (s.reward.glosses[0] ?? s.reward.blot ?? PASS);
      // a full margin swaps the new gloss for the first held one that can give way, or passes
      const drop = s.reward.swap && s.reward.glosses.includes(take) ? swapOptions(s, take)[0] : undefined;
      s = s.reward.swap && s.reward.glosses.includes(take) && !drop ? takeReward(s, PASS) : takeReward(s, take, drop);
      log.push(`take ${take}${drop ? ` for ${drop}` : ''}`);
      continue;
    }
    if (!s.open) {
      const opts = choices(s, map);
      const n = opts[s.path.length % opts.length];
      s = enter(s, ctx, n.id);
      log.push(`enter ${n.id} ${n.kind}`);
      continue;
    }
    const node = nodeById(map, s.open)!;
    const deny = denyOf(s);
    if (node.kind === 'rest') s = rest(s, ctx, s.hp < s.maxHp ? 'heal' : 'study');
    else if (node.kind === 'shop') {
      const i = (s.wares ?? []).findIndex((w) => w.id !== MEND && !cannotBuy(s, w));
      if (i >= 0) {
        log.push(`buy ${s.wares![i].id} ${s.wares![i].price}`);
        s = buy(s, ctx, i);
      }
      s = leave(s, ctx);
    } else if (node.kind === 'anvil') {
      const t = temperable(s.boons);
      log.push(`anvil ${t[0] ?? 'study'}`);
      s = t.length ? temperAt(s, ctx, t[0]) : anvilStudy(s, ctx);
    } else if (node.kind === 'puzzle') {
      const ps = nodePuzzles(seed, node, deny, pool);
      log.push(...ps.map((p) => `puzzle ${p.id} ${p.solution}`));
      ps.forEach((p, i) => playKata(i, parOf(p), p.id));
      s = closeKatas(s, ctx);
    } else if (node.kind === 'trial') {
      const t = trialFor(seed, node, deny, pool);
      log.push(`trial ${t.policy.id} ${t.puzzle.id}`);
      playKata(0, parOf(t.puzzle), t.puzzle.id);
      s = closeKatas(s, ctx);
    } else {
      const deck = fightDeck(fightSpec(seed, node, ctx.rules.battle), deny, pool);
      if (node.kind !== 'boss' && hollowDeck(pool, node.act, node.enemy!, deny)) log.push(`hollow ${node.id} ${node.enemy}`);
      log.push(`fight ${node.enemy} ${[deck(), deck(), deck()].map((c) => c.id).join(',')}`);
      s = beginFight(s, map);
      s = resolveFight(s, ctx, { outcome: 'win', hp: s.hp - 1, crits: 1, keys: 12, score: 250 });
    }
  }
  return { s, log, map };
}

describe('run codes', () => {
  it('write the pool and the seed, and read them back', () => {
    for (const seed of [0, 1, 31, 32, 12345678, SEED_SPACE - 1, ...SEEDS]) {
      const code = runCode(seed, CURRENT_POOL);
      expect(code).toMatch(/^[1-9A-HJKMNP-TV-Z]-[0-9A-HJKMNP-TV-Z]{6}$/);
      expect(parseRunCode(code)).toEqual({ seed, pool: CURRENT_POOL });
    }
    expect(runCode(5, 2).startsWith('2-')).toBe(true);
    expect(parseRunCode(runCode(5, 2))).toEqual({ seed: 5, pool: 2 });
    expect(() => runCode(5, 0)).toThrow();
  });

  it('read a bare six-character code as pool 1', () => {
    const code = runCode(SEEDS[3], 1).slice(2);
    expect(parseRunCode(code)).toEqual({ seed: SEEDS[3], pool: 1 });
  });

  it('forgive case, dashes and look-alike letters', () => {
    const code = runCode(SEEDS[3], 1);
    expect(parseRunCode(`#${code.slice(0, 4)}-${code.slice(4).toLowerCase()}`)).toEqual({ seed: SEEDS[3], pool: 1 });
    expect(parseRunCode('1-OIL000')).toEqual(parseRunCode('1011000'));
    expect(parseRunCode('ABC')).toBeNull();
    expect(parseRunCode('ABCDEU')).toBeNull();
    expect(parseRunCode('0-ABCDEF')).toBeNull(); // pools count from 1
  });

  it('give everyone the same run on the same day, and the same Gauntlet all week', () => {
    expect(daySeed(20800)).toBe(daySeed(20800));
    expect(daySeed(20800)).not.toBe(daySeed(20801));
    // 7 December 2026 is a Monday; the week runs to Sunday the 13th
    const monday = Date.UTC(2026, 11, 7) / 86_400_000;
    for (let d = monday; d < monday + 7; d++) expect(weekOf(d)).toBe(weekOf(monday));
    expect(weekOf(monday - 1)).toBe(weekOf(monday) - 1);
    expect(weekOf(monday + 7)).toBe(weekOf(monday) + 1);
    expect(weekStart(weekOf(monday + 4))).toBe(monday);
    expect(new Date(weekStart(weekOf(monday)) * 86_400_000).getUTCDay()).toBe(1);
    expect(weekSeed(weekOf(monday))).not.toBe(weekSeed(weekOf(monday) + 1));
    expect(weekSeed(weekOf(monday))).not.toBe(daySeed(monday));
    for (let w = 2900; w < 3000; w++) expect(parseRunCode(runCode(weekSeed(w), 1))?.seed).toBe(weekSeed(w));
  });
});

describe('the node graph', () => {
  it('is valid for many seeds, from the frozen layouts', () => {
    for (let i = 0; i < 400; i++) expect(mapProblems(buildMap(mix(i, 77), pool)), `seed ${i}`).toEqual([]);
  });

  it('is valid straight from the generator, which writes and reads its own format', () => {
    for (let i = 0; i < 300; i++)
      for (let act = 0; act < QUIRES.length; act++) {
        const a = generateAct(rng(mix(i, act, 5)), act);
        expect(decodeAct(encodeAct(a), act)).toEqual(a);
        const map = { seed: 0, acts: QUIRES.map((_, j) => (j === act ? a : decodeAct(pool.quires[j].layouts[0], j))) };
        expect(mapProblems(map), `${i} ${act} ${encodeAct(a)}`).toEqual([]);
      }
  });

  it('has three quires of six rows, a boss at the end of each, and the new nodes along the way', () => {
    const kinds = new Set<string>();
    for (const seed of SEEDS) {
      const map = buildMap(seed, pool);
      expect(map.acts).toHaveLength(QUIRES.length);
      for (const a of map.acts) {
        expect(a.rows).toHaveLength(ROWS);
        expect(a.rows[ROWS - 1][0].kind).toBe('boss');
        a.rows.flat().forEach((n) => kinds.add(n.kind));
      }
    }
    expect([...kinds].sort()).toEqual(['anvil', 'boss', 'elite', 'fight', 'puzzle', 'rest', 'shop', 'trial']);
  });

  it('catches a broken map', () => {
    const map = buildMap(SEEDS[1], pool);
    map.acts[1].rows[2][0].next = [];
    map.acts[0].rows[0][1].kind = 'rest';
    const problems = mapProblems(map);
    expect(problems.some((p) => p.includes('dead end'))).toBe(true);
    expect(problems.some((p) => p.includes('opens with fights'))).toBe(true);
    const twice = buildMap(SEEDS[2], pool);
    const [a, b] = twice.acts[0].rows.slice(1, 3).map((r) => r[0]);
    for (const n of [a, b]) Object.assign(n, { kind: 'shop', enemy: undefined, warden: undefined });
    expect(mapProblems(twice)).toContain('act 0: more than one shop');
    expect(() => decodeAct('F/slime>0;Q>', 0)).toThrow();
  });
});

describe('determinism', () => {
  it('the same seed builds the same map, decks, puzzles and offers', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      expect(JSON.stringify(buildMap(seed, pool))).toBe(JSON.stringify(buildMap(seed, pool)));
      expect(glossOffer(seed, 3, [], pool.glosses)).toEqual(glossOffer(seed, 3, [], pool.glosses));
      expect(blotOffer(seed, 3, [], pool.blots)).toEqual(blotOffer(seed, 3, [], pool.blots));
    }
    expect(JSON.stringify(buildMap(SEEDS[0], pool))).not.toBe(JSON.stringify(buildMap(SEEDS[1], pool)));
  });

  it('a whole run replays identically from its seed', () => {
    for (const seed of SEEDS) {
      const a = simulate(seed);
      const b = simulate(seed);
      expect(a.log).toEqual(b.log);
      expect(JSON.stringify(a.s)).toBe(JSON.stringify(b.s));
      expect(a.s.outcome).toBe('won');
      expect(a.s.path.length).toBe(QUIRES.length * ROWS);
    }
  });

  it('runs meet the stationer, the anvil and trials, and spend score there', () => {
    const logs = SEEDS.flatMap((seed) => simulate(seed).log);
    expect(logs.some((l) => l.startsWith('buy '))).toBe(true);
    expect(logs.some((l) => l.startsWith('anvil '))).toBe(true);
    expect(logs.some((l) => l.startsWith('trial '))).toBe(true);
  });
});

describe('what the nodes deal', () => {
  const allNodes = (seed: number) => buildMap(seed, pool).acts.flatMap((a) => a.rows.flat());

  it('every fight deck deals solvable challenges, none leaning on denied keys', () => {
    for (const deny of [[], ['h', 'l', 'x', 'X', '.'], WORST_DENY, LAME_DENY]) {
      for (const seed of SEEDS.slice(0, 6))
        for (const node of allNodes(seed).filter((n) => n.enemy)) {
          const deck = fightDeck(fightSpec(seed, node, rules('medium').battle), deny, pool);
          for (let i = 0; i < 4; i++) {
            const ch = deck();
            const p = itemPuzzle({ ...ch, id: ch.id!, src: 'bank' }, 'x');
            expect(solves(p, p.solution), `${node.id} ${ch.id} ${ch.solution}`).toBe(true);
            expect(pressesDenied(ch, ch.solution, deny), `${ch.id} ${ch.solution}`).toBe(false);
            if (ch.best) expect(pressesDenied(ch, ch.best, deny)).toBe(false);
          }
        }
    }
  });

  it('an enemy deals its own deck while it can, and never runs dry under the worst blots', () => {
    const own = new Set(pool.quires[1].decks.crab!.map((i) => pool.items[i].id));
    expect(deckItems(pool, 1, 'crab', []).every((it) => own.has(it.id))).toBe(true);
    for (let act = 0; act < QUIRES.length; act++)
      for (const kind of new Set([...QUIRES[act].fights, ...QUIRES[act].elites]))
        for (const deny of [WORST_DENY, LAME_DENY]) {
          const items = deckItems(pool, act, kind, deny);
          expect(items.length, `${act} ${kind}`).toBeGreaterThanOrEqual(5);
          for (const it of items) expect(pressesDenied(it, it.solution, deny)).toBe(false);
        }
  });

  it('every puzzle node is solvable at par, with and without blots', () => {
    for (const deny of [[], ['h', 'l'], ['u', 'U', '<C-r>', 'v', 'V', '<C-v>', 'x', 'X'], WORST_DENY, LAME_DENY]) {
      for (const seed of SEEDS.slice(0, 8)) {
        for (const node of allNodes(seed).filter((n) => n.kind === 'puzzle')) {
          const ps = nodePuzzles(seed, node, deny, pool);
          expect(ps).toHaveLength(2);
          expect(ps[0].id).not.toBe(ps[1].id);
          expect(JSON.stringify(nodePuzzles(seed, node, deny, pool))).toBe(JSON.stringify(ps));
          if (node.act === 0 && !deny.length) expect(ps[0].kind).toBe('reach');
          for (const p of ps) {
            expect(solves(p, p.solution), `${node.id} ${p.id} ${p.solution}`).toBe(true);
            expect(pressesDenied(p, p.solution, deny)).toBe(false);
            if (p.best) expect(solves(p, p.best)).toBe(true);
          }
        }
      }
    }
  });

  it('every trial obeys its policy and the blots, and every policy turns up', () => {
    const seen = new Set<string>();
    for (const deny of [[], ['h', 'l'], WORST_DENY, LAME_DENY])
      for (const seed of SEEDS)
        for (const act of [0, 1, 2]) {
          const node: RunNode = { id: `${act}.2.0`, act, row: 2, lane: 0, kind: 'trial', next: [] };
          const t = trialFor(seed, node, deny, pool);
          seen.add(t.policy.id);
          expect(t.deny).toEqual(expect.arrayContaining([...t.policy.deny, ...deny]));
          expect(solves(t.puzzle, t.puzzle.solution), t.puzzle.id).toBe(true);
          expect(pressesDenied(t.puzzle, t.puzzle.solution, t.deny), `${t.puzzle.id} under ${t.policy.id}`).toBe(false);
          if (t.policy.over !== undefined) expect(t.policy.over).toBeGreaterThanOrEqual(0);
        }
    expect([...seen].sort()).toEqual(POLICIES.map((p) => p.id).sort());
  });

  it('elites are a number of rounds that follows the difficulty; fights and bosses run on HP', () => {
    const map = buildMap(SEEDS[2], pool);
    const fight = map.acts[0].rows[0][0];
    const boss = map.acts[0].rows[ROWS - 1][0];
    const elite = { ...fight, kind: 'elite' as const, enemy: 'golem' as const };
    const rounds = (d: Difficulty) => fightSpec(SEEDS[2], elite, rules(d).battle).rounds!;
    expect(rounds('easy')).toBeLessThan(rounds('medium'));
    expect(rounds('medium')).toBeLessThan(rounds('hardcore'));
    expect(fightSpec(SEEDS[2], fight, rules('medium').battle).rounds).toBeUndefined();
    expect(fightSpec(SEEDS[2], boss, rules('medium').battle).rounds).toBeUndefined();
    expect(fightSpec(SEEDS[2], boss, rules('medium').battle).warden || boss.enemy === 'klik').toBe(true);
  });
});

const NUMBER_RANGES: Partial<Record<keyof BattleMods, [number, number, boolean]>> = {
  // [min, max, integer]
  clockScale: [0.5, 2, false],
  critSlack: [-2, 2, true],
  critDamage: [1, 5, true],
  hitDamage: [1, 3, true],
  damageScale: [0.25, 2, false],
  scoreScale: [1, 2, false],
};

function modsProblems(m: BattleMods): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(m)) {
    const shape = (MOD_FIELDS as Record<string, string>)[k];
    if (!shape) out.push(`${k} is not a BattleMods field`);
    else if (shape === 'keys') {
      if (!Array.isArray(v) || !v.length) out.push(`${k} must be a non-empty key list`);
      else for (const t of v as string[]) if (parseKeys(t).length !== 1 || parseKeys(t)[0] !== t) out.push(`${k}: ${t} is not one key token`);
    } else if (shape === 'string') {
      if (typeof v !== 'string' || !v.trim()) out.push(`${k} must be a name`);
    } else {
      const range = NUMBER_RANGES[k as keyof BattleMods];
      if (typeof v !== 'number' || !Number.isFinite(v)) out.push(`${k} must be a number`);
      else if (range && (v < range[0] || v > range[1] || (range[2] && !Number.isInteger(v)))) out.push(`${k}=${v} out of range`);
    }
  }
  if (m.deny?.length && !m.sealName) out.push('a deny list needs a sealName for the refusal message');
  return out;
}

const isHandicap = (b: Boon) =>
  !!b.mods.deny?.length || (b.mods.clockScale ?? 1) < 1 || (b.mods.damageScale ?? 1) > 1 || (b.mods.critSlack ?? 0) < 0 || (b.mods.critDamage ?? 2) < 2;
const isBuff = (b: Boon) =>
  !!b.mods.freeKeys?.length || (b.mods.clockScale ?? 1) > 1 || (b.mods.damageScale ?? 1) < 1 || (b.mods.critSlack ?? 0) > 0 || (b.mods.critDamage ?? 2) > 2 || (b.mods.hitDamage ?? 1) > 1;

/** A tempered gloss does everything its base does, at least as strongly, and something more. */
function dominates(up: BattleMods, base: BattleMods): boolean {
  const ge = (a = 1, b = 1) => a >= b;
  const keys = (base.freeKeys ?? []).every((k) => up.freeKeys?.includes(k));
  const stronger =
    (up.freeKeys?.length ?? 0) > (base.freeKeys?.length ?? 0) ||
    (up.clockScale ?? 1) > (base.clockScale ?? 1) ||
    (up.damageScale ?? 1) < (base.damageScale ?? 1) ||
    (up.critSlack ?? 0) > (base.critSlack ?? 0) ||
    (up.critDamage ?? 0) > (base.critDamage ?? 0) ||
    (up.hitDamage ?? 0) > (base.hitDamage ?? 0);
  return keys && ge(up.clockScale, base.clockScale) && (up.damageScale ?? 1) <= (base.damageScale ?? 1) && (up.critSlack ?? 0) >= (base.critSlack ?? 0) && stronger;
}

describe('glosses and blots', () => {
  it('every gloss, tempered gloss and blot maps to a valid BattleMods', () => {
    for (const b of [...GLOSSES, ...TEMPERED, ...BLOTS]) {
      expect(modsProblems(b.mods), b.id).toEqual([]);
      expect(b.name.length).toBeGreaterThan(2);
      expect(b.text.length).toBeGreaterThan(5);
    }
    expect(new Set([...GLOSSES, ...TEMPERED, ...BLOTS].map((b) => b.id)).size).toBe(GLOSSES.length * 2 + BLOTS.length);
    // Phase 3 brought ten new glosses (21 in all) and eight new blots (16 in all)
    expect(GLOSSES.length).toBeGreaterThanOrEqual(19);
    expect(BLOTS.length).toBeGreaterThanOrEqual(14);
  });

  it('glosses are buffs; blots are handicaps that raise the score multiplier; tempering only strengthens', () => {
    for (const g of [...GLOSSES, ...TEMPERED]) {
      expect(g.kind).toBe('gloss');
      expect(isBuff(g), g.id).toBe(true);
      expect(isHandicap(g), g.id).toBe(false);
      expect(g.mods.scoreScale).toBeUndefined();
    }
    for (const b of BLOTS) {
      expect(b.kind).toBe('blot');
      expect(isHandicap(b), b.id).toBe(true);
      // a blot of numbers adds one to the multiplier; a blot of denied keys, which decks deal around, a half
      expect(b.mods.scoreScale, b.id).toBe(b.mods.deny ? 1 + DENY_SCORE : 1 + NUMBER_SCORE);
    }
    for (const g of GLOSSES) expect(dominates(BOONS.get(`${g.id}+`)!.mods, g.mods), g.id).toBe(true);
  });

  it('combine into one valid BattleMods, with blots adding to the multiplier and buffs capped', () => {
    const everything = [...GLOSSES.flatMap((g) => Array(g.stack ?? 1).fill(g.id)), ...BLOTS.map((b) => b.id)];
    const held: string[] = [];
    for (const id of everything) if (canHold(BOONS.get(id)!, held)) held.push(id);
    const { scoreScale, ...m } = combineMods(held);
    const blots = blotCount(held);
    expect(blots).toBe(MAX_BLOTS);
    expect(modsProblems(m)).toEqual([]); // the multiplier alone may pass ×2 once blots stack
    expect(scoreScale).toBe(1 + held.reduce((a, id) => a + (BOONS.get(id)!.mods.scoreScale ?? 1) - 1, 0));
    expect(glossCount(held)).toBe(MAX_GLOSSES);
    expect(scoreMultiplier([])).toBe(1);
    expect(combineMods(['long-fuse', 'long-fuse', 'short-fuse']).clockScale).toBeCloseTo(1.2 * 1.2 * 0.8);
    expect(combineMods(['long-fuse+', 'long-fuse+', 'long-fuse+']).clockScale).toBe(2); // 2.46 capped
    expect(combineMods(['wide-margin+', 'wide-margin', 'tally-sticks+']).critSlack).toBe(2);
    expect(combineMods(['lame-step', 'mute-dot'])).toMatchObject({ deny: ['h', 'l', '.'], sealName: 'Lame Step + Mute Dot', scoreScale: 2 });
    expect(combineMods(['short-fuse', 'glass-ink', 'tight-margin', 'dull-nib']).scoreScale).toBe(5);
    expect(combineMods(['lame-step', 'mute-dot', 'hobbled', 'stone-thumbs']).scoreScale).toBe(3);
    expect(combineMods(['dull-nib']).critDamage).toBe(1);
    expect(combineMods([])).toEqual({});
  });

  it('are offered three at a time, never past their stack or against a held boon', () => {
    const held = ['free-dot', 'long-fuse', 'long-fuse', 'long-fuse+', 'indelible'];
    for (let step = 0; step < 50; step++) {
      const g = glossOffer(SEEDS[0], step, held, pool.glosses);
      expect(g).toHaveLength(3);
      expect(new Set(g.map(baseId)).size).toBe(3);
      expect(g).not.toContain('long-fuse');
      expect(g).not.toContain('free-dot');
      expect(g).not.toContain('second-thoughts'); // frees u, which Indelible denies
      expect(blotOffer(SEEDS[0], step, held, pool.blots)).not.toBe('mute-dot'); // would deny the free dot
    }
    expect(canHold(BOONS.get('dull-nib')!, ['heavy-quill'])).toBe(false); // the same damage, pulling both ways
    expect(canHold(BOONS.get('hobbled')!, ['word-wings'])).toBe(false);
  });

  it('a margin holds four blots at most', () => {
    const four = ['lame-step', 'mute-dot', 'short-fuse', 'short-fuse'];
    expect(blotCount(four)).toBe(4);
    expect(canHold(BOONS.get('glass-ink')!, four)).toBe(false);
    for (let step = 0; step < 20; step++) expect(blotOffer(SEEDS[1], step, four, pool.blots)).toBeNull();
    expect(canHold(BOONS.get('glass-ink')!, four.slice(1))).toBe(true);
  });

  it('elite spoils come tempered where the gloss allows it', () => {
    const g = glossOffer(SEEDS[4], 2, [], pool.glosses, 3, true);
    expect(g.every((id) => id.endsWith('+'))).toBe(true);
    // a tempered form that would clash with a held blot comes plain
    const offers = Array.from({ length: 40 }, (_, step) => glossOffer(SEEDS[4], step, ['indelible'], pool.glosses, 3, true)).flat();
    expect(offers).not.toContain('free-dot+');
  });

  it('the anvil tempers a held gloss in place, once, and never into a clash', () => {
    expect(temperable(['free-dot', 'lame-step', 'long-fuse+'])).toEqual(['free-dot']);
    expect(temper(['long-fuse', 'free-dot', 'long-fuse'], 'long-fuse')).toEqual(['long-fuse+', 'free-dot', 'long-fuse']);
    expect(canTemper('free-dot', ['free-dot', 'indelible'])).toBe(false); // Free Dot+ frees u
    expect(canTemper('sharp-nib', ['sharp-nib', 'dull-nib'])).toBe(false); // Sharp Nib+ sets criticals
    expect(canTemper('long-fuse+', ['long-fuse+'])).toBe(false);
    expect(canTemper('free-dot', [])).toBe(false);
    expect(() => temper(['free-dot'], 'heavy-quill')).toThrow();
  });
});

describe('the balance pass', () => {
  it('a gloss and a blot never set the same number, so a blot costs what its card says', () => {
    expect(canHold(BOONS.get('wide-margin')!, ['tight-margin'])).toBe(false);
    expect(canHold(BOONS.get('tight-margin')!, ['wide-margin'])).toBe(false);
    expect(canHold(BOONS.get('tally-sticks+')!, ['tight-margin'])).toBe(false);
    expect(canHold(BOONS.get('clear-eye+')!, ['tight-margin'])).toBe(false);
    expect(canHold(BOONS.get('long-fuse')!, ['short-fuse'])).toBe(false);
    expect(canHold(BOONS.get('iron-binding')!, ['short-fuse'])).toBe(false);
    expect(canHold(BOONS.get('thick-vellum')!, ['glass-ink'])).toBe(false);
    expect(canHold(BOONS.get('glass-ink')!, ['iron-binding'])).toBe(false);
    expect(canTemper('tally-sticks', ['tally-sticks', 'tight-margin'])).toBe(false);
    // two glosses, or two blots, still stack as before
    expect(canHold(BOONS.get('long-fuse')!, ['iron-binding'])).toBe(true);
    expect(canHold(BOONS.get('short-fuse')!, ['short-fuse', 'glass-ink'])).toBe(true);
    expect(canHold(BOONS.get('tight-margin')!, ['free-dot'])).toBe(true);
  });

  it('a margin holds six glosses; past that the spoils are swaps, and a swap is never forced', () => {
    const six = ['free-dot', 'long-fuse', 'long-fuse', 'heavy-quill', 'word-wings', 'lantern'];
    expect(glossCount(six)).toBe(MAX_GLOSSES);
    expect(canHold(BOONS.get('sharp-nib')!, six)).toBe(false);
    expect(canHold(BOONS.get('sharp-nib')!, six, true)).toBe(true);
    expect(canHold(BOONS.get('mute-dot')!, six)).toBe(false); // blots still clash as before
    expect(canHold(BOONS.get('stone-thumbs')!, six)).toBe(true);
    for (let step = 0; step < 10; step++) {
      expect(glossOffer(SEEDS[2], step, six, pool.glosses)).toEqual([]);
      expect(glossOffer(SEEDS[2], step, six, pool.glosses, 3, false, true)).toHaveLength(3);
    }
    const ctx = ctxOf(SEEDS[2]);
    let s = newRun(SEEDS[2], ctx.rules, pool.version);
    s = { ...s, boons: six };
    s = enter(s, ctx, choices(s, ctx.map).find((n) => n.kind === 'fight')!.id);
    s = resolveFight(s, ctx, { outcome: 'win', hp: 8, crits: 1, keys: 10, score: 100 });
    const w = s.reward!;
    expect(w.swap).toBe(true);
    expect(w.glosses.length).toBeGreaterThan(0);
    expect(rewardOptions(w)).toContain(PASS);
    expect(takeReward(s, PASS)).toMatchObject({ reward: null, boons: six });
    const g = w.glosses[0];
    expect(() => takeReward(s, g)).toThrow(); // which gloss gives way must be named
    const out = swapOptions(s, g);
    expect(out.length).toBeGreaterThan(0);
    const taken = takeReward(s, g, out[0]);
    expect(glossCount(taken.boons)).toBe(MAX_GLOSSES);
    expect(taken.boons).toContain(g);
    expect(taken.boons.filter((id) => id === out[0]).length).toBe(six.filter((id) => id === out[0]).length - 1);
    // the stationer still shows a full margin its shelf, and says why nothing on it fits
    expect(cannotBuy({ ...s, tally: { ...s.tally, fightScore: 9999 } }, { id: 'sharp-nib', price: 1, sold: false })).toBe('Your margins hold 6 glosses at most.');
    const shop = ctx.map.acts.flatMap((a) => a.rows.flat()).find((n) => n.kind === 'shop')!;
    const before = ctx.map.acts[shop.act].rows[shop.row - 1]?.find((n) => n.next.includes(shop.id));
    const atShop = enter({ ...s, reward: null, act: shop.act, path: before ? [before.id] : [], open: null }, ctx, shop.id);
    expect(atShop.wares!.filter((w) => w.id !== MEND).length).toBe(3);
  });

  it('a blot whose keys would hollow a family still to come is not offered (no Mute Dot before the crickets)', () => {
    const cricket = SEEDS.map((seed) => ({ seed, map: buildMap(seed, pool) })).find(({ map }) => map.acts[1].rows.flat().some((n) => n.enemy === 'cricket' && n.kind !== 'boss'));
    expect(cricket).toBeDefined();
    const ctx = { map: cricket!.map, pool };
    expect(hollowDeck(pool, 1, 'cricket', ['.'])).toBe(true);
    expect(hollowDeck(pool, 1, 'cricket', [])).toBe(false);
    expect(blotStands({ boons: [] }, ctx, 'mute-dot', { act: 0, row: 0 })).toBe(false);
    const laterCrickets = cricket!.map.acts[2].rows.flat().some((n) => n.enemy === 'cricket' && n.kind !== 'boss');
    expect(blotStands({ boons: [] }, ctx, 'mute-dot', { act: 2, row: -1 })).toBe(!laterCrickets);
    // a blot of numbers never hollows a deck
    expect(blotStands({ boons: [] }, ctx, 'short-fuse', { act: 0, row: 0 })).toBe(true);
    // across whole runs that take every third blot offered, no fight is dealt from a deck its blots hollowed
    let blots = 0;
    for (const seed of SEEDS) {
      const { s, log } = simulate(seed);
      blots += blotCount(s.boons);
      expect(log.filter((l) => l.startsWith('hollow')), String(seed)).toEqual([]);
    }
    expect(blots).toBeGreaterThan(SEEDS.length); // blots are still offered and taken
  });

  it('a quire boss always gives back two half-hearts, even on Hardcore; the other modes keep their heals', () => {
    expect(heals(rules('hardcore')).boss).toBe(2);
    expect(heals(rules('hardcore')).rest).toBe(0);
    expect(heals(rules('hardcore')).fight).toBe(0);
    expect(heals(rules('easy')).boss).toBe(rules('easy').arena.healPerWave * 2);
    expect(heals(rules('medium')).boss).toBe(rules('medium').arena.healPerWave * 2);
    expect(heals(rules('hard')).boss).toBe(rules('hard').arena.healPerWave * 2);
    const ctx = ctxOf(SEEDS[3], 'hardcore');
    let s = newRun(SEEDS[3], ctx.rules, pool.version);
    const boss = ctx.map.acts[0].rows.flat().find((n) => n.kind === 'boss')!;
    s = { ...s, path: [boss.id], open: boss.id, hp: 3 };
    s = resolveFight(s, ctx, { outcome: 'win', hp: 3, crits: 0, keys: 10, score: 100 });
    expect(s.hp).toBe(5);
  });

  it("a damage gloss's leftover fraction carries from one fight into the next (BattleResult.owed)", () => {
    const ctx = ctxOf(SEEDS[5]);
    let s = newRun(SEEDS[5], ctx.rules, pool.version);
    expect(owedOf(s)).toBe(0);
    const fight = choices(s, ctx.map).find((n) => n.kind === 'fight')!;
    s = enter(s, ctx, fight.id);
    s = resolveFight(s, ctx, { outcome: 'win', hp: 8, crits: 0, keys: 10, score: 100, owed: 0.5 });
    expect(owedOf(s)).toBe(0.5);
    // a result without the field (an older caller) keeps what was owed
    s = resolveFight({ ...s, reward: null, open: fight.id }, ctx, { outcome: 'win', hp: 8, crits: 0, keys: 10, score: 100 });
    expect(owedOf(s)).toBe(0.5);
    // a fight that settles it drops the key again; a damaged save never owes more than a half-heart
    s = resolveFight({ ...s, reward: null, open: fight.id }, ctx, { outcome: 'win', hp: 8, crits: 0, keys: 10, score: 100, owed: 0 });
    expect('owed' in s).toBe(false);
    expect(owedOf({ owed: 'x' as unknown as number })).toBe(0);
    expect(owedOf({ owed: 7 })).toBe(1);
  });

  it('a run that ends early banks half its score; a cleared run keeps it all', () => {
    const ctx = ctxOf(SEEDS[4]);
    let s = newRun(SEEDS[4], ctx.rules, pool.version);
    s = enter(s, ctx, choices(s, ctx.map)[0].id);
    s = resolveFight(s, ctx, { outcome: 'flee', hp: 4, crits: 0, keys: 30, score: 301 });
    const fled = breakdown(s, ctx.rules);
    expect(fled.lines.at(-1)).toMatchObject({ label: 'Left early', points: -151 });
    expect(fled.total).toBe(150);
    const { s: won } = simulate(SEEDS[6], 'hard');
    expect(breakdown(won, rules('hard')).lines.map((l) => l.label)).not.toContain('Fallen');
  });

  it("starts a rest on Study when resting would heal nothing", () => {
    expect(restDefault({ hp: 3, maxHp: 6 }, rules('hardcore'))).toBe(1);
    expect(restDefault({ hp: 8, maxHp: 8 }, rules('medium'))).toBe(1);
    expect(restDefault({ hp: 5, maxHp: 8 }, rules('medium'))).toBe(0);
  });

  it("names the gloss that eases a run apart from the Hardcore badge, and keeps its id for saved runs", () => {
    expect(BOONS.get('iron-binding')!.name).toBe('Padded Binding');
    expect(BOONS.get('iron-binding+')!.name).toBe('Padded Binding+');
    expect(BOONS.get('echo-stone')!.name).toBe('Tracing Paper');
    expect([...BOONS.values()].some((b) => /Iron|Echo Stone/.test(b.name))).toBe(false);
  });
});

describe('the run', () => {
  it('starts and heals by the Arena rules of its difficulty', () => {
    for (const d of DIFFICULTIES) {
      const r = rules(d);
      const s = newRun(1, r, pool.version);
      expect(s.hp).toBe(r.arena.hearts * 2);
      expect(s.maxHp).toBe(s.hp);
      expect(heals(r).fight).toBe(r.arena.healPerWave);
      expect(s.difficulty).toBe(d);
      expect(s.pool).toBe(pool.version);
    }
    expect(heals(rules('hardcore')).rest).toBe(0);
  });

  it('ends at the first lost fight, keeping what it scored', () => {
    const ctx = ctxOf(SEEDS[4]);
    let s = newRun(SEEDS[4], ctx.rules, pool.version);
    s = enter(s, ctx, choices(s, ctx.map)[0].id);
    s = beginFight(s, ctx.map);
    s = resolveFight(s, ctx, { outcome: 'lose', hp: 0, crits: 0, keys: 30, score: 120 });
    expect(s.outcome).toBe('lost');
    expect(s.live).toBeNull();
    expect(s.tally.fights).toBe(0);
    expect(choices(s, ctx.map)).toEqual([]);
    const b = breakdown(s, ctx.rules);
    expect(b.lines.map((l) => l.label)).toEqual(['Fights', 'Bosses', 'Puzzles', 'Fallen']);
    expect(b.total).toBe(60); // half of the rounds solved before the fall: on one life, surviving counts
    // the fights' criticals are perfects, as the battle's banner and every other count calls them
    expect(b.lines[0].detail).toBe('0 won · 0 perfects');
    expect(breakdown({ ...s, tally: { ...s.tally, fights: 2, crits: 1 } }, ctx.rules).lines[0].detail).toBe('2 won · 1 perfect');
  });

  it('refuses to skip ahead or past an owed reward', () => {
    const ctx = ctxOf(SEEDS[5]);
    let s = newRun(SEEDS[5], ctx.rules, pool.version);
    expect(() => enter(s, ctx, ctx.map.acts[0].rows[2][0].id)).toThrow();
    s = enter(s, ctx, ctx.map.acts[0].rows[0][0].id);
    expect(choices(s, ctx.map)).toEqual([]);
    s = resolveFight(s, ctx, { outcome: 'win', hp: 8, crits: 2, keys: 20, score: 400 });
    expect(s.reward).not.toBeNull();
    expect(choices(s, ctx.map)).toEqual([]);
    expect(() => takeReward(s, 'not-a-boon')).toThrow();
    s = takeReward(s, s.reward!.glosses[0]);
    expect(choices(s, ctx.map).length).toBeGreaterThan(0);
  });

  it('never forces a blot: a run may pass once no gloss is left to offer', () => {
    const ctx = ctxOf(SEEDS[7]);
    let s = newRun(SEEDS[7], ctx.rules, pool.version);
    s = enter(s, ctx, ctx.map.acts[0].rows[0][1].id);
    s = resolveFight(s, ctx, { outcome: 'win', hp: 8, crits: 0, keys: 10, score: 100 });
    expect(rewardOptions(s.reward!)).not.toContain(PASS);
    expect(() => takeReward(s, PASS)).toThrow();
    const dry: RunState = { ...s, reward: { glosses: [], blot: 'mute-dot' } };
    expect(rewardOptions(dry.reward!)).toEqual(['mute-dot', PASS]);
    expect(takeReward(dry, PASS)).toMatchObject({ reward: null, boons: s.boons });
  });

  it('scores a cleared run with a breakdown that adds up', () => {
    const { s } = simulate(SEEDS[6], 'hard');
    const b = breakdown(s, rules('hard'));
    expect(b.lines.slice(0, 3).map((l) => l.label)).toEqual(['Fights', 'Bosses', 'Puzzles']);
    expect(b.lines.slice(-2).map((l) => l.label)).toEqual(['Hearts left', 'Gauntlet cleared']);
    expect(b.total).toBe(b.lines.reduce((a, l) => a + l.points, 0));
    expect(b.total).toBeGreaterThan(provisional(s));
    expect(s.tally.bosses).toBe(3);
  });

  it('pays more for fewer keys', () => {
    expect(puzzlePoints({ solved: true, keys: 5, par: 6 })).toBeGreaterThan(puzzlePoints({ solved: true, keys: 6, par: 6 }));
    expect(puzzlePoints({ solved: true, keys: 6, par: 6 })).toBeGreaterThan(puzzlePoints({ solved: true, keys: 9, par: 6 }));
    expect(puzzlePoints({ solved: true, keys: 90, par: 6 })).toBe(40);
    expect(puzzlePoints({ solved: false, keys: 3, par: 6 })).toBe(0);
    // no count below nothing pays more than a solve in no keys at all (once a free colon made it -4)
    expect(puzzlePoints({ solved: true, keys: -4, par: 2 })).toBe(puzzlePoints({ solved: true, keys: 0, par: 2 }));
  });

  it('gives an elite tempered spoils', () => {
    const ctx = ctxOf(SEEDS[8]);
    const elite = ctx.map.acts.flatMap((a) => a.rows.flat()).find((n) => n.kind === 'elite')!;
    const s: RunState = { ...newRun(SEEDS[8], ctx.rules, pool.version), act: elite.act, open: elite.id, path: [elite.id] };
    const won = resolveFight(s, ctx, { outcome: 'win', hp: 6, crits: 3, keys: 30, score: 900 });
    expect(won.tally.elites).toBe(1);
    expect(won.reward!.glosses.every((id) => id.endsWith('+'))).toBe(true);
  });
});

/** A run standing on a node of the given kind (forced onto the first row's lane, which the tests may rewrite). */
function standingAt(seed: number, kind: RunNode['kind'], d: Difficulty = 'medium') {
  const ctx = ctxOf(seed, d);
  const node = ctx.map.acts[0].rows[0][0];
  Object.assign(node, { kind, enemy: undefined, warden: undefined });
  let s = newRun(seed, ctx.rules, pool.version);
  s = enter(s, ctx, node.id);
  return { ctx, node, s };
}

describe('the stationer', () => {
  it('sells three glosses (the last tempered) and a mend, for score', () => {
    const { ctx, s } = standingAt(SEEDS[9], 'shop');
    const wares = s.wares!;
    expect(wares).toHaveLength(4);
    expect(wares[2].id.endsWith('+')).toBe(true);
    expect(wares[2].price).toBeGreaterThan(wares[0].price);
    expect(wares[3].id).toBe(MEND);
    expect(JSON.stringify(standingAt(SEEDS[9], 'shop').s.wares)).toBe(JSON.stringify(wares));
    // a run with nothing scored yet cannot buy
    expect(cannotBuy(s, wares[0])).toMatch(/costs/);
    expect(() => buy(s, ctx, 0)).toThrow();
    const rich: RunState = { ...s, tally: { ...s.tally, fightScore: 2000 }, hp: s.maxHp - 2 };
    const bought = buy(rich, ctx, 0);
    expect(bought.boons).toEqual([wares[0].id]);
    expect(provisional(bought)).toBe(2000 - wares[0].price);
    expect(bought.wares![0].sold).toBe(true);
    expect(() => buy(bought, ctx, 0)).toThrow(); // sold
    const mended = buy(bought, ctx, 3);
    expect(mended.hp).toBe(rich.maxHp);
    expect(cannotBuy(mended, { ...wares[3], sold: false })).toMatch(/whole/);
    const out = leave(mended, ctx);
    expect(out.open).toBeNull();
    expect(out.wares).toBeNull();
    expect(breakdown(out, ctx.rules).lines.find((l) => l.label === 'Stationer')?.points).toBe(-(wares[0].price + wares[3].price));
  });

  it('sells no mending where the mode never heals, and prices follow the mode', () => {
    const hard = standingAt(SEEDS[9], 'shop', 'hardcore').s.wares!;
    expect(hard.some((w) => w.id === MEND)).toBe(false);
    const easy = standingAt(SEEDS[9], 'shop', 'easy').s.wares!;
    expect(easy[0].price).toBeLessThan(standingAt(SEEDS[9], 'shop', 'medium').s.wares![0].price);
  });
});

describe('the anvil and the trial', () => {
  it('the anvil tempers one gloss, or offers a study when it has nothing to work on', () => {
    const { ctx, s } = standingAt(SEEDS[10], 'anvil');
    const held: RunState = { ...s, boons: ['long-fuse', 'mute-dot'] };
    const done = temperAt(held, ctx, 'long-fuse');
    expect(done.boons).toEqual(['long-fuse+', 'mute-dot']);
    expect(done.open).toBeNull();
    expect(() => temperAt(held, ctx, 'mute-dot')).toThrow();
    const studied = anvilStudy(s, ctx);
    expect(studied.reward?.glosses.length).toBe(3);
    expect(leave(s, ctx).open).toBeNull();
  });

  it('a trial passed at par earns a gloss and double points; over par only points; given up nothing', () => {
    const { ctx, s } = standingAt(SEEDS[11], 'trial');
    const passed = resolveTrial(s, ctx, { id: 't', solved: true, keys: 6, par: 6, ms: 1 });
    expect(passed.reward?.glosses.length).toBe(3);
    expect(passed.tally).toMatchObject({ trials: 1, passed: 1, trialScore: 2 * puzzlePoints({ solved: true, keys: 6, par: 6 }) });
    const over = resolveTrial(s, ctx, { id: 't', solved: true, keys: 8, par: 6, ms: 1 });
    expect(over.reward).toBeNull();
    expect(over.tally.passed).toBe(0);
    expect(over.tally.trialScore).toBeGreaterThan(0);
    const lost = resolveTrial(s, ctx, { id: 't', solved: false, keys: 9, par: 6, ms: 1 });
    expect(lost.tally.trialScore).toBe(0);
    expect(breakdown(lost, ctx.rules).lines.map((l) => l.label)).toContain('Trials');
  });
});

describe('a reload is not a free retry', () => {
  it('a fight left mid-way counts as lost, and says so', () => {
    const ctx = ctxOf(SEEDS[12]);
    let s = newRun(SEEDS[12], ctx.rules, pool.version);
    s = enter(s, ctx, choices(s, ctx.map)[0].id);
    expect(settle(s).note).toBeNull(); // entered but not begun: nothing to settle
    s = beginFight(s, ctx.map);
    const { run, note } = settle(s);
    expect(run.outcome).toBe('lost');
    expect(run.live).toBeNull();
    expect(note).toMatch(/fight counts as lost/);
  });

  it('a kata left mid-way counts as given up, and the node resumes at the next one', () => {
    const { ctx, s: s0, node } = standingAt(SEEDS[13], 'puzzle');
    const ps = nodePuzzles(SEEDS[13], node, [], pool);
    let s = beginKata(s0, ctx.map, 0, { id: ps[0].id, par: parOf(ps[0]) });
    const { run, note } = settle(s);
    expect(note).toMatch(/kata 1/);
    expect(run.done).toEqual([{ id: ps[0].id, solved: false, keys: 0, par: parOf(ps[0]), ms: 0 }]);
    expect(run.open).toBe(node.id);
    s = closeKatas(run, ctx); // one of two played: the node stays open
    expect(s.open).toBe(node.id);
    s = beginKata(s, ctx.map, 1, { id: ps[1].id, par: parOf(ps[1]) });
    s = keepKata(s, ctx.map, 1, { id: ps[1].id, solved: true, keys: parOf(ps[1]), par: parOf(ps[1]), ms: 500 });
    s = closeKatas(s, ctx);
    expect(s.open).toBeNull();
    expect(s.tally).toMatchObject({ puzzles: 2, solved: 1, atPar: 1 });
    expect(s.reward).toBeNull(); // not a clean node
  });

  it('a kata finished just before the reload keeps its result', () => {
    const { ctx, s: s0, node } = standingAt(SEEDS[14], 'trial');
    const t = trialFor(SEEDS[14], node, [], pool);
    let s = beginKata(s0, ctx.map, 0, { id: t.puzzle.id, par: parOf(t.puzzle) });
    s = keepKata(s, ctx.map, 0, { id: t.puzzle.id, solved: true, keys: parOf(t.puzzle), par: parOf(t.puzzle), ms: 900 });
    expect(settle(s).note).toBeNull();
    s = closeKatas(s, ctx);
    expect(s.tally.passed).toBe(1);
  });

  it('the run, its live marker and its progress survive a reload through storage', () => {
    const { ctx, s: s0 } = standingAt(SEEDS[15], 'puzzle');
    const s = beginKata(s0, ctx.map, 0, { id: 'x', par: 4 });
    saveRun(s);
    expect(loadRun()).toEqual(s);
    saveRun({ ...s, outcome: 'lost' });
    expect(loadRun()).toBeNull();
  });
});

describe('history', () => {
  const rec = (score: number, difficulty: Difficulty = 'medium'): RunRecord => ({ seed: score, pool: 1, difficulty, day: 20800, outcome: 'lost', act: 1, score });

  it('keeps the last twenty runs, newest first', () => {
    let list: RunRecord[] = [];
    for (let i = 0; i < 30; i++) list = pushRecord(list, rec(i));
    expect(list).toHaveLength(HISTORY_SIZE);
    expect(list[0].score).toBe(29);
    expect(list[HISTORY_SIZE - 1].score).toBe(10);
  });

  it('knows the best score per difficulty', () => {
    const list = [rec(500), rec(900, 'hard'), rec(700)];
    expect(bestScore(list, 'medium')).toBe(700);
    expect(bestScore(list, 'hard')).toBe(900);
    expect(bestScore(list, 'easy')).toBe(0);
  });

  it('reads records from before pools as pool 1', () => {
    mem.set('glyphwalker.gauntlet.history.v1', JSON.stringify([{ seed: 7, difficulty: 'easy', day: 1, outcome: 'won', act: 2, score: 10 }, { junk: true }]));
    expect(loadHistory()).toEqual([{ seed: 7, pool: 1, difficulty: 'easy', day: 1, outcome: 'won', act: 2, score: 10 }]);
  });

  it('keeps each week of the Gauntlet of the week apart, best per difficulty', () => {
    let { book, isBest } = withWeekly({}, 2950, 'medium', 800);
    expect(isBest).toBe(true);
    ({ book, isBest } = withWeekly(book, 2950, 'medium', 600));
    expect(isBest).toBe(false);
    expect(weeklyBest(book, 2950, 'medium')).toBe(800);
    ({ book } = withWeekly(book, 2950, 'hard', 300));
    expect(weeklyBest(book, 2950, 'hard')).toBe(300);
    expect(weeklyBest(book, 2951, 'medium')).toBeNull();
    ({ book } = withWeekly(book, 2950 + WEEKS_KEPT, 'easy', 5));
    expect(weeklyBest(book, 2950, 'medium')).toBeNull(); // too old to keep
    recordWeekly(3000, 'medium', 1234);
    expect(weeklyBest(loadWeekly(), 3000, 'medium')).toBe(1234);
  });
});

// a Map-backed localStorage for the storage tests (vitest runs in node)
const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
});
afterEach(() => {
  delete (globalThis as { localStorage?: unknown }).localStorage;
});
