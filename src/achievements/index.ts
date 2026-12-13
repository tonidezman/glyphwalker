/**
 * Achievements: badges earned from what the game already stores (the adventure save, golf and Arena bests,
 * the Daily Kata book, the Gauntlet history, the skill ledger and the lifetime tally). Nothing reports to
 * them: checkAchievements() reads the stores, compares with the earned set and keeps whatever is new.
 *
 * CONTRACT (owned by the progress lane; other lanes only call these): call checkAchievements() on the title
 * screen and after battles, golf holes and runs. It returns the achievements earned since the last check,
 * already stored, to announce: announceAchievements(app.game.ui, list) shows banners with their badges (or
 * Toasts.show(toastText(a)) in the world). The first check on a well-played profile can return many at once;
 * the banners show three and point to the Profile for the rest.
 */
import { factsOf, type Facts } from './facts';
import { saveLifetime } from './lifetime';
import { ACHIEVEMENTS, progressOf, type AchievementDef, type Group, type Tier } from './list';
import { isRecord, readJson, writeJson } from './storage';
import { readStores } from './stores';

export { announceAchievements } from './announce';
export { startPlayClock } from './clock';
export type { Group, Tier } from './list';

export interface Achievement {
  id: string;
  name: string;
  description: string;
  /** The badge: a few keys on a keycap, its tier (1 bronze to 4 rune) and an optional colour of its own. */
  glyph: string;
  tier: Tier;
  color?: string;
  group: Group;
  /** When it was earned (ms since 1970), or null while it is not. */
  earned: number | null;
}

export const ACHIEVEMENTS_KEY = 'glyphwalker.achievements.v1';

export interface EarnedBook {
  /** Achievement id to the moment it was earned. */
  earned: Record<string, number>;
  /** When the Profile last showed them, so it can mark the ones earned since. */
  seen: number;
}

export function loadEarned(): EarnedBook {
  const o = readJson(ACHIEVEMENTS_KEY);
  const earned: Record<string, number> = {};
  if (!isRecord(o) || o.v !== 1) return { earned, seen: 0 };
  if (isRecord(o.earned)) for (const [id, t] of Object.entries(o.earned)) if (typeof t === 'number' && Number.isFinite(t)) earned[id] = t;
  return { earned, seen: typeof o.seen === 'number' ? o.seen : 0 };
}

function saveEarned(b: EarnedBook): void {
  writeJson(ACHIEVEMENTS_KEY, { v: 1, ...b });
}

export function toAchievement(a: AchievementDef, earned: number | null): Achievement {
  return { id: a.id, name: a.name, description: a.description, glyph: a.glyph, tier: a.tier, ...(a.color ? { color: a.color } : {}), group: a.group, earned };
}

/** Achievements the facts earn that `earned` does not hold yet, in list order (pure). */
export function newlyEarned(f: Facts, earned: Readonly<Record<string, number>>): AchievementDef[] {
  return ACHIEVEMENTS.filter((a) => earned[a.id] === undefined && progressOf(a, f).done);
}

/** Store and return the achievements earned since the last check. */
export function checkAchievements(): Achievement[] {
  const s = readStores();
  saveLifetime(s.lifetime);
  const book = loadEarned();
  const fresh = newlyEarned(factsOf(s), book.earned);
  if (!fresh.length) return [];
  for (const a of fresh) book.earned[a.id] = s.now;
  saveEarned(book);
  return fresh.map((a) => toAchievement(a, s.now));
}

/** Every achievement with the date it was earned (null when not yet), in list order. */
export function listAchievements(): Achievement[] {
  const { earned } = loadEarned();
  return ACHIEVEMENTS.map((a) => toAchievement(a, earned[a.id] ?? null));
}

/** Remember that the Profile has shown everything earned up to `ms`. */
export function markSeen(ms: number): void {
  const book = loadEarned();
  if (ms > book.seen) saveEarned({ ...book, seen: ms });
}

/** A line for Toasts.show, which sets *words* in emphasis (names never hold a star or a backtick). */
export function toastText(a: Pick<Achievement, 'name'>): string {
  return `Achievement earned: *${a.name}*`;
}
