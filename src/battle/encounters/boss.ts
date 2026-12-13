/** Wound bookkeeping for boss files: which wounds are still open in a buffer. */
import type { Pos } from '../../vim';
import type { EditPhase, Phase, Wound } from './types';

/** Row where `run` appears as consecutive lines, or -1. */
export function findRun(lines: readonly string[], run: readonly string[]): number {
  outer: for (let r = 0; r + run.length <= lines.length; r++) {
    for (let k = 0; k < run.length; k++) if (lines[r + k] !== run[k]) continue outer;
    return r;
  }
  return -1;
}

export const isClosed = (lines: readonly string[], w: Wound) => findRun(lines, w.heal) >= 0;

/** How many wounds of an edit phase are still open. */
export function openCount(lines: readonly string[], phase: EditPhase): number {
  return phase.wounds.filter((w) => !isClosed(lines, w)).length;
}

/** The first open wound in file order, with the row it sits on now. */
export function firstOpen(lines: readonly string[], phase: EditPhase): { wound: Wound; row: number } | null {
  const start = phase.text.split('\n');
  let pick: { wound: Wound; row: number } | null = null;
  for (const w of phase.wounds) {
    if (isClosed(lines, w)) continue;
    const now = lines.indexOf(w.at);
    const row = now >= 0 ? now : start.indexOf(w.at);
    if (!pick || row < pick.row) pick = { wound: w, row };
  }
  return pick;
}

/** Where a wound's fix starts in the phase's untouched text. */
export const woundStart = (phase: EditPhase, w: Wound): Pos => ({ row: phase.text.split('\n').indexOf(w.at), col: 0 });

/** Total wounds in a phase (a reach phase's wounds are its weak points). */
export const woundTotal = (p: Phase) => (p.kind === 'edit' ? p.wounds.length : p.points.length);

/** The weak point nearest to the cursor that has not been struck yet. */
export function nearestPoint(points: readonly Pos[], struck: ReadonlySet<number>, from: Pos): number | null {
  let best: number | null = null;
  let bestD = Infinity;
  points.forEach((p, i) => {
    if (struck.has(i)) return;
    const d = Math.abs(p.row - from.row) * 4 + Math.abs(p.col - from.col);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}
