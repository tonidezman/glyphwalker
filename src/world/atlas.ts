/** Lookups across every map: where a grimoire page is found, and who teaches a lesson. */
import { DIALOGS } from './dialogs';
import { parseMap, type BugKind, type MarkDef } from './logic';
import { MAPS } from './maps';

type NpcMark = Extract<MarkDef, { t: 'npc' }>;

/** The name of the region holding the chest or teacher that gives this page, if any. */
export function whereFound(scrollId: string): string | null {
  for (const def of Object.values(MAPS)) {
    for (const m of Object.values(def.marks)) {
      if (m.t === 'chest' && m.lesson === scrollId) return def.name;
      if (m.t === 'npc' && DIALOGS[m.dialog]?.gives === scrollId) return def.name;
    }
  }
  return null;
}

/** The NPC who speaks a dialogue (for replaying a lesson with its speaker and portrait). */
export function npcByDialog(dialog: string): NpcMark | null {
  for (const def of Object.values(MAPS)) {
    for (const m of Object.values(def.marks)) if (m.t === 'npc' && m.dialog === dialog) return m;
  }
  return null;
}

/** The seals that break when this bug is beaten, wherever they stand. */
export function sealsFor(bugId: string): string[] {
  const out: string[] = [];
  for (const def of Object.values(MAPS)) {
    for (const [ch, m] of Object.entries(def.marks)) if (m.t === 'seal' && m.bug === bugId) out.push(`${def.id}.${ch}`);
  }
  return out;
}

/** What kind of bug an entity id names, if it names one. */
export function bugKindOf(id: string): BugKind | null {
  const def = MAPS[id.slice(0, id.indexOf('.'))];
  if (!def) return null;
  const e = parseMap(def).ents.find((x) => x.id === id);
  return e?.def.t === 'bug' ? e.def.kind : null;
}
