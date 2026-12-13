/** What Practice deals: a challenge that drills one skill, from the Forge or from the skill's own recipes. */
import type { Challenge } from '../../battle/challenges';
import { forgeChallenge } from '../../forge';
import { skillDrill, type Prime } from '../../learn/drills';
import { loadLedger, type Ledger } from '../../learn/ledger';
import { skillsOf } from '../../learn/parse';
import { dueFrom, reviewPlan, revisitPlan } from '../../learn/schedule';
import { forgeTags, skillById } from '../../learn/skills';

export interface Item {
  skill: string;
  challenge: Challenge;
  source: 'forge' | 'drill';
  /** Keys to type before the round starts, for a primed recipe (see src/learn/drills.ts). */
  prime?: Prime;
}

/** Is there anything to drill this skill with? */
export function drillable(id: string): boolean {
  return !!skillById(id)?.drills?.length || forgeTags([id]).length > 0;
}

/**
 * Does a solution lean on a skill the player has never met from a belt above the drilled one? A White-belt
 * drill for a newcomer must not need gu, f or J; a met skill, or one from the same belt or below, may come along.
 */
export function overreaches(skill: string, solution: string, led: Ledger): boolean {
  const belt = skillById(skill)?.belt ?? 9;
  return skillsOf(solution).some((id) => id !== skill && (skillById(id)?.belt ?? 0) > belt && !(led.skills[id]?.stage ?? 0));
}

/** Seeds a source tries for one item: the seed itself, then seven more far enough apart not to repeat the next deal. */
const RETRIES = 8;
const STRIDE = 7919;

function forged(skill: string, seed: number): Challenge | null {
  const tags = forgeTags([skill]);
  if (!tags.length) return null;
  try {
    const c = forgeChallenge({ seed, skills: tags });
    // the Forge filters by tag; keep only items whose teaching route really uses the skill
    return c && skillsOf(c.solution).includes(skill) ? c : null;
  } catch {
    return null; // a Forge hiccup must not stop practice
  }
}

/**
 * A challenge for `skill`. Forge items and recipe drills take turns when both exist, except that a motion
 * is mostly drilled as a reach (a Forge repair only uses its motion on the way to something else), and
 * `prefer` puts one source first (the placement trial prefers the Forge).
 */
export function itemFor(skill: string, seed: number, prefer?: Item['source'], led: Ledger = loadLedger()): Item | null {
  const fromForge = (s: number): Item | null => {
    const c = forged(skill, s);
    return c && { skill, challenge: c, source: 'forge' };
  };
  const fromDrill = (s: number): Item | null => {
    const d = skillDrill(skill, s);
    return d && { skill, challenge: d.challenge, source: 'drill', ...(d.prime ? { prime: d.prime } : {}) };
  };
  const forgeFirst = prefer ? prefer === 'forge' : /^(mo\.|ct\.motion$)/.test(skill) ? seed % 4 === 0 : seed % 2 === 0;
  // an item that needs an unseen higher-belt skill is passed over for another seed of the same source
  for (const t of forgeFirst ? [fromForge, fromDrill] : [fromDrill, fromForge])
    for (let k = 0; k < RETRIES; k++) {
      const item = t(seed + k * STRIDE);
      if (item && !overreaches(skill, item.challenge.solution, led)) return item;
    }
  return null;
}

/**
 * What `r` starts, and what it is called: with skills due, a review (due first, then new and weak ones); with
 * nothing due, a revisit of skills already met (never an unseen one); with nothing met yet, a preview of the
 * skills that come first, named as such. All drillable.
 */
export interface ReviewSession {
  mode: 'review' | 'revisit' | 'preview';
  skills: string[];
}

export function reviewSession(now = Date.now()): ReviewSession {
  const led = loadLedger();
  if (dueFrom(led, now, 99).some(drillable)) return { mode: 'review', skills: reviewPlan(led, now, 8, drillable) };
  const met = revisitPlan(led, 8, drillable);
  if (met.length) return { mode: 'revisit', skills: met };
  return { mode: 'preview', skills: reviewPlan(led, now, 8, drillable) };
}

/** The skills of the session `r` starts now (see reviewSession). */
export function reviewSkills(now = Date.now()): string[] {
  return reviewSession(now).skills;
}
