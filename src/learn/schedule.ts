/**
 * Spaced review: which skills to practise next. Pure functions of a ledger and a clock.
 *
 * A skill the player has met sits in a Leitner box (see INTERVALS in ledger.ts); a clean use when it is
 * due moves it up a box, a failure moves it down two and makes it due at once. Due skills come back
 * weakest first (recent failures and misses), then most overdue.
 */
import { INTERVALS, minuteOf, popcount, type Entry, type Ledger } from './ledger';
import { isSkill, SKILLS } from './skills';

/** How shaky a met skill is: a recent failure outweighs any lateness, then misses, then a low stage. */
export function weakness(e: Entry): number {
  const misses = e.histN ? (e.histN - popcount(e.hist & 31)) / e.histN : 0.5;
  return 3 * e.fails + 2 * misses + (5 - e.stage) * 0.1;
}

/** Due skills the player has met, most urgent first. */
export function dueFrom(led: Ledger, nowMs: number, limit = 5): string[] {
  const now = minuteOf(nowMs);
  // lateness counts in intervals, capped so a long-neglected skill cannot outrank a failed one
  const urgency = (e: Entry) => weakness(e) + Math.min(3, (now - e.due) / Math.max(INTERVALS[e.box] ?? 0, 30));
  return Object.entries(led.skills)
    .filter(([id, e]) => e.stage >= 1 && e.due <= now && isSkill(id))
    .map(([id, e]) => ({ id, u: urgency(e) }))
    .sort((a, b) => b.u - a.u || (a.id < b.id ? -1 : 1))
    .slice(0, Math.max(0, limit))
    .map((x) => x.id);
}

/** Minutes until the next met skill falls due (0 when one is due now, null when none is met). */
export function minutesToNext(led: Ledger, nowMs: number): number | null {
  const now = minuteOf(nowMs);
  let next: number | null = null;
  for (const [id, e] of Object.entries(led.skills)) {
    if (e.stage < 1 || !isSkill(id)) continue;
    const m = Math.max(0, e.due - now);
    if (next === null || m < next) next = m;
  }
  return next;
}

/** Skills to learn next: not yet met, with every prerequisite introduced. The White belt is open from the start. */
export function frontier(led: Ledger): string[] {
  const stage = (id: string) => led.skills[id]?.stage ?? 0;
  return SKILLS.filter((s) => stage(s.id) === 0 && (s.belt === 1 || s.prereqs.every((p) => stage(p) >= 1))).map((s) => s.id);
}

/**
 * Met skills (stage 1 and up), weakest first: what a review revisits when nothing is due, so a quiet day never
 * serves a skill the player has not met.
 */
export function revisitPlan(led: Ledger, size = 8, can: (id: string) => boolean = () => true): string[] {
  return Object.entries(led.skills)
    .filter(([id, e]) => e.stage >= 1 && isSkill(id) && can(id))
    .sort(([a, x], [b, y]) => weakness(y) - weakness(x) || (a < b ? -1 : 1))
    .slice(0, Math.max(0, size))
    .map(([id]) => id);
}

/**
 * A review session's skills: about half due, then new skills from the frontier and weak ones, interleaved
 * (due, due, new, weak, ...) so no family comes twice in a row when it can be helped. `can` keeps only
 * skills there are drills for.
 */
export function reviewPlan(led: Ledger, nowMs: number, size = 8, can: (id: string) => boolean = () => true): string[] {
  const due = dueFrom(led, nowMs, 99).filter(can);
  const dueSet = new Set(due);
  const weak = Object.entries(led.skills)
    .filter(([id, e]) => e.stage >= 1 && !dueSet.has(id) && isSkill(id) && can(id) && (e.fails > 0 || popcount(e.hist & 31) < e.histN))
    .sort(([a, x], [b, y]) => weakness(y) - weakness(x) || (a < b ? -1 : 1))
    .map(([id]) => id);
  const fresh = frontier(led).filter(can);
  const pools = [due, due, fresh, weak];
  const plan: string[] = [];
  const family = (id: string) => id.slice(0, id.indexOf('.'));
  for (let turn = 0; plan.length < size && pools.some((p) => p.length); turn++) {
    const pool = pools[turn % pools.length].length ? pools[turn % pools.length] : pools.find((p) => p.length)!;
    // prefer one from a different family than the last pick
    const last = plan.length ? family(plan[plan.length - 1]) : '';
    const i = Math.max(0, pool.findIndex((id) => family(id) !== last));
    const [id] = pool.splice(i, 1);
    if (!plan.includes(id)) plan.push(id);
  }
  return plan;
}
