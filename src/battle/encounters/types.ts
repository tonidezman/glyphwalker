import type { Pos } from '../../vim';
import type { Challenge } from '../challenges';

/**
 * How a round is dealt, won and lost. Act II adds: echo (one change, then dots, under a key budget),
 * trawl (a long file searched with `/` `n` `*`), trial (a macro under a key budget) and heist (named registers).
 * Act III adds one budgeted round per family (see CraftType).
 */
export type EncounterType = 'duel' | 'hydra' | 'ghost' | 'boss' | 'seal' | 'echo' | 'trawl' | 'trial' | 'heist' | CraftType;

/**
 * Act III's budgeted rounds, one per family: web (a Visual selection), burrow (line ranges, `:m` and `:t`),
 * shift (`:s`), glob (`:g`) and norm (`:normal` and macros run over lines).
 */
export type CraftType = 'web' | 'burrow' | 'shift' | 'glob' | 'norm';

/** What runs out: the clock, a ghost rival typing the best solution, or nothing (lessons). */
export type Timing = 'clock' | 'ghost' | 'untimed';

/**
 * Keys an enemy jams. They are refused where they start a command, with every key, two-key command, count, `:` command
 * or macro that does their job (see seals.ts), never as typed text or arguments.
 */
export interface Seal {
  id: string;
  name: string;
  keys: readonly string[];
}

/** A ghost demo: keys typed into a scratch copy of a buffer, then the real buffer comes back. */
export interface DemoSpec {
  text: string;
  cursor: Pos;
  keys: string[];
  readonly: boolean;
  target?: string;
  goals?: Pos[];
}

/** An intro card for the first meeting with an enemy kind or encounter type (at most 45 words; `keys` in backticks). */
export interface LessonCard {
  id: string;
  title: string;
  body: string;
}

/** One fault repeated down a file; only a repeated fix fits the key budget. */
export interface Hydra {
  id: string;
  prompt: string;
  text: string;
  target: string;
  cursor: Pos;
  /** A smart solution (the dot, a macro, :s or :norm): par and the budget come from it. */
  solution: string;
  /** The shortest known solution. */
  best: string;
  /** The same fix typed again on every line: verified to blow the budget. */
  lineByLine: string;
}

/** One separate fault in a boss file. */
export interface Wound {
  /** What is wrong, for hints ("a doubled letter"). */
  name: string;
  /** A line of the phase's start text (unique) where `fix` begins, cursor at its first column. */
  at: string;
  /** Keys that close this wound and no other, typed from the start of `at`. */
  fix: string;
  /** Consecutive lines that are present exactly when the wound is closed. */
  heal: string[];
}

/** What a boss says as one of its phases opens (the scene shows it in place of the plain "Phase 2 of 3"). */
export interface PhaseIntro {
  title: string;
  line: string;
}

export interface EditPhase {
  kind: 'edit';
  prompt: string;
  intro?: PhaseIntro;
  text: string;
  target: string;
  cursor: Pos;
  wounds: Wound[];
  /** Closes every wound in one go from `cursor`. */
  solution: string;
  best?: string;
  /** The phase is a race against a ghost typing `best ?? solution` instead of a clock. */
  ghost?: boolean;
}

/** A read-only file with weak points to strike; each point is a wound. */
export interface ReachPhase {
  kind: 'reach';
  prompt: string;
  intro?: PhaseIntro;
  text: string;
  cursor: Pos;
  points: Pos[];
  /** Visits every point from `cursor`. */
  solution: string;
  ghost?: boolean;
}

export type Phase = EditPhase | ReachPhase;

export interface BossFile {
  id: string;
  /** The editor title, e.g. "notice-board.txt". */
  file: string;
  phases: Phase[];
  /** Skill tags the file drills (for the mastery records). */
  skills?: string[];
}

/** The same change needed in several places: one typed change plus dots fits the budget, retyping does not. */
export interface Echo {
  id: string;
  prompt: string;
  text: string;
  target: string;
  cursor: Pos;
  /** One typed change, then motions and `.`: par and the budget come from it. */
  solution: string;
  best?: string;
  /** The change typed out again in every place: verified to blow the budget. */
  retyped: string;
}

/** Many similar lines needing the same multi-step edit: a recorded macro fits the budget, line by line does not. */
export interface Trial {
  id: string;
  prompt: string;
  text: string;
  target: string;
  cursor: Pos;
  /** Record once, replay with a count. */
  solution: string;
  /** Record once, then `@q` and `@@` for the rest: the longest macro route, which the budget still allows. */
  relay: string;
  best?: string;
  /** The same edit typed on every line: verified to blow the budget. */
  lineByLine: string;
}

/**
 * An Act III round: the family's tool (a block, a range, a `:s`, a `:g`, a `:normal`) fits the key budget, the
 * same repair made by hand does not.
 */
export interface Craft {
  id: string;
  prompt: string;
  text: string;
  target: string;
  cursor: Pos;
  /** The family's route: par and the budget come from it. */
  solution: string;
  /** The shortest known solution. */
  best?: string;
  /** The same repair by hand (line by line, or walking there with counted `j` and `k`): verified to blow the budget. */
  byHand: string;
  /** Smart routes from earlier acts (the dot, a macro) that are verified to blow the budget too. */
  rivals?: readonly string[];
  /** Skill tags for the mastery records. */
  skills: string[];
  /** The editor title. */
  file: string;
}

/** One round as dealt by an encounter. */
export interface RoundPlan {
  type: EncounterType;
  /** The buffer, its goal and its solutions (for a boss phase: the phase file). */
  ch: Challenge;
  timing: Timing;
  seal: Seal | null;
  hydra: Hydra | null;
  phase: Phase | null;
  /** 0-based phase number and the phase count, for boss files. */
  phaseNo: number;
  phases: number;
  /** Intro cards shown before the round (first meetings), then `demo` plays unless the player skips it. */
  lesson: LessonCard[];
  demo: DemoSpec | null;
  /** The demo shows part of this very round's solution (a boss file's first wound): watching it assists the round. */
  demoAssists?: boolean;
  /** The player watched a demo of this very round's solution, so the round starts assisted (see `watchDemo`). */
  shown: boolean;
  /** Tally Crab: the same command a third time in a row is refused (use a count). */
  tally?: boolean;
  /** Cipher Owl: the unnamed register is snatched, so `p` and `P` need a named register. */
  heist?: boolean;
  /** Norm Automaton: Insert mode is refused outside `:normal` (see act3/foreman.ts). */
  foreman?: boolean;
  /** Echoes, macro trials and Act III's crafts: past this many keys the bug strikes. */
  budget?: number;
  /** Keys from the fight's mods that are refused like a seal's (BattleMods.deny). */
  ban?: Seal | null;
  /** Keys that do not count toward par (BattleMods.freeKeys). */
  free?: readonly string[];
  /** The editor title for this round's buffer. */
  file?: string;
}
