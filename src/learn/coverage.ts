/**
 * Coverage: for each skill, which sources practise it and how many verified instances of each exist.
 *
 *   battle  banked battle rounds (duels, hydras, echoes, trawls, macro trials, heists, Act III crafts, boss-file phases)
 *           whose teaching solution uses the skill or whose tags name it;
 *   golf    golf holes whose par solution uses it;
 *   forge   Forge fault operators whose fix drills it (each deals endless verified challenges);
 *   drill   Practice recipes for it (each deals drills the engine has just verified).
 *
 * Every counted item is replayed through the engine by the test suite, so these are counts of known-good
 * material. Computed once, on first use.
 */
import { EDITS } from '../battle/challenges';
import { DOT_DUELS, ECHOES } from '../battle/encounters/act2/cricket';
import { TALLY_DUELS } from '../battle/encounters/act2/crab';
import { TRAWLS } from '../battle/encounters/act2/eel';
import { HEISTS } from '../battle/encounters/act2/owl';
import { TRIALS } from '../battle/encounters/act2/wasp';
import { BOSS_FILES } from '../battle/encounters/bossfiles';
import { CRAFT_BANKS } from '../battle/encounters/decks';
import { HYDRAS } from '../battle/encounters/hydras';
import { OPS } from '../forge/ops';
import { HOLES } from '../golf/holes';
import { skillsOf, skillsOfTag } from './parse';
import { isSkill, SKILLS } from './skills';

export type CoverSource = 'battle' | 'golf' | 'forge' | 'drill';
export const COVER_SOURCES: readonly CoverSource[] = ['battle', 'golf', 'forge', 'drill'];
export type Cover = Record<CoverSource, number>;

/** Something banked: its solutions and its skill tags. */
interface Banked {
  solution: string;
  skills?: readonly string[];
}

/** Every banked battle round, Act III's crafts and boss-file phases included. */
export function battleBank(): Banked[] {
  const bosses = Object.values(BOSS_FILES).flatMap((f) => (f ? f.phases.map((p) => ({ solution: p.solution, skills: f.skills })) : []));
  const crafts = Object.values(CRAFT_BANKS).flatMap((b) => b ?? []);
  return [...Object.values(EDITS).flat(), ...HYDRAS, ...TALLY_DUELS, ...DOT_DUELS, ...ECHOES, ...TRAWLS, ...TRIALS, ...HEISTS, ...crafts, ...bosses];
}

/** The taxonomy skills an item practises: what its solution uses, and what its tags name. */
function skillsOfItem(b: Banked): Set<string> {
  return new Set([...skillsOf(b.solution), ...(b.skills ?? []).flatMap(skillsOfTag)].filter(isSkill));
}

const blank = (): Cover => ({ battle: 0, golf: 0, forge: 0, drill: 0 });

let table: Map<string, Cover> | null = null;

/** The whole table, one row per skill in taxonomy order. */
export function coverageTable(): ReadonlyMap<string, Cover> {
  if (table) return table;
  const t = new Map(SKILLS.map((s) => [s.id, blank()]));
  const count = (source: CoverSource, ids: Iterable<string>) => {
    for (const id of ids) {
      const row = t.get(id);
      if (row) row[source]++;
    }
  };
  for (const b of battleBank()) count('battle', skillsOfItem(b));
  for (const h of HOLES) count('golf', skillsOfItem(h));
  for (const op of OPS) count('forge', new Set(op.skills.flatMap(skillsOfTag).filter(isSkill)));
  for (const s of SKILLS) t.get(s.id)!.drill = s.drills?.length ?? 0;
  table = t;
  return t;
}

export function coverOf(id: string): Cover {
  return coverageTable().get(id) ?? blank();
}

/** The sources that practise a skill, in COVER_SOURCES order. */
export function sourcesOf(id: string): CoverSource[] {
  const c = coverOf(id);
  return COVER_SOURCES.filter((s) => c[s] > 0);
}

/** Skills nothing practises yet. */
export function uncovered(): string[] {
  return SKILLS.filter((s) => !sourcesOf(s.id).length).map((s) => s.id);
}
