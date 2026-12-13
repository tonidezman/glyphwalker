import type { Ent, GameMap } from './logic';

/**
 * Portcullises a lever has lifted, and how many of the hero's moves each has left. A move is any motion
 * that ends somewhere new (every step of `5l` counts). Pure state; the scene draws and plays sounds.
 */
export class LiftedGates {
  private left = new Map<string, number>();

  lift(door: Ent, moves: number) {
    door.gone = true;
    this.left.set(door.id, moves);
  }

  /** Moves left before this gate drops, or undefined when it is shut. */
  movesLeft(id: string): number | undefined {
    return this.left.get(id);
  }

  /** One finished move. A spent gate drops, though never onto the hero; returns the gates that dropped. */
  tick(map: GameMap, hx: number, hy: number): Ent[] {
    const dropped: Ent[] = [];
    for (const [id, left] of this.left) {
      const door = map.ents.find((e) => e.id === id);
      if (!door) {
        this.left.delete(id);
        continue;
      }
      if (left > 1 || (door.x === hx && door.y === hy)) {
        this.left.set(id, Math.max(0, left - 1));
        continue;
      }
      this.left.delete(id);
      door.gone = false;
      dropped.push(door);
    }
    return dropped;
  }

  /** Leaving a land lets every gate in it drop. */
  dropAll(map: GameMap | undefined) {
    for (const id of this.left.keys()) {
      const door = map?.ents.find((e) => e.id === id);
      if (door) door.gone = false;
    }
    this.left.clear();
  }
}
