/** Helpers for writing Act III content: positions, multi-line texts and crafts. */
import type { Craft } from '../types';

export const at = (row: number, col: number) => ({ row, col });
export const lines = (...l: string[]) => l.join('\n');

/** `keys` typed `n` times, joined by `sep`. */
export const times = (keys: string, n: number, sep = '') => Array.from({ length: n }, () => keys).join(sep);

/** A craft whose cursor starts at the top left unless it says otherwise. */
export function craft(c: Omit<Craft, 'cursor'> & { cursor?: Craft['cursor'] }): Craft {
  return { ...c, cursor: c.cursor ?? at(0, 0) };
}
