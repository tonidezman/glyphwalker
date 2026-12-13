/**
 * An Encounter deals the rounds of one fight. Each enemy has its own mix:
 *   slime: duels (reach) · beetle: duels, every third round sealed · wraith: duels and hydras ·
 *   golem: duels alternating with sealed rounds ·
 *   crab: duels under the tally rule · cricket: echoes alternating with dot duels · eel: trawls through long files ·
 *   wasp: macro trials alternating with review duels · owl: heists alternating with review duels ·
 *   spider, mole, shifter, toad, automaton (Act III): the family's craft (web, burrow, shift, glob, norm: a round
 *   whose key budget only the family's tool fits), with every fourth round from the second sealed by the family's
 *   seal (the automaton's Foreman seals Insert mode outside `:normal`) ·
 *   wardens: a boss file, its last phase a race against the warden's ghost (except the first warden's) ·
 *   King Klik and the Archivist: a boss file in three phases; the Overwriter, Act III's end, in four.
 * The wraith and every Act II and Act III family race a ghost every fourth round, and so does the Arena.
 * First meetings become lessons when the rules allow. With a custom deck (the Gauntlet) a fight is duels and
 * ghost duels dealt from that deck only; a warden still fights with its boss file.
 */
import { rng } from '../../core/util';
import { FAMILY_LEVEL, forgeChallenge, type ForgeRequest } from '../../forge';
import type { BattleRules } from '../../rules';
import { parseKeys } from '../../vim';
import type { BugKind } from '../../world/logic';
import { challengeDeck, FAMILY_OF, FORGE_LEVEL as TIER_LEVEL, KEYS_BASIC, runeMotions, shortestKeys, type Challenge } from '../challenges';
import { foremanAllows } from './act3/foreman';
import { woundStart, woundTotal } from './boss';
import { BOSS_FILES } from './bossfiles';
import { bankDeck, budgetSlack, CRAFT_BANKS, CRAFT_OF, craftBudget, craftChallenge, craftDeck, echoBudget, echoDeck, familyDeck, heistDeck, trialBudget, trialDeck } from './decks';
import { HYDRAS } from './hydras';
import { avoids } from './keyshape';
import { BOSS_REACH_CARD, GHOST_PHASE_CARD, unmetCards, type MetStore } from './lessons';
import { scaledHp } from './judge';
import { pressesSealed, SEALS } from './seals';
import type { BossFile, Craft, CraftType, DemoSpec, Echo, EncounterType, Hydra, Phase, RoundPlan, Seal, Trial } from './types';

export interface EncounterSetup {
  kind: BugKind;
  warden: boolean;
  arena?: boolean;
  rules: BattleRules;
  met: MetStore;
  r?: () => number;
  /** Deal every round from here (the Gauntlet): duels and ghost duels only, no hydras, echoes, trawls, trials or
   * heists. A warden still fights with its boss file. */
  deck?: () => Challenge;
  /** A seal over every round (BattleMods.deny): rounds are dealt to avoid its keys where possible, and refuse them. */
  ban?: Seal | null;
  /** Keys that do not count toward par (BattleMods.freeKeys). */
  free?: readonly string[];
  /** Mix a forged round of this level into every other duel (the Arena's later waves). */
  forgeLevel?: ForgeRequest['level'];
  /** The motions the hero has found (an adventure's runes): reach rounds, their demos and hints use only these. */
  knows?: (key: string) => boolean;
  /**
   * False turns first-meeting lessons off whatever the rules say: a scored fight (the Arena, a Gauntlet run) is
   * the same timed fight for every player, and what it never taught stays unmet for the adventure.
   */
  lessons?: boolean;
}

/** The seal each kind's sealed rounds carry. The automaton's is the Foreman's rule, not a set of keys (see act3/foreman.ts). */
export const SEAL_OF: Partial<Record<BugKind, Seal>> = {
  beetle: SEALS.sideways,
  golem: SEALS.stone,
  spider: SEALS.web,
  mole: SEALS.tunnel,
  shifter: SEALS.glyph,
  toad: SEALS.tongue,
};

/**
 * Forge levels are cumulative and match what each region teaches (see ForgeRequest.level), so a beetle never
 * deals a fix its region has not taught. The king has seen everything the world teaches: level 3. Each Act II
 * and Act III family is taught at the level that introduces it; the Overwriter has seen all of it.
 */
const FORGE_LEVEL: Partial<Record<BugKind, ForgeRequest['level']>> = {
  ...TIER_LEVEL,
  klik: 3,
  crab: FAMILY_LEVEL.counts,
  cricket: FAMILY_LEVEL.dot,
  eel: FAMILY_LEVEL.search,
  wasp: FAMILY_LEVEL.macro,
  owl: FAMILY_LEVEL.register,
  spider: FAMILY_LEVEL.selection,
  mole: FAMILY_LEVEL.ranges,
  shifter: FAMILY_LEVEL.substitution,
  toad: FAMILY_LEVEL.global,
  automaton: FAMILY_LEVEL.normal,
  overwriter: FAMILY_LEVEL.normal,
};

/** Final bosses fight with their boss file whether or not they are placed as wardens. */
export const isBoss = (kind: BugKind, warden: boolean) => warden || kind === 'klik' || kind === 'overwriter';

/** A challenge's solution can be typed under a seal on `sealed`: no key of it is refused (Space for l, d3w ... included). */
const clear = (ch: Challenge, sealed: readonly string[]) => avoids(ch.solution, sealed) && !pressesSealed(ch, ch.solution, sealed);

/** The kind of round an enemy deals as its n-th round (0-based). */
export function roundType(kind: BugKind, warden: boolean, n: number, arena = false): EncounterType {
  if (isBoss(kind, warden)) return 'boss';
  const ghost = n % 4 === 3;
  const craft = CRAFT_OF[kind];
  if (craft) return ghost ? 'ghost' : n % 4 === 1 ? 'seal' : craft;
  switch (kind) {
    case 'beetle':
      if (n % 3 === 2) return 'seal';
      break;
    case 'wraith':
      if (n % 3 === 1) return 'hydra';
      if (ghost) return 'ghost';
      break;
    case 'golem':
      if (n % 2 === 1) return 'seal';
      break;
    case 'crab':
      return ghost ? 'ghost' : 'duel';
    case 'cricket':
      return ghost ? 'ghost' : n % 2 === 0 ? 'echo' : 'duel';
    case 'eel':
      return ghost ? 'ghost' : 'trawl';
    case 'wasp':
      return ghost ? 'ghost' : n % 2 === 0 ? 'trial' : 'duel';
    case 'owl':
      return ghost ? 'ghost' : n % 2 === 0 ? 'heist' : 'duel';
  }
  if (arena && ghost) return 'ghost';
  return 'duel';
}

/** The motions a boss file's reach hint or demo walks with (the search adds counts, as a fluent player would). */
export const REACH_KEYS: readonly string[] = KEYS_BASIC;

export function demoOf(ch: Challenge, keys = ch.solution): DemoSpec {
  return {
    text: ch.text,
    cursor: ch.cursor,
    keys: parseKeys(keys),
    readonly: ch.kind === 'reach',
    target: ch.target,
    goals: ch.goal ? [ch.goal] : undefined,
  };
}

/**
 * The player watches a lesson's demo (Enter on its last card). A demo of the round's own solution makes the
 * round assisted from here on; a demo the player skips never does. Returns the demo to play, or null.
 */
export function watchDemo(plan: RoundPlan): DemoSpec | null {
  if (plan.demo && plan.demoAssists) plan.shown = true;
  return plan.demo;
}

/** A boss phase as a challenge: the file, its goal and its solution. */
export function phaseChallenge(p: Phase, file: string, no: number, skills?: string[]): Challenge {
  const extra = skills ? { skills } : {};
  return p.kind === 'edit'
    ? { kind: 'edit', prompt: p.prompt, text: p.text, cursor: p.cursor, target: p.target, solution: p.solution, best: p.best, id: `${file}#${no}`, ...extra }
    : { kind: 'reach', prompt: p.prompt, text: p.text, cursor: p.cursor, solution: p.solution, id: `${file}#${no}`, ...extra };
}

const hydraChallenge = (h: Hydra): Challenge => ({
  kind: 'edit',
  prompt: h.prompt,
  text: h.text,
  cursor: h.cursor,
  target: h.target,
  solution: h.solution,
  best: h.best,
  id: h.id,
  skills: ['.'],
});

/** Echoes and macro trials as challenges (their budgets travel in the round plan). */
const echoChallenge = (e: Echo): Challenge => ({ kind: 'edit', prompt: e.prompt, text: e.text, cursor: e.cursor, target: e.target, solution: e.solution, best: e.best, id: e.id, skills: ['.'] });
const trialChallenge = (t: Trial): Challenge => ({ kind: 'edit', prompt: t.prompt, text: t.text, cursor: t.cursor, target: t.target, solution: t.solution, best: t.best, id: t.id, skills: ['q', '@'] });

/** Draws from `next` until it differs from `not`: a lesson's demo never shows the very round it introduces. */
function unlike<T extends { id?: string; text: string }>(next: () => T, not: { id?: string; text: string }): T {
  let x = next();
  for (let i = 0; i < 8 && (x.id ?? x.text) === (not.id ?? not.text); i++) x = next();
  return x;
}

/** What the met store remembers once a craft has been dealt (see Encounter.bankMet). */
const craftMet = (c: Craft) => `craft:${c.id}`;

/** The editor title a challenge asks for (trawls name their files). */
const fileOf = (ch: Challenge): string | undefined => (ch as Challenge & { file?: string }).file;

/** Where one fight's rounds come from. */
interface Supply {
  duel: () => Challenge;
  echo: () => Echo;
  trial: () => Trial;
  heist: () => Challenge;
  hydra: () => Hydra;
  /** An Act III family's crafts (null for the other kinds). */
  craft: (() => Craft) | null;
}

function supply(kind: BugKind, warden: boolean, r: () => number, knows?: (key: string) => boolean): Supply {
  const craft = craftDeck(kind, r);
  return {
    // an Act III family's duels (its ghost races) are all forged, so they are new every fight: its hand-written
    // crafts are dealt by its craft and sealed rounds
    duel: craft ? challengeDeck(kind, warden, r, knows) : (familyDeck(kind, warden, r, knows) ?? challengeDeck(kind, warden, r, knows)),
    echo: echoDeck(r),
    trial: trialDeck(r),
    heist: heistDeck(r),
    hydra: bankDeck(HYDRAS, r),
    craft,
  };
}

/** Can a craft's solution be typed under the family's seal (the automaton's: the Foreman's rule) and the fight's ban? */
function craftClear(c: Craft, seal: Seal | null, ban: readonly string[]): boolean {
  const ch = craftChallenge(c);
  return seal ? clear(ch, [...seal.keys, ...ban]) : foremanAllows(c, c.solution) && clear(ch, ban);
}

export class Encounter {
  readonly boss: BossFile | null;
  /** Rounds dealt so far (for a boss file: phases). */
  private n = 0;
  /** Duels dealt so far (the Arena forges every other one). */
  private duels = 0;
  private readonly r: () => number;
  private readonly main: Supply;
  /** Demos draw from a supply of their own, so a seeded fight deals the same rounds with or without lessons. */
  private readonly demos: Supply;
  private readonly custom: boolean;

  constructor(private readonly s: EncounterSetup) {
    this.r = s.r ?? Math.random;
    this.custom = !!s.deck;
    const demoR = rng(Math.floor(this.r() * 2 ** 32));
    this.boss = isBoss(s.kind, s.warden) ? (BOSS_FILES[s.kind] ?? null) : null;
    this.main = supply(s.kind, s.warden, this.r, s.knows);
    if (s.deck) this.main.duel = s.deck;
    this.demos = supply(s.kind, s.warden, demoR, s.knows);
  }

  /** The enemy's starting HP: a boss file's wound count, otherwise its HP scaled by the rules. */
  hpFor(base: number): number {
    return this.boss ? this.boss.phases.reduce((a, p) => a + woundTotal(p), 0) : scaledHp(base, this.s.rules);
  }

  /** Wounds in the phases still to come after the current one. */
  woundsAfter(): number {
    return this.boss ? this.boss.phases.slice(this.n).reduce((a, p) => a + woundTotal(p), 0) : 0;
  }

  get phaseCount(): number {
    return this.boss?.phases.length ?? 0;
  }

  /** True once a boss file has dealt its last phase. */
  get exhausted(): boolean {
    return !!this.boss && this.n >= this.boss.phases.length;
  }

  /** The round type of the n-th round of this fight. */
  private typeOf(n: number): EncounterType {
    const { kind, warden, arena } = this.s;
    const type = roundType(kind, warden, n, arena);
    if (type === 'boss') return this.boss ? 'boss' : 'duel';
    if (!this.custom || type === 'ghost') return type;
    return 'duel';
  }

  next(): RoundPlan {
    const { kind, rules, met } = this.s;
    const n = this.n++;
    const type = this.typeOf(n);
    const teaching = rules.lessons && this.s.lessons !== false;
    const lesson = teaching ? unmetCards(met, kind, type, n === 0) : [];
    for (const c of lesson) met.add(c.id);
    const teach = lesson.length > 0;
    const plan = this.deal(type, n, teach);
    if (teach) plan.timing = 'untimed';
    // a file of weak points is struck, not repaired: its boss card says so
    plan.lesson = plan.phase?.kind === 'reach' ? lesson.map((c) => (c.id === BOSS_REACH_CARD.id ? BOSS_REACH_CARD : c)) : lesson;
    // a warden's first ghost race gets a card of its own, and stays a race (no demo, no untimed round)
    if (type === 'boss' && plan.timing === 'ghost' && teaching && !met.has(GHOST_PHASE_CARD.id)) {
      met.add(GHOST_PHASE_CARD.id);
      plan.lesson = [...plan.lesson, GHOST_PHASE_CARD];
    }
    if (kind === 'crab') plan.tally = true;
    if (kind === 'owl' && type === 'boss') plan.heist = true;
    // The Foreman's own file is worked under its seal: only `:normal` may type
    if (kind === 'automaton' && type === 'boss') plan.foreman = true;
    plan.ban = this.s.ban ?? null;
    if (this.s.free?.length) plan.free = this.s.free;
    return plan;
  }

  private base(type: EncounterType, ch: Challenge): RoundPlan {
    const plan: RoundPlan = { type, ch, timing: type === 'ghost' ? 'ghost' : 'clock', seal: null, hydra: null, phase: null, phaseNo: 0, phases: 0, lesson: [], demo: null, shown: false };
    const file = fileOf(ch);
    if (file) plan.file = file;
    return plan;
  }

  private deal(type: EncounterType, n: number, teach: boolean): RoundPlan {
    switch (type) {
      case 'boss':
        return this.dealPhase(n, teach);
      case 'hydra': {
        const h = this.main.hydra();
        const plan = this.base('hydra', hydraChallenge(h));
        plan.hydra = h;
        if (teach) plan.demo = demoOf(hydraChallenge(unlike(this.demos.hydra, h)));
        return plan;
      }
      case 'web':
      case 'burrow':
      case 'shift':
      case 'glob':
      case 'norm':
        return this.dealCraft(type, teach);
      case 'seal': {
        if (this.main.craft) return this.dealCraftSeal(teach);
        const seal = SEAL_OF[this.s.kind] ?? SEALS.stone;
        const ch = this.draw(seal.keys);
        if (!ch) return this.base('duel', this.draw()!);
        const plan = this.base('seal', ch);
        plan.seal = seal;
        if (teach) plan.demo = demoOf(this.demoDraw(ch, seal.keys) ?? ch);
        return plan;
      }
      case 'echo': {
        const e = this.main.echo();
        const plan = this.base('echo', echoChallenge(e));
        plan.budget = echoBudget(e, budgetSlack(this.s.rules));
        plan.file = 'echo.txt';
        if (teach) plan.demo = demoOf(echoChallenge(unlike(this.demos.echo, e)));
        return plan;
      }
      case 'trial': {
        const t = this.main.trial();
        const plan = this.base('trial', trialChallenge(t));
        plan.budget = trialBudget(t, budgetSlack(this.s.rules));
        plan.file = 'swarm.txt';
        if (teach) plan.demo = demoOf(trialChallenge(unlike(this.demos.trial, t)));
        return plan;
      }
      case 'heist': {
        const h = this.main.heist();
        const plan = this.base('heist', h);
        plan.heist = true;
        plan.file = 'vault.txt';
        if (teach) plan.demo = demoOf(unlike(this.demos.heist, h));
        return plan;
      }
      default: {
        const plan = this.base(type, this.draw()!);
        if (teach) plan.demo = demoOf(this.demoDraw(plan.ch) ?? plan.ch);
        return plan;
      }
    }
  }

  /** A craft dealt: remembered (in the met store), so later fights know the bank has been seen. */
  private seen(c: Craft): Craft {
    this.s.met.add(craftMet(c));
    return c;
  }

  /** Every hand-written craft of this family has been dealt before, in this fight or an earlier one. */
  private bankMet(): boolean {
    const bank = CRAFT_BANKS[this.s.kind];
    return !!bank && bank.every((c) => this.s.met.has(craftMet(c)));
  }

  /** An Act III craft: its family's tool fits the key budget, doing it by hand strikes. */
  private dealCraft(type: CraftType, teach: boolean): RoundPlan {
    const c = this.seen(this.main.craft!());
    // the challenge names the craft's file, so the plan carries it to the editor title
    const plan = this.base(type, craftChallenge(c));
    plan.budget = craftBudget(c);
    if (teach) plan.demo = demoOf(craftChallenge(unlike(this.demos.craft!, c)));
    return plan;
  }

  /**
   * An Act III sealed round, on the clock (no budget): a craft from the family's bank whose solution the seal
   * allows, or once the whole bank has been met, a round the forge builds around the seal. The automaton's seal is
   * the Foreman's rule, so its round says `foreman` instead of carrying a seal.
   */
  private dealCraftSeal(teach: boolean): RoundPlan {
    const seal = SEAL_OF[this.s.kind] ?? null;
    const ban = this.s.ban?.keys ?? [];
    const pick = (next: () => Craft, not?: Craft): Craft | null => {
      for (let i = 0; i < 16; i++) {
        const c = next();
        if (c !== not && craftClear(c, seal, ban)) return c;
      }
      return null;
    };
    const forged = this.bankMet() ? this.forgedSeal(seal, ban) : null;
    const c = forged ? null : pick(this.main.craft!);
    if (!forged && !c) return this.base('duel', this.draw()!);
    const ch: Challenge = forged ?? craftChallenge(this.seen(c!));
    // the ghost and Hard's par type the best line: under the Foreman it has to keep his rule too
    if (!seal && ch.best && !foremanAllows(ch, ch.best)) delete ch.best;
    const plan = this.base('seal', ch);
    if (seal) plan.seal = seal;
    else plan.foreman = true;
    if (teach) {
      const d = pick(this.demos.craft!, c ?? undefined);
      if (d) plan.demo = demoOf(craftChallenge(d));
    }
    return plan;
  }

  /**
   * A forged round for a sealed Act III round: built around the family's seal (and the fight's ban), or for the
   * automaton one whose solution keeps the Foreman's rule. Null when the forge has nothing that fits.
   */
  private forgedSeal(seal: Seal | null, ban: readonly string[]): Challenge | null {
    if (seal) {
      const ch = this.draw(seal.keys);
      return ch && clear(ch, [...seal.keys, ...ban]) ? { ...ch } : null;
    }
    for (let i = 0; i < 12; i++) {
      const ch = this.main.duel();
      if (foremanAllows(ch, ch.solution) && clear(ch, ban)) return { ...ch };
    }
    return null;
  }

  private dealPhase(n: number, teach: boolean): RoundPlan {
    const file = this.boss!;
    const p = file.phases[Math.min(n, file.phases.length - 1)];
    const plan = this.base('boss', phaseChallenge(p, file.id, n, file.skills));
    plan.phase = p;
    plan.phaseNo = n;
    plan.phases = file.phases.length;
    if (p.ghost) plan.timing = 'ghost';
    if (teach) {
      // the demo shows how one wound closes, on this very file: watching it makes the phase assisted, while
      // skipping it (Esc on the card) leaves the phase eligible for a critical
      plan.demoAssists = true;
      if (p.kind === 'edit') {
        const w = p.wounds[0];
        plan.demo = { text: p.text, cursor: woundStart(p, w), keys: parseKeys(w.fix), readonly: false, target: p.target };
      } else {
        const leg = shortestKeys(p.text, p.cursor, p.points[0], REACH_KEYS, 9) ?? p.solution;
        plan.demo = { text: p.text, cursor: p.cursor, keys: parseKeys(leg), readonly: true, goals: p.points };
      }
    }
    return plan;
  }

  /** The level forged rounds are made at: the Arena's override, else what the enemy's region has taught. */
  private get level(): ForgeRequest['level'] {
    return this.s.forgeLevel ?? FORGE_LEVEL[this.s.kind];
  }

  /** The next duel: the Arena's later waves forge every other one at their level. */
  private duel(): Challenge {
    const lv = this.s.forgeLevel;
    if (lv && ++this.duels % 2 === 0) {
      const forged = forgeChallenge({ seed: Math.floor(this.r() * 2 ** 31), level: lv });
      if (forged) return forged;
    }
    return this.main.duel();
  }

  /**
   * A challenge for a duel, ghost or sealed round. Open rounds come from the enemy's deck. A sealed round
   * (`seal`) asks the forge first, since only it can build around the sealed keys, then searches the deck
   * for a challenge whose solution never starts a command with those keys; null when nothing avoids them.
   * The fight's ban (BattleMods.deny) is avoided where the deck allows, but never leaves a round undealt.
   * A custom deck (the Gauntlet's frozen pool) is never forged around: it already deals only rounds that avoid
   * the ban, so the fight stays the same for everyone.
   */
  private draw(seal: readonly string[] = []): Challenge | null {
    const all = [...seal, ...(this.s.ban?.keys ?? [])];
    const level = this.level;
    if (level && all.length && !this.custom) {
      // an Act II family keeps its own skill under a seal when the forge can build one around it
      const family = FAMILY_OF[this.s.kind];
      for (const families of family ? [[family], undefined] : [undefined]) {
        // the teaching line keeps to the motions the road has taught (no `0` or `$` before the Line Dash)
        const motions = runeMotions(this.s.knows, families?.[0] === 'search');
        const forged = forgeChallenge({ seed: Math.floor(this.r() * 2 ** 31), level, deny: all, ...(families ? { families } : {}), ...(motions ? { motions } : {}) });
        if (forged && clear(forged, all)) return forged;
      }
    }
    let fallback: Challenge | null = null;
    for (let i = 0; i < 24; i++) {
      const ch = this.duel();
      if (clear(ch, all)) return ch;
      if (!fallback && clear(ch, seal)) fallback = ch;
    }
    return fallback ?? (seal.length ? null : this.duel());
  }

  /** A demo's challenge from the demo supply: not the round's own, and clear of the seal. Null when none fits. */
  private demoDraw(round: Challenge, seal: readonly string[] = []): Challenge | null {
    for (let i = 0; i < 24; i++) {
      const ch = this.demos.duel();
      if (ch.text !== round.text && clear(ch, seal)) return ch;
    }
    return null;
  }
}
