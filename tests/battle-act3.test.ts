import { describe, expect, it } from 'vitest';
import type { Challenge } from '../src/battle/challenges';
import { FOREMAN_SEAL, Foreman, foremanAllows } from '../src/battle/encounters/act3/foreman';
import { NORMS } from '../src/battle/encounters/act3/automaton';
import { BURROWS } from '../src/battle/encounters/act3/mole';
import { SHIFTS } from '../src/battle/encounters/act3/shifter';
import { WEBS } from '../src/battle/encounters/act3/spider';
import { GLOBS } from '../src/battle/encounters/act3/toad';
import { THE_OVERWRITER } from '../src/battle/encounters/act3/overwriter';
import { woundStart, woundTotal } from '../src/battle/encounters/boss';
import { BOSS_FILES } from '../src/battle/encounters/bossfiles';
import { CRAFT_BANKS, CRAFT_OF, CRAFT_SLACK, craftBudget, craftChallenge } from '../src/battle/encounters/decks';
import { Encounter, isBoss, phaseChallenge, roundType, SEAL_OF } from '../src/battle/encounters/encounter';
import { bestKeys } from '../src/battle/encounters/judge';
import { avoids, familyOf } from '../src/battle/encounters/keyshape';
import { ENCOUNTER_CARDS, memoryMet } from '../src/battle/encounters/lessons';
import { Round, type RoundEvent } from '../src/battle/encounters/round';
import { pressesSealed, SEALS } from '../src/battle/encounters/seals';
import type { BugKind } from '../src/world/logic';
import type { Craft, CraftType, RoundPlan } from '../src/battle/encounters/types';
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

/** Plays `keys` through a round and says how it went. */
function play(p: RoundPlan, keys: string, r: BattleRules = medium) {
  const rd = new Round(p, r, pace);
  const ev: RoundEvent[] = [];
  for (const k of parseKeys(keys)) ev.push(...rd.key(k));
  return { rd, ev, refused: ev.filter((e) => e.t === 'bell' && e.msg), strikes: ev.filter((e) => e.t === 'strike').length };
}

/** `keys` from the craft's start reach its target in Normal mode, every key counted. */
function reaches(c: Craft, keys: string) {
  const v = new Vim({ text: c.text, cursor: c.cursor });
  v.feedKeys(keys);
  expect(v.getText(), `${c.id}: ${keys}`).toBe(c.target);
  expect(v.mode, `${c.id}: ${keys}`).toBe('normal');
  expect(v.keyCount).toBe(len(keys));
}

const FAMILY: [BugKind, CraftType, readonly Craft[]][] = [
  ['spider', 'web', WEBS],
  ['mole', 'burrow', BURROWS],
  ['shifter', 'shift', SHIFTS],
  ['toad', 'glob', GLOBS],
  ['automaton', 'norm', NORMS],
];

/** What each family's own route has to use: its tool. */
const TOOL: Record<CraftType, RegExp> = {
  web: /<C-v>/,
  burrow: /:[\d.,$+-]*[mt][\d.$]/,
  shift: /:[\d%,.$+-]*(s\/|&&)|g&/,
  glob: /:[\d%,.$+-]*[gv]\//,
  norm: /norm|\d@q/,
};

describe('Act III crafts', () => {
  for (const [kind, type, bank] of FAMILY) {
    describe(`${kind} (${type})`, () => {
      it('is the bank the family deals from', () => {
        expect(CRAFT_BANKS[kind]).toBe(bank);
        expect(CRAFT_OF[kind]).toBe(type);
        expect(bank.length).toBeGreaterThanOrEqual(5);
        expect(new Set(bank.map((c) => c.id)).size).toBe(bank.length);
      });

      for (const c of bank) {
        describe(c.id, () => {
          it('every route replays to the target: the solution, the best, by hand and the rivals', () => {
            for (const keys of [c.solution, ...(c.best ? [c.best] : []), c.byHand, ...(c.rivals ?? [])]) reaches(c, keys);
            if (c.best) expect(len(c.best)).toBeLessThan(len(c.solution));
            expect(c.solution).toMatch(TOOL[type]);
            expect(c.file).toMatch(/\.\w+$/);
          });

          it('the budget fits the family tool; by hand, and the rivals from earlier acts, blow it', () => {
            const budget = craftBudget(c);
            // a slip's worth of room, more for a long route (15%), never so much that another route fits
            const par = len(c.solution);
            expect(budget - par).toBeGreaterThanOrEqual(1);
            expect(budget - par).toBeLessThanOrEqual(Math.max(CRAFT_SLACK, Math.ceil(0.15 * par)));
            // by hand and the rivals run at least two keys over, so the bug strikes before their last key could win
            expect(len(c.byHand)).toBeGreaterThan(budget + 1);
            for (const r of c.rivals ?? []) expect(len(r), r).toBeGreaterThan(budget + 1);
            const p = plan(craftChallenge(c), { type, budget });
            for (const keys of [c.solution, ...(c.best ? [c.best] : [])]) {
              const smart = play(p, keys);
              expect(smart.strikes).toBe(0);
              expect(smart.rd.done).toBe(true);
              expect(smart.rd.bells).toBe(0);
              expect(smart.rd.verdict().crit).toBe(true);
            }
            expect(play(p, c.byHand).strikes).toBe(1);
            for (const r of c.rivals ?? []) expect(play(p, r).strikes, r).toBe(1);
          });
        });
      }
    });
  }

  it('a budget cannot be dodged by cramming the whole fix into one long ex line', () => {
    // the whole target typed into one substitution: it solves the round, but its keys blow the budget long before Enter
    const crammed = (c: Craft) => `:%s/\\_.*/${c.target.replace(/[\\/&~]/g, (m) => `\\${m}`).replace(/\n/g, '\\r')}/<CR>`;
    let tried = 0;
    for (const [, type, bank] of FAMILY) {
      for (const c of bank.filter((x) => !x.target.includes('<'))) {
        const keys = crammed(c);
        const budget = craftBudget(c);
        if (len(keys) <= budget + 1) continue;
        // with no budget, the line does solve it
        expect(play(plan(craftChallenge(c), { type }), keys).rd.done, `${c.id}: ${keys}`).toBe(true);
        const over = play(plan(craftChallenge(c), { type, budget }), keys);
        expect(over.strikes, c.id).toBe(1);
        expect(over.rd.done, c.id).toBe(false);
        tried++;
      }
    }
    expect(tried).toBeGreaterThan(10);
    // a line that fits the budget, its Enter the one key over (as the last key of a Normal-mode fix may be), still wins
    const c = WEBS[0];
    const p = plan(craftChallenge(c), { type: 'web', budget: len(c.solution) + CRAFT_SLACK });
    expect(play(p, c.solution).strikes).toBe(0);
  });

  it('mole routes step with `+`, the walk by hand counts `j` and `k`', () => {
    for (const c of BURROWS) {
      expect(avoids(c.solution, ['j', 'k']), c.id).toBe(true);
      expect(c.byHand, c.id).toMatch(/\d+[jk]/);
    }
  });
});

describe('Act III seals', () => {
  it('each family has a seal its crafts can be solved under, and the sealed round is dealt from them', () => {
    expect(SEAL_OF.spider).toBe(SEALS.web);
    expect(SEAL_OF.mole).toBe(SEALS.tunnel);
    expect(SEAL_OF.shifter).toBe(SEALS.glyph);
    expect(SEAL_OF.toad).toBe(SEALS.tongue);
    for (const [kind, , bank] of FAMILY) {
      const seal = SEAL_OF[kind];
      const clear = bank.filter((c) => (seal ? avoids(c.solution, seal.keys) && !pressesSealed(c, c.solution, seal.keys) : foremanAllows(c, c.solution)));
      expect(clear.length, kind).toBeGreaterThanOrEqual(seal ? bank.length : 3);
    }
  });

  it('a sealed Act III round carries the family seal, and its solution passes it', () => {
    for (const [kind] of FAMILY) {
      const enc = new Encounter({ kind, warden: false, rules: plain, met: memoryMet(), r: () => 0.4 });
      enc.next();
      const sealed = enc.next();
      expect(sealed.type, kind).toBe('seal');
      if (kind === 'automaton') {
        expect(sealed.seal).toBeNull();
        expect(sealed.foreman).toBe(true);
      } else expect(sealed.seal).toBe(SEAL_OF[kind]);
      expect(sealed.budget).toBeUndefined();
      const { rd, refused } = play(sealed, sealed.ch.solution);
      expect(refused, kind).toEqual([]);
      expect(rd.done, kind).toBe(true);
      // the ghost (and Hard's par) type a line the seal allows too
      const ghost = bestKeys(sealed.ch, sealed.seal?.keys ?? []);
      expect(play(sealed, ghost).refused, kind).toEqual([]);
    }
  });

  it('the Web Seal jams the dot and macros; the Tunnel Seal jams j and k but not line numbers', () => {
    const web = WEBS[0];
    expect(play(plan(craftChallenge(web), { seal: SEALS.web }), 'I# <Esc>j.').refused).toHaveLength(1);
    const burrow = BURROWS[0];
    const tunnel = play(plan(craftChallenge(burrow), { seal: SEALS.tunnel }), `j${burrow.solution}`);
    expect(tunnel.refused).toHaveLength(1);
    expect(tunnel.rd.done).toBe(true);
  });

  it('the Glyph Seal jams changes in place, not `:s`; the Tongue Seal jams `dd`, not `:g/pat/d`', () => {
    const shift = SHIFTS.find((c) => c.id === 'shift-case')!;
    const glyph = play(plan(craftChallenge(shift), { seal: SEALS.glyph }), `cw${shift.solution}`);
    expect(glyph.refused).toHaveLength(1);
    expect(glyph.rd.done).toBe(true);
    const glob = GLOBS[0];
    const tongue = play(plan(craftChallenge(glob), { seal: SEALS.tongue }), `jdd${glob.solution}`);
    expect(tongue.refused.length).toBeGreaterThanOrEqual(1);
    expect(tongue.rd.done).toBe(true);
  });
});

describe("the Foreman's seal", () => {
  const vim = (keys = '', text = 'one\ntwo\nthree') => {
    const v = new Vim({ text });
    v.feedKeys(keys);
    return v;
  };

  it('refuses every key that would start typing in Normal mode, with a count or register before it too', () => {
    const f = new Foreman();
    for (const k of ['i', 'a', 'I', 'A', 'o', 'O', 's', 'S', 'c', 'C', 'R']) expect(f.refuses(vim(), k), k).toBe(true);
    expect(f.refuses(vim('3'), 'i')).toBe(true);
    expect(f.refuses(vim('"a'), 'c')).toBe(true);
    expect(f.refuses(vim('g'), 'i')).toBe(true);
    expect(f.refuses(vim('g'), 'I')).toBe(true);
    for (const k of ['x', 'r', 'd', 'p', '.', '~', 'J', '<C-a>', 'u', 'v', 'V', '<C-v>', 'q', ':']) expect(f.refuses(vim(), k), k).toBe(false);
    // arguments stay free: `fa`, `ri`, `ma`, and typing inside a command line
    expect(f.refuses(vim('f'), 'a')).toBe(false);
    expect(f.refuses(vim('r'), 'i')).toBe(false);
    expect(f.refuses(vim(':norm '), 'A')).toBe(false);
  });

  it('in Visual mode refuses the keys that type over the selection, not `o` or a text object', () => {
    const f = new Foreman();
    for (const k of ['c', 's', 'I', 'A', 'C', 'S', 'R']) expect(f.refuses(vim('<C-v>j'), k), k).toBe(true);
    expect(f.refuses(vim('<C-v>j'), 'o')).toBe(false);
    expect(f.refuses(vim('v'), 'i')).toBe(false);
    expect(f.refuses(vim('vi'), 'w')).toBe(false);
  });

  it('lets `:normal` type, and refuses a macro played by hand that would', () => {
    const f = new Foreman();
    const v = vim('qqA;<Esc>q');
    expect(f.refuses(vim(':%norm A'), '<CR>')).toBe(false);
    v.feed('@');
    expect(f.refuses(v, 'q')).toBe(true);
    const w = vim('qqA;<Esc>q:%norm @q');
    expect(f.refuses(w, '<CR>')).toBe(false);
    // a macro that only edits is free to play
    const x = vim('qqxjq');
    x.feed('@');
    expect(f.refuses(x, 'q')).toBe(false);
  });

  it('a Foreman round refuses typing by hand and says why; the `:normal` route wins', () => {
    const c = NORMS.find((n) => n.id === 'norm-machines')!;
    const p = plan(craftChallenge(c), { type: 'seal', foreman: true });
    const byHand = play(p, `j${c.byHand.slice(1)}`);
    expect(byHand.refused[0]).toMatchObject({ msg: expect.stringMatching(/Foreman/) });
    expect(byHand.rd.done).toBe(false);
    const route = play(p, c.solution);
    expect(route.refused).toEqual([]);
    expect(route.rd.done).toBe(true);
    expect(FOREMAN_SEAL.keys.length).toBeGreaterThan(0);
  });
});

describe('Act III encounters', () => {
  const seq = (kind: BugKind) => [0, 1, 2, 3, 4, 5, 6, 7].map((n) => roundType(kind, false, n));

  it('each family deals its craft, a sealed round, its craft again and a ghost race, in turn', () => {
    for (const [kind, type] of FAMILY) expect(seq(kind)).toEqual([type, 'seal', type, 'ghost', type, 'seal', type, 'ghost']);
    for (const [kind] of FAMILY) expect(roundType(kind, true, 0)).toBe('boss');
  });

  it('crafts carry their budget and their file; every craft type has a lesson card', () => {
    for (const [kind, type, bank] of FAMILY) {
      const enc = new Encounter({ kind, warden: false, rules: plain, met: memoryMet() });
      const first = enc.next();
      expect(first.type).toBe(type);
      const c = bank.find((x) => x.id === first.ch.id)!;
      expect(first.budget).toBe(craftBudget(c));
      expect(first.file).toBe(c.file);
      expect(ENCOUNTER_CARDS[type]).toBeDefined();
    }
  });

  it('a first meeting teaches the family with its cards and a demo of another craft, untimed', () => {
    const enc = new Encounter({ kind: 'toad', warden: false, rules: medium, met: memoryMet() });
    const first = enc.next();
    expect(first.lesson.map((c) => c.id)).toEqual(['enemy:toad', 'enc:glob']);
    expect(first.timing).toBe('untimed');
    expect(first.demo!.text).not.toBe(first.ch.text);
  });

  it('ghost races are forged, so they are new every fight', () => {
    for (const [kind] of FAMILY) {
      const enc = new Encounter({ kind, warden: false, rules: plain, met: memoryMet(), r: () => 0.3 });
      const ghosts = Array.from({ length: 12 }, () => enc.next()).filter((p) => p.type === 'ghost');
      expect(ghosts).toHaveLength(3);
      for (const g of ghosts) expect(g.ch.id ?? '', kind).toMatch(/^forge/);
    }
  });

  it('once a family has dealt its whole bank, its sealed rounds are forged around the seal', () => {
    for (const [kind, , bank] of FAMILY) {
      const met = memoryMet();
      // earlier fights deal hand-written crafts and remember them
      const first = new Encounter({ kind, warden: false, rules: plain, met, r: () => 0.3 });
      for (let i = 0; i < 60 && !bank.every((c) => met.has(`craft:${c.id}`)); i++) {
        const p = first.next();
        if (p.type !== 'ghost') expect(bank.some((c) => c.id === p.ch.id), kind).toBe(true);
      }
      expect(bank.every((c) => met.has(`craft:${c.id}`)), kind).toBe(true);
      // a later fight's sealed rounds come from the forge, keep the seal, and its solution passes it
      const later = new Encounter({ kind, warden: false, rules: plain, met, r: () => 0.6 });
      later.next();
      const sealed = later.next();
      expect(sealed.type, kind).toBe('seal');
      if (kind === 'automaton') expect(sealed.foreman).toBe(true);
      else expect(sealed.seal).toBe(SEAL_OF[kind]);
      expect(sealed.ch.id ?? '', kind).toMatch(/^forge/);
      const { rd, refused } = play(sealed, sealed.ch.solution);
      expect(refused, kind).toEqual([]);
      expect(rd.done, kind).toBe(true);
      // its craft rounds stay hand-written: only they carry a budget the family's tool alone fits
      const craft = later.next();
      expect(bank.some((c) => c.id === craft.ch.id), kind).toBe(true);
    }
  });

  it('a Gauntlet deck turns crafts into duels; ghost races stay', () => {
    const deck = () => craftChallenge(WEBS[0]);
    const enc = new Encounter({ kind: 'spider', warden: false, rules: plain, met: memoryMet(), deck, lessons: false });
    expect([0, 1, 2, 3].map(() => enc.next().type)).toEqual(['duel', 'duel', 'duel', 'ghost']);
  });
});

describe('Act III wardens', () => {
  for (const [kind] of FAMILY) {
    const file = BOSS_FILES[kind]!;
    it(`the ${kind} warden's phases win with their solutions under the family's rules`, () => {
      const enc = new Encounter({ kind, warden: true, rules: plain, met: memoryMet() });
      // Old Burrow's phases are short (three ex commands each), so it has a third
      expect(file.phases).toHaveLength(kind === 'mole' ? 3 : 2);
      // only the last phase races the warden's ghost
      expect(file.phases.map((p) => !!p.ghost)).toEqual(file.phases.map((_, i) => i === file.phases.length - 1));
      for (let i = 0; i < file.phases.length; i++) {
        const p = enc.next();
        expect(p.phase).toBe(file.phases[i]);
        expect(!!p.foreman).toBe(kind === 'automaton');
        for (const keys of [p.ch.solution, ...(p.ch.best ? [p.ch.best] : [])]) {
          const { rd, refused } = play(p, keys);
          expect(refused, keys).toEqual([]);
          expect(rd.done).toBe(true);
        }
        expect(play(p, p.ch.solution).rd.verdict().crit).toBe(true);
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

describe('The Overwriter', () => {
  const file = THE_OVERWRITER;

  it('is the final boss: a boss file whether or not it is placed as a warden, in four phases of four wounds', () => {
    expect(BOSS_FILES.overwriter).toBe(file);
    expect(isBoss('overwriter', false)).toBe(true);
    expect(roundType('overwriter', false, 0)).toBe('boss');
    expect(file.phases).toHaveLength(4);
    expect(file.phases.map(woundTotal)).toEqual([4, 4, 4, 4]);
    const enc = new Encounter({ kind: 'overwriter', warden: false, rules: plain, met: memoryMet() });
    expect(enc.hpFor(1)).toBe(16);
  });

  it('every phase opens with words of its own; only the last races its ghost, which types its best line', () => {
    for (const p of file.phases) expect(p.intro?.title.length).toBeGreaterThan(0);
    expect(new Set(file.phases.map((p) => p.intro!.title)).size).toBe(4);
    expect(file.phases.map((p) => !!p.ghost)).toEqual([false, false, false, true]);
    const last = file.phases[3];
    expect(last.kind === 'edit' && last.best).toBeTruthy();
    const ch = phaseChallenge(last, file.id, 3);
    expect(bestKeys(ch)).toBe(last.kind === 'edit' ? last.best : '');
  });

  it('crosses every Act III skill, with one trick from Act I and one from Act II', () => {
    const all = file.phases.map((p) => p.solution).join(' ');
    for (const tool of [/<C-v>/, /:\d+m\d/, /:\d+,\d+d/, /:%s\//, /:g\//, /norm/, /\d@q/, /g&/]) expect(all).toMatch(tool);
    // Act I: a text object; Act II: a search, then the dot
    expect(all).toContain('ci"');
    expect(all).toMatch(/\/\w+<CR>cw\w+<Esc>n\.n\./);
    expect(familyOf('ci"Blink<Esc>')).toBe('a change with a text object');
  });

  it('each phase is winnable with its solution, a critical, with no refused key', () => {
    const enc = new Encounter({ kind: 'overwriter', warden: true, rules: plain, met: memoryMet() });
    for (let i = 0; i < file.phases.length; i++) {
      const p = enc.next();
      expect(p.phaseNo).toBe(i);
      expect(p.timing).toBe(i === 3 ? 'ghost' : 'clock');
      const { rd, refused, ev } = play(p, p.ch.solution);
      expect(refused).toEqual([]);
      expect(rd.done).toBe(true);
      expect(rd.open).toBe(0);
      expect(ev.filter((e) => e.t === 'wounds').reduce((a, e) => a + (e.t === 'wounds' ? e.scored : 0), 0)).toBe(4);
      expect(rd.verdict().crit).toBe(true);
    }
    expect(enc.exhausted).toBe(true);
  });
});

describe('hint families for Act III routes', () => {
  it('name the tool in words', () => {
    expect(familyOf('<C-v>5jI# <Esc>')).toBe('a Visual block (a count helps)');
    expect(familyOf(':2m.<CR>')).toBe('a line moved or copied by its number');
    expect(familyOf(':2,3t.<CR>')).toBe('a line moved or copied by its number');
    expect(familyOf(":'a,'bd<CR>")).toBe('an Ex command over a range of lines');
    expect(familyOf(':g/DEBUG/d<CR>')).toBe('a global command');
    expect(familyOf(':8,9&&<CR>')).toBe('the last substitute, repeated');
    expect(familyOf('g&')).toBe('the last substitute, repeated');
    expect(familyOf(':%norm A;<CR>')).toBe('an Ex command that replays Normal-mode keys');
  });
});
