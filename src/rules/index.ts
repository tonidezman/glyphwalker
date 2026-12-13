/**
 * Difficulty modes. Every tunable that differs between Easy, Medium, Hard and Hardcore lives here,
 * so battle, world, golf and arena code never branch on the mode name: they read `rules()`.
 *
 * Medium is the original tuning plus a few fixes (marked "Δ" in .plan/difficulty.json).
 */

export type Difficulty = 'easy' | 'medium' | 'hard' | 'hardcore';
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard', 'hardcore'];

export interface BattleRules {
  /** Clock seconds = clockBase + clockPerKey × par. `null` means "use the enemy's own numbers" (EnemyDef). */
  clockBase: number | null;
  clockPerKey: number | null;
  /** Reading time before the clock starts to run. */
  grace: number;
  /**
   * More reading time for every line of the buffer, up to `graceLineMax` seconds, so a long file tests keystrokes
   * rather than reading speed (see readingGrace in src/battle/encounters/judge.ts).
   */
  gracePerLine: number;
  graceLineMax: number;
  /** The clock waits for the player's first key. */
  clockOnFirstKey: boolean;
  /** Which par the clock and criticals are measured against: the teaching solution or the best known one. */
  critPar: 'teach' | 'best';
  /** Keys over that par that still count as a critical. */
  critSlack: number;
  /** A critical also requires a clean round: no undo, no bell, no restart. (Assisted rounds never critical.) */
  critClean: boolean;
  /**
   * Spare keys an echo's or a macro trial's key budget gives over its route (never so many that retyping fits, see
   * battle/encounters/decks.ts): Medium 4, Easy that and its critical allowance, Hard and Hardcore 2.
   */
  budgetSlack: number;
  /** Half-hearts lost on a timeout, from a normal bug and from a warden or the king. */
  timeoutDamage: number;
  timeoutDamageWarden: number;
  /** The first timeout in each fight costs nothing. */
  freeFirstTimeout: boolean;
  /** What the player is shown after a timeout. 'shape' = the keys with letters hidden, e.g. `c i _`. */
  timeoutReveals: 'solution' | 'shape' | 'none';
  /** After a timeout, deal a fresh challenge instead of retrying the same one. */
  timeoutNewChallenge: boolean;
  /** How many rungs of the hint ladder `:hint` may climb (0 = no hints), and the half-heart cost of each rung. */
  hintRungs: 0 | 1 | 2 | 3 | 4;
  hintCost: readonly number[];
  /** The rung the first `:hint` shows: 1 (the nudge in words) or 2 (the shape, as Hard's single paid hint is). */
  hintFrom: 1 | 2;
  /** `:e!`: free reset, reset that keeps the keys already spent, or refused. */
  restart: 'free' | 'keep-count' | 'sealed';
  /** Arrow keys in the editor: allowed, or refused with a bell. */
  arrows: 'allowed' | 'refused';
  /** Each bell (failed command) costs this much clock and this many half-hearts. */
  bellClock: number;
  bellHalfHearts: number;
  /** A third identical h/j/k/l in a row is refused (Hardcore's "no key spam" rule). 0 = off. */
  repeatLimit: number;
  /** Past `max(par + overBudgetPlus, overBudgetFactor × par)` keys the bug strikes at once. null = off. */
  overBudget: { plus: number; factor: number } | null;
  /** Past 2 × par keys a solve heals the enemy instead of hurting it. */
  overParHeals: boolean;
  enemyHpScale: number;
  /** A normal bug never has fewer HP than this, so a fight lasts long enough to practise in (Easy: three rounds). */
  enemyHpMin: number;
  /** HP a critical takes off a normal bug (a plain hit takes 1). Easy's criticals take 1, so fights keep their rounds. */
  critDamage: number;
  /** Half-hearts restored after a won fight. */
  healOnWin: number;
  /** Half-hearts `:q` costs, and whether wardens can be fled at all. */
  fleeCost: number;
  fleeWardens: boolean;
  /** Pauses (seconds) for the round intro and the hit animation. Keys typed meanwhile are queued. */
  introSeconds: number;
  hitSeconds: number;
  /** Diff colours in the panes (red = wrong, green = missing). */
  showDiff: boolean;
  /** The first meeting with a new enemy kind or encounter type is an untimed lesson with a ghost demo. */
  lessons: boolean;
  /** The goal pane fades this many seconds into a round (null = it stays). Hardcore: plan from memory. */
  goalFadeSeconds: number | null;
  /** A ghost rival's progress is visible during the round (otherwise only on the result). */
  ghostDuring: boolean;
  /**
   * The habit coach's tip after a solved round ("jjjj: try 4j"): after every over-par round, only when it saves
   * two keys or more, once on the result card (the fight's biggest saving), or never.
   */
  coach: 'over-par' | 'big' | 'summary' | 'off';
}

export interface WorldRules {
  /** Hearts a new adventure starts with. */
  startHearts: number;
  /** Half-hearts lost bumping into ember stones, liquid or mire. */
  hazardDamage: number;
  /** Losing a fight: retry at once, wake at the last shrine, wake at the map entry, or rewind the region. */
  defeat: 'retry' | 'shrine' | 'entry' | 'rewind';
  /** Seconds between roaming-bug steps (min, max) and how close (Manhattan tiles) they start to chase. 0 = never. */
  bugStep: readonly [number, number];
  bugChase: number;
  /** Visiting a finished shrine restores hearts: always, once per region visit, or never. */
  shrineHeal: 'always' | 'once' | 'never';
  /** Holding a movement key keeps walking. */
  heldKeyWalk: boolean;
  /** Show the rune bar and the position in the status line. */
  hud: boolean;
}

export interface GolfRules {
  /** The tee's name, shown on the card. */
  tee: 'Caddie' | 'Club' | 'Pro' | 'Iron';
  /** `:hint`: full ladder (nudge, then the solution), a nudge only, or nothing. */
  hints: 'ladder' | 'nudge' | 'none';
  /** Attempts per hole visit (null = unlimited). */
  attempts: number | null;
  /** A bell (failed command) counts as a stroke. */
  bellIsStroke: boolean;
  /** Show par before the hole is finished. */
  showPar: boolean;
  /** The medal a hole needs to count as cleared (for course unlocks and shrines). */
  clearWith: 'any' | 'silver' | 'gold' | 'ace';
}

export interface ArenaRules {
  /** Hearts at the start of an Arena run. */
  hearts: number;
  /** Half-hearts restored between waves. */
  healPerWave: number;
  /** Score multiplier (bests are kept per difficulty). */
  scoreScale: number;
}

export interface Rules {
  difficulty: Difficulty;
  battle: BattleRules;
  world: WorldRules;
  golf: GolfRules;
  arena: ArenaRules;
}

const MEDIUM: Rules = {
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
    lessons: true,
    goalFadeSeconds: null,
    ghostDuring: true,
    coach: 'big',
  },
  world: {
    startHearts: 3,
    hazardDamage: 1,
    defeat: 'shrine',
    bugStep: [0.75, 1.35],
    bugChase: 4,
    shrineHeal: 'always',
    heldKeyWalk: true,
    hud: true,
  },
  golf: { tee: 'Club', hints: 'ladder', attempts: null, bellIsStroke: false, showPar: true, clearWith: 'silver' },
  arena: { hearts: 4, healPerWave: 2, scoreScale: 1 },
};

const TABLE: Record<Difficulty, Rules> = {
  easy: {
    difficulty: 'easy',
    battle: {
      ...MEDIUM.battle,
      clockBase: 9,
      clockPerKey: 2.2,
      grace: 0,
      clockOnFirstKey: true,
      critSlack: 2,
      budgetSlack: 6,
      freeFirstTimeout: true,
      timeoutReveals: 'solution',
      hintCost: [0, 0, 0, 0],
      restart: 'free',
      arrows: 'allowed',
      enemyHpScale: 0.75,
      // three rounds at least, even when every one is a critical: a learner needs the repetition
      enemyHpMin: 3,
      critDamage: 1,
      fleeWardens: true,
      coach: 'over-par',
    },
    world: { ...MEDIUM.world, startHearts: 4, hazardDamage: 0, defeat: 'retry', bugStep: [1.1, 1.9], bugChase: 0 },
    golf: { ...MEDIUM.golf, tee: 'Caddie', clearWith: 'any' },
    arena: { hearts: 5, healPerWave: 2, scoreScale: 0.5 },
  },
  medium: MEDIUM,
  hard: {
    difficulty: 'hard',
    battle: {
      ...MEDIUM.battle,
      // halfway up the clock ladder: a Hard round gets about 0.57 of Medium's seconds per par key, and Hardcore
      // about 0.60 of Hard's (dealt rounds, median over every enemy and warden), so neither step is a cliff
      clockBase: 4,
      clockPerKey: 0.8,
      grace: 0,
      // a moment to read a long file: 0.15 s a line, at most 2 s (Medium's flat grace stays the kinder)
      gracePerLine: 0.15,
      graceLineMax: 2,
      critPar: 'best',
      critClean: true,
      budgetSlack: 2,
      timeoutDamage: 2,
      timeoutDamageWarden: 4,
      timeoutNewChallenge: true,
      // one paid hint, and it is worth paying for: the shape of the answer, not a nudge in words
      hintRungs: 2,
      hintCost: [1, 1],
      hintFrom: 2,
      bellClock: 0.5,
      overParHeals: true,
      enemyHpScale: 1.25,
      healOnWin: 1,
      fleeCost: 1,
      showDiff: true,
      coach: 'summary',
    },
    world: { ...MEDIUM.world, hazardDamage: 2, bugStep: [0.5, 0.9], bugChase: 6, shrineHeal: 'once', hud: false },
    golf: { ...MEDIUM.golf, tee: 'Pro', hints: 'none', clearWith: 'gold' },
    arena: { hearts: 4, healPerWave: 1, scoreScale: 1.5 },
  },
  hardcore: {
    difficulty: 'hardcore',
    battle: {
      ...MEDIUM.battle,
      clockBase: 3,
      clockPerKey: 0.45,
      grace: 0,
      gracePerLine: 0.1,
      graceLineMax: 1.5,
      critPar: 'best',
      critClean: true,
      budgetSlack: 2,
      timeoutDamage: 2,
      timeoutDamageWarden: 4,
      timeoutReveals: 'none',
      timeoutNewChallenge: true,
      hintRungs: 0,
      hintCost: [],
      restart: 'sealed',
      bellHalfHearts: 1,
      repeatLimit: 2,
      overBudget: { plus: 2, factor: 1.5 },
      overParHeals: true,
      enemyHpScale: 1.5,
      healOnWin: 0,
      fleeCost: 2,
      showDiff: false,
      lessons: false,
      goalFadeSeconds: 3,
      ghostDuring: false,
      coach: 'off',
    },
    world: {
      ...MEDIUM.world,
      hazardDamage: 2,
      defeat: 'rewind',
      bugStep: [0.35, 0.6],
      bugChase: 8,
      // a shrine cleared at gold (Iron tee: one attempt, bells count) rests the hero once per region visit, as on
      // Hard: a long region (the Tally wing deals 18-34 rounds, the Hamlet 5-7) then gets a second set of hearts,
      // but only for the player who earns it
      shrineHeal: 'once',
      hud: false,
    },
    golf: { tee: 'Iron', hints: 'none', attempts: 1, bellIsStroke: true, showPar: false, clearWith: 'gold' },
    arena: { hearts: 3, healPerWave: 0, scoreScale: 2.5 },
  },
};

export interface DifficultyInfo {
  name: string;
  tagline: string;
  /** Short bullet points for the picker. */
  points: string[];
}

export const DIFFICULTY_INFO: Record<Difficulty, DifficultyInfo> = {
  easy: {
    name: 'Easy',
    tagline: 'No pressure. Learn at your own pace.',
    points: ['Generous clocks that wait for your first key', 'Every hint is free', 'Losing a fight just restarts it'],
  },
  medium: {
    name: 'Medium',
    tagline: 'The intended way to play.',
    points: ['Fair clocks with a moment to read', 'Hints shown as shapes before answers', 'Lose a fight and wake at the last shrine'],
  },
  hard: {
    name: 'Hard',
    tagline: 'Quick hands, few hints.',
    points: ['Fast clocks, criticals judged against the best known solution', 'One hint per round, the shape of the answer, and it costs you', 'Bugs are quicker and chase further'],
  },
  hardcore: {
    name: 'Hardcore',
    tagline: 'For the best and brightest.',
    points: ['No hints, no :e!, every bell costs half a heart', 'Wander past your key budget and the bug strikes', 'Fall in battle and the region rewinds'],
  },
};

/* ---------- the current mode ---------- */

const KEY = 'glyphwalker.difficulty';

function readStored(): Difficulty {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return (DIFFICULTIES as readonly string[]).includes(v ?? '') ? (v as Difficulty) : 'medium';
  } catch {
    return 'medium';
  }
}

let current: Difficulty = readStored();

/** The mode in effect now (an adventure sets it from its save when continued). */
export function getDifficulty(): Difficulty {
  return current;
}

export function setDifficulty(d: Difficulty) {
  current = d;
  try {
    localStorage.setItem(KEY, d);
  } catch {
    /* playing without persistence is fine */
  }
}

/** The rule set for a mode (default: the current one). Treat the result as read-only. */
export function rules(d: Difficulty = current): Rules {
  return TABLE[d];
}

/* ---------- accessibility settings (independent of difficulty) ---------- */

/** How a held key repeats (timings in src/core/game.ts): never, after a long wait, after the system default, or quickly. */
export type KeyRepeat = 'off' | 'slow' | 'normal' | 'fast';
export const KEY_REPEATS: readonly KeyRepeat[] = ['off', 'slow', 'normal', 'fast'];

/** Colours: the standard palette, or one that never tells right from wrong by red against green alone. */
export type Palette = 'standard' | 'cb';
export const PALETTES: readonly Palette[] = ['standard', 'cb'];

export interface Settings {
  /** UI text scale in percent. */
  textScale: 100 | 125 | 150;
  /** Calm mode: no screen shake, fewer particles, no flashing. Until chosen, it follows prefers-reduced-motion. */
  calm: boolean;
  keyRepeat: KeyRepeat;
  palette: Palette;
}

const SETTINGS_KEY = 'glyphwalker.settings';

/** The system asks for less motion (the default for calm mode until the player sets it). */
function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Only what the player has chosen is stored, so a setting never chosen keeps following its default. */
let chosen: Partial<Settings> = {};
let settings: Settings = readSettings();

function readSettings(): Settings {
  let s: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(SETTINGS_KEY)) || '{}');
    if (parsed && typeof parsed === 'object') s = parsed as Record<string, unknown>;
  } catch {
    /* a damaged record starts over */
  }
  chosen = {};
  if (s.textScale === 100 || s.textScale === 125 || s.textScale === 150) chosen.textScale = s.textScale;
  if (typeof s.calm === 'boolean') chosen.calm = s.calm;
  if ((KEY_REPEATS as readonly unknown[]).includes(s.keyRepeat)) chosen.keyRepeat = s.keyRepeat as KeyRepeat;
  if ((PALETTES as readonly unknown[]).includes(s.palette)) chosen.palette = s.palette as Palette;
  return { textScale: 100, calm: prefersReducedMotion(), keyRepeat: 'fast', palette: 'standard', ...chosen };
}

export function getSettings(): Readonly<Settings> {
  return settings;
}

export function setSettings(patch: Partial<Settings>) {
  chosen = { ...chosen, ...patch };
  settings = { ...settings, ...patch };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(chosen));
  } catch {
    /* ignore */
  }
}

/** Read the settings again (from storage and the system's preferences): for tests, and a page that changed them. */
export function reloadSettings(): Readonly<Settings> {
  settings = readSettings();
  return settings;
}
