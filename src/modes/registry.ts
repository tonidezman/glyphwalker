import type { App } from '../app';
import type { Scene, TransitionKind } from '../core/game';

/**
 * Game modes beyond the built-in ones (adventure, Arena, Golf Dojo) register here and appear in the
 * title menu. A mode lives in src/modes/<id>/index.ts and calls registerMode() when imported;
 * src/modes/index.ts loads every such file (see loadModes), so adding a mode never means editing the title
 * screen. An index file stays small: its label, its note, and a scene it imports only when opened.
 */
export interface ModeEntry {
  id: string;
  label: string;
  /** Sort key in the title menu. Built-ins: Continue 0, New Adventure 10, Arena 20, Golf Dojo 30; Options is always last. */
  order: number;
  /** One short line beside the label (may read progress from localStorage). */
  note(): string;
  /**
   * Load the mode (its scene is a chunk of its own; some modes fetch content too) and make its first scene. The
   * title shows the row as loading meanwhile, and switches to the scene (with `via`) only if the player is still
   * waiting for it.
   */
  open(app: App): Promise<Scene>;
  /** The transition into the mode (default 'fade'). */
  via?: TransitionKind;
}

const modes: ModeEntry[] = [];

export function registerMode(m: ModeEntry) {
  if (!modes.some((x) => x.id === m.id)) modes.push(m);
}

export function listModes(): readonly ModeEntry[] {
  return [...modes].sort((a, b) => a.order - b.order);
}
