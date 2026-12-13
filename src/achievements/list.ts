/**
 * Every achievement: its badge, name, description and how it is earned, as a test over the derived facts.
 * A test answers true/false, or [have, need] for one that counts toward a number (earned at have >= need),
 * which the Profile shows as progress. All of them read existing stores only.
 */
import { DIFFICULTIES, DIFFICULTY_INFO, type Difficulty } from '../rules';
import { familyOf } from '../learn/placement';
import { SKILLS } from '../learn/skills';
import { UNDERTEXT, UNDERTEXT_SKILLS } from '../learn/undertext';
import type { BugKind } from '../world/logic';
import { beltEarned, UNDERTEXT_HOLES, type Facts } from './facts';

export type Group = 'adventure' | 'undertext' | 'record' | 'arena' | 'golf' | 'daily' | 'gauntlet' | 'mastery';

export const GROUPS: readonly { id: Group; name: string }[] = [
  { id: 'adventure', name: 'Adventure' },
  { id: 'undertext', name: 'Undertext' },
  { id: 'record', name: 'Record' },
  { id: 'arena', name: 'Arena' },
  { id: 'golf', name: 'Golf' },
  { id: 'daily', name: 'Daily Kata' },
  { id: 'gauntlet', name: 'Gauntlet' },
  { id: 'mastery', name: 'Mastery' },
];

/** 1 bronze, 2 silver, 3 gold, 4 rune (the rarest). */
export type Tier = 1 | 2 | 3 | 4;

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  /** A few keys shown on the badge's keycap. */
  glyph: string;
  tier: Tier;
  group: Group;
  /** A colour for the badge instead of its tier's (the belts wear theirs). */
  color?: string;
  test(f: Facts): boolean | [number, number];
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const atLeast = (d: Difficulty | undefined, min: Difficulty) => d !== undefined && DIFFICULTIES.indexOf(d) >= DIFFICULTIES.indexOf(min);
const flag = (f: Facts, name: string) => !!f.s.save?.flags.includes(name);
const stages = (f: Facts) => SKILLS.map((s) => f.s.ledger.skills[s.id]?.stage ?? 0);
const bestArena = (f: Facts) => Math.max(0, ...Object.values(f.s.arena).map((n) => n ?? 0));
const aces = (f: Facts) => sum(f.courses.map((c) => c.medals.ace));
/** Skills of belts 1..n practised, of all skills in them. */
const beltsUpTo = (f: Facts, n: number): [number, number] => {
  const belts = f.belts.filter((b) => b.n <= n);
  return [sum(belts.map((b) => b.atLeast[2])), sum(belts.map((b) => b.skills))];
};

function def(group: Group, tier: Tier, id: string, name: string, glyph: string, description: string, test: AchievementDef['test'], color?: string): AchievementDef {
  return { id, name, description, glyph, tier, group, test, ...(color ? { color } : {}) };
}

/* ---------- the Undertext ---------- */

/** For each Undertext family: its warden, and the badges (name, glyph) for clearing its regions and for felling the warden. */
const UNDER_BADGES: Readonly<Record<string, { warden: string; lair: [string, string]; fall: [string, string] }>> = {
  spider: { warden: 'The Weaver', lair: ['Unspun', '^V'], fall: ['Cut Threads', 'gv'] },
  mole: { warden: 'Old Burrow', lair: ['Filled Burrows', ':3,7'], fall: ['Daylight', ':m0'] },
  shifter: { warden: 'The Changeling', lair: ['Plain Speech', ':s'], fall: ['True Face', '\\1'] },
  toad: { warden: 'Great Glob', lair: ['Still Pond', ':g'], fall: ['Drained', ':v'] },
  automaton: { warden: 'The Foreman', lair: ['Quiet Works', ':nor'], fall: ["Shift's End", '@q'] },
};
/** Act III's five families in the order the Undertext teaches them, with their badges. */
const UNDER = UNDERTEXT.map((r) => ({ ...r, ...UNDER_BADGES[r.kind] }));

/** Every bug of the regions a family lives in: [beaten, all]. */
function lair(f: Facts, kind: BugKind): [number, number] {
  const rs = f.regions.filter((r) => r.foes.some((x) => x.kind === kind));
  return [sum(rs.map((r) => r.beaten)), sum(rs.map((r) => r.bugs))];
}
const wardenDown = (f: Facts, kind: BugKind) => f.regions.some((r) => r.foes.some((x) => x.kind === kind && x.warden && x.beaten));
const below = (f: Facts) => f.regions.filter((r) => r.act === 3);
/** Undertext skills at `stage` or above, of all of them. */
const underStage = (f: Facts, stage: number): [number, number] => [UNDERTEXT_SKILLS.filter((id) => (f.s.ledger.skills[id]?.stage ?? 0) >= stage).length, UNDERTEXT_SKILLS.length];

const OVERWRITER_BADGES: Record<Difficulty, [Tier, string, string]> = {
  easy: [2, 'Gentle Revision', ':up'],
  medium: [3, 'Fair Copy', ':w'],
  hard: [3, 'Hard Copy', ':x'],
  hardcore: [4, 'Written in Stone', ':wq!'],
};

const UNDERTEXT_ACHIEVEMENTS: readonly AchievementDef[] = [
  def('undertext', 1, 'ut-stairs', 'The Stairs Down', 'gj', 'Take the stairs under the Scriptorium into the Undertext.', (f) => below(f).some((r) => r.reached)),
  ...UNDER.map((u) => def('undertext', 2, `ut-${u.kind}s`, u.lair[0], u.lair[1], `Beat every bug in the regions of the ${u.foes}.`, (f) => lair(f, u.kind))),
  ...UNDER.map((u) => def('undertext', 2, `warden-${u.kind}`, u.fall[0], u.fall[1], `Defeat ${u.warden.replace(/^The /, 'the ')}, warden of the ${u.foes}.`, (f) => wardenDown(f, u.kind))),
  def('undertext', 3, 'ut-wardens', 'Under Seal', '5', 'Defeat all five wardens of the Undertext.', (f) => [UNDER.filter((u) => wardenDown(f, u.kind)).length, UNDER.length]),
  def('undertext', 3, 'ut-warden-hard', 'Deep Lesson', '!!', 'Defeat a warden of the Undertext on Hard or Hardcore.', (f) => atLeast(f.s.save?.difficulty, 'hard') && UNDER.some((u) => wardenDown(f, u.kind))),
  def('undertext', 3, 'ut-sweep', 'Swept Beneath', 'dG', 'Beat every bug in the Undertext.', (f) => [sum(below(f).map((r) => r.beaten)), sum(below(f).map((r) => r.bugs))]),
  def('undertext', 3, 'overwriter', 'The Last Word', 'u', 'Defeat the Overwriter before it writes over the world.', (f) => f.story === 4),
  ...DIFFICULTIES.map((d) => {
    const [tier, name, glyph] = OVERWRITER_BADGES[d];
    return def('undertext', tier, `overwriter-${d}`, name, glyph, `Defeat the Overwriter on ${DIFFICULTY_INFO[d].name}.`, (f) => f.story === 4 && f.s.save?.difficulty === d);
  }),
  def('undertext', 1, 'ut-script', 'Lectern Hand', ':', "Solve a script room: edit the room's own text until it lets you through.", (f) => f.scripts.solved > 0),
  def('undertext', 2, 'ut-script-par', 'Word Perfect', '<=', 'Solve a script room at or under its par.', (f) => f.scripts.par > 0),
  def('undertext', 2, 'ut-script-clean', 'No Second Draft', '!u', 'Solve a script room without undoing anything.', (f) => f.scripts.clean > 0),
  def('undertext', 3, 'ut-scripts-par', 'Scriptwright', ':so', 'Solve every script room at or under its par.', (f) => [f.scripts.par, f.scripts.rooms]),
  def('undertext', 2, 'ut-shrines', 'Deep Strokes', 'ut', 'Finish the golf hole of every Undertext shrine.', (f) => [f.shrines.played, UNDERTEXT_HOLES.length]),
  def('undertext', 3, 'ut-shrines-gold', 'Gilded Depths', 'Au!', 'Win gold or better at every Undertext shrine.', (f) => [f.shrines.gold, UNDERTEXT_HOLES.length]),
];

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  // ---------- the adventure ----------
  def('adventure', 1, 'first-squash', 'First Squash', 'x', 'Win your first battle.', (f) => (f.s.save?.bugs.length ?? 0) > 0),
  def('adventure', 1, 'first-crit', 'Clean Cut', '*', 'Land your first critical hit: a repair at or under par.', (f) => f.life.crits > 0),
  def('adventure', 1, 'warden', "Warden's Bane", 'dd', 'Beat a warden.', (f) => f.regions.some((r) => r.wardensBeaten > 0)),
  def('adventure', 3, 'warden-hard', 'Hard Lesson', '!', 'Beat a warden on Hard or Hardcore.', (f) => atLeast(f.s.save?.difficulty, 'hard') && f.regions.some((r) => r.wardensBeaten > 0)),
  def('adventure', 2, 'king', 'The Crown Rolls', ':wq', 'Defeat King Klik.', (f) => flag(f, 'act2')),
  def('adventure', 3, 'archivist', 'Last Page Turned', '"', 'Defeat the Archivist and close the Scriptorium.', (f) => flag(f, 'act2:done')),
  def('adventure', 4, 'king-hardcore', 'Iron Cursor', 'ZZ', 'Defeat King Klik on Hardcore.', (f) => f.s.save?.difficulty === 'hardcore' && flag(f, 'act2')),
  def('adventure', 1, 'secret', 'Hidden Hinge', '?', 'Open a chest hidden behind a rune.', (f) => f.regions.some((r) => r.secretsFound > 0)),
  def('adventure', 2, 'region-secrets', 'Every Nook', '%', 'Open every hidden chest in one region.', (f) => f.regions.some((r) => r.secrets > 0 && r.secretsFound === r.secrets)),
  def('adventure', 4, 'all-secrets', 'Nothing Left Hidden', ':g', 'Open every hidden chest in the land.', (f) => [sum(f.regions.map((r) => r.secretsFound)), sum(f.regions.map((r) => r.secrets))]),
  def('adventure', 2, 'hearts', 'Stout Heart', '+', 'Find three heart chests.', (f) => [sum(f.regions.map((r) => r.heartsFound)), 3]),
  def('adventure', 2, 'pest-control', 'Pest Control', 'dG', 'Beat every bug in one region.', (f) => f.regions.some((r) => r.bugs > 0 && r.beaten === r.bugs)),
  def('adventure', 4, 'all-wardens', 'Seal Breaker', ':q!', 'Beat every warden of every act.', (f) => [sum(f.regions.map((r) => r.wardensBeaten)), sum(f.regions.map((r) => r.wardens))]),
  def('adventure', 3, 'grimoire', 'Well Read', ':h', 'Learn every page of the grimoire.', (f) => f.pages),

  ...UNDERTEXT_ACHIEVEMENTS,

  // ---------- the lifetime record ----------
  def('record', 2, 'crits-50', 'Fifty Cuts', '**', 'Land 50 critical hits on your adventures.', (f) => [f.life.crits, 50]),
  def('record', 1, 'battles-25', 'Bug Hunter', 'gg', 'Fight 25 battles on your adventures.', (f) => [f.life.battles, 25]),
  def('record', 1, 'keys-1k', 'Warm Hands', 'i', 'Press 1,000 keys.', (f) => [f.life.keys, 1000]),
  def('record', 3, 'keys-25k', 'Worn Keycaps', '.', 'Press 25,000 keys.', (f) => [f.life.keys, 25000]),
  def('record', 2, 'solved-100', 'Century', '100', 'Solve 100 rounds in any mode.', (f) => [f.life.solved, 100]),
  def('record', 4, 'solved-1000', 'A Thousand Repairs', '1k', 'Solve 1,000 rounds in any mode.', (f) => [f.life.solved, 1000]),
  def('record', 2, 'clean-run', 'Unbroken', 'n.', 'Solve ten rounds in a row cleanly: no help, at or under par.', (f) => [f.life.bestRun, 10]),
  def('record', 3, 'sharp-25', 'Shortest Path', '^', 'Match the best known solution 25 times.', (f) => [f.life.sharp, 25]),
  def('record', 2, 'quickdraw', 'Quickdraw', 'f', 'Solve a round of four keys or more cleanly in under two seconds.', (f) => f.life.fastest > 0 && f.life.fastest <= 2000),
  def('record', 2, 'all-modes', 'Well Rounded', '6', 'Play a round in every mode: adventure, Arena, golf, Daily Kata, Gauntlet and Practice.', (f) => [f.life.modes, 6]),
  def('record', 1, 'days-7', 'Regular', 'o', 'Play on seven different days.', (f) => [f.life.days, 7]),
  def('record', 3, 'days-30', 'Old Hand', 'O', 'Play on thirty different days.', (f) => [f.life.days, 30]),
  def('record', 3, 'hours-10', 'Ten Hours In', 'zz', 'Spend ten hours at the keys.', (f) => [f.life.minutes, 600]),
  def('record', 2, 'steady-50', 'Steady Quill', 'ZQ', 'Solve 50 rounds without help and without undoing anything.', (f) => [f.life.steady, 50]),
  def('record', 3, 'steady-500', 'Never Look Back', '!!u', 'Solve 500 rounds without help and without undoing anything.', (f) => [f.life.steady, 500]),

  // ---------- the Arena ----------
  def('arena', 1, 'arena-1k', 'Crowd Pleaser', 'A', 'Score 1,000 in the Arena.', (f) => [bestArena(f), 1000]),
  def('arena', 3, 'arena-5k', 'Arena Legend', 'A!', 'Score 5,000 in the Arena.', (f) => [bestArena(f), 5000]),
  def('arena', 3, 'arena-hardcore', 'Iron Ring', '#', 'Score 1,000 in the Arena on Hardcore.', (f) => [f.s.arena.hardcore ?? 0, 1000]),
  def('arena', 2, 'arena-all', 'Every Ring', '4', 'Set an Arena best on all four difficulties.', (f) => [DIFFICULTIES.filter((d) => (f.s.arena[d] ?? 0) > 0).length, DIFFICULTIES.length]),

  // ---------- golf ----------
  def('golf', 1, 'golf-first', 'Tee Off', 'g', 'Finish a golf hole.', (f) => f.courses.some((c) => c.played > 0)),
  def('golf', 2, 'golf-ace', 'Under the Line', '-1', 'Ace a hole: beat its par with the shortest known route.', (f) => aces(f) > 0),
  def('golf', 3, 'golf-gold-course', 'Gilded Nine', 'Au', 'Win gold or better on every hole of a course.', (f) => f.courses.some((c) => c.medals.ace + c.medals.gold === c.holes)),
  def('golf', 3, 'golf-all', 'Grand Tour', 'G', 'Finish every hole of every course.', (f) => [sum(f.courses.map((c) => c.played)), sum(f.courses.map((c) => c.holes))]),
  def('golf', 4, 'golf-aces', 'Trick Shot', '-10', 'Ace ten holes.', (f) => [aces(f), 10]),
  def('golf', 2, 'golf-daily', 'Morning Round', '~', 'Play the Daily hole seven days in a row.', (f) => [f.s.golfDaily.longest, 7]),

  // ---------- the Daily Kata ----------
  def('daily', 1, 'daily-first', 'Daily Ritual', '1', 'Finish a day of Daily Katas.', (f) => f.daily.days > 0),
  def('daily', 1, 'daily-3', 'Three Mornings', '3', 'Keep a Daily Kata streak for three days.', (f) => [f.daily.best, 3]),
  def('daily', 3, 'daily-10', 'Ten-Day Streak', '10', 'Keep a Daily Kata streak for ten days.', (f) => [f.daily.best, 10]),
  def('daily', 4, 'daily-30', 'Moon Cycle', '30', 'Keep a Daily Kata streak for thirty days.', (f) => [f.daily.best, 30]),
  def('daily', 2, 'daily-perfect', 'Flawless Morning', '=', "Solve all three of a day's katas at or under par.", (f) => f.daily.perfect > 0),

  // ---------- the Gauntlet ----------
  def('gauntlet', 1, 'gauntlet-quire', 'Past the First Quire', 'II', 'Reach the second quire of a Gauntlet run.', (f) => f.gauntlet.deepest >= 2),
  def('gauntlet', 3, 'gauntlet-win', 'Bound Volume', 'III', 'Win a Gauntlet run.', (f) => f.gauntlet.wins > 0),
  def('gauntlet', 4, 'gauntlet-blots', 'Ink-Stained', 'x3', 'Win a Gauntlet run holding three blots.', (f) => [f.gauntlet.blotsInWin, 3]),
  def('gauntlet', 4, 'gauntlet-hardcore', 'Iron Binding', '#!', 'Win a Gauntlet run on Hardcore.', (f) => f.gauntlet.hardcoreWins > 0),
  def('gauntlet', 2, 'gauntlet-runs', 'Familiar Face', 'q', 'Finish ten Gauntlet runs.', (f) => [f.gauntlet.runs, 10]),

  // ---------- mastery ----------
  def('mastery', 1, 'belt-white', 'White Belt', 'hjkl', 'Practise every White belt skill.', (f) => beltEarned(f.belts[0]), '#eef1f8'),
  def('mastery', 2, 'belt-green', 'Green Belt', 'ci(', 'Practise every skill from the White belt to the Green.', (f) => beltsUpTo(f, 4), '#a7f070'),
  def('mastery', 4, 'belt-black', 'Black Belt', '@@', 'Practise every skill of every belt.', (f) => beltsUpTo(f, 9), '#3a3d52'),
  def('mastery', 2, 'fluent-10', 'Fluent', 'ff', 'Make ten skills fluent.', (f) => [stages(f).filter((s) => s >= 3).length, 10]),
  def('mastery', 4, 'fluent-all', 'Fluent in Every Belt', ':%', 'Make every skill of every belt fluent.', (f) => [stages(f).filter((s) => s >= 3).length, SKILLS.length]),
  def('mastery', 2, 'transferred', 'Carried Over', 't', 'Use a skill cleanly, unprompted, in two different modes.', (f) => stages(f).some((s) => s >= 4)),
  def('mastery', 3, 'automatic', 'Second Nature', 'aa', 'Make a skill automatic.', (f) => stages(f).some((s) => s >= 5)),
  def('mastery', 3, 'speed-kata', 'Speed Kata', '5.', 'Pass a speed kata in Practice.', (f) => Object.keys(f.s.katas.passed).length > 0),
  def('mastery', 1, 'placement', 'Placed', 'p', 'Finish an expert placement in Practice.', (f) => f.s.placement !== null),
  def('mastery', 2, 'families', 'Polyglot', '{}', 'Meet a skill of every family: motions, operators, objects, registers, macros and the rest.', (f) => {
    const all = new Set(SKILLS.map((s) => familyOf(s.id)));
    const met = new Set(SKILLS.filter((s) => (f.s.ledger.skills[s.id]?.stage ?? 0) >= 1).map((s) => familyOf(s.id)));
    return [met.size, all.size];
  }),
  def('mastery', 3, 'long-memory', 'Long Memory', "''", 'Use a skill cleanly again after three weeks away.', (f) => Object.values(f.s.ledger.skills).some((e) => (e.recall & 2) !== 0)),
  def('mastery', 2, 'ut-scholar', 'Undertext Scholar', ':g/', 'Practise every skill the Undertext teaches: selections, ranges, substitution, :global and :normal.', (f) => underStage(f, 2)),
  def('mastery', 3, 'ut-fluent', 'Fluent Below', ':%n', 'Make every skill the Undertext teaches fluent.', (f) => underStage(f, 3)),
];

/** Is it earned, and how far along (have, need; need 1 for a plain yes or no)? */
export function progressOf(a: AchievementDef, f: Facts): { done: boolean; have: number; need: number } {
  const r = a.test(f);
  if (typeof r === 'boolean') return { done: r, have: r ? 1 : 0, need: 1 };
  const [have, need] = r;
  return { done: need > 0 && have >= need, have: Math.min(have, need), need };
}
