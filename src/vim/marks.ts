import type { Pos } from './types';

/**
 * Bookkeeping for marks, the jump list and the change list, ported from
 * Vim 9.1's mark.c. Rows here are 0-based (Vim's line numbers minus one).
 */

/** Length of the jump list and of the change list. */
export const JUMPLISTSIZE = 100;

/**
 * mark_adjust() for one position: rows line1..line2 move by `amount`, or are
 * deleted when `amount` is null; rows after line2 move by `after`. A deleted
 * position is gone (null), unless `nodel`: then it goes to line1, as Vim does
 * for uppercase marks, the Visual area, the jump list and the change list.
 */
export function adjustPos(
  p: Pos,
  line1: number,
  line2: number,
  amount: number | null,
  after: number,
  nodel: boolean,
): Pos | null {
  if (p.row >= line1 && p.row <= line2) {
    if (amount === null) return nodel ? { row: line1, col: p.col } : null;
    return { row: p.row + amount, col: p.col };
  }
  if (after && p.row > line2) return { row: p.row + after, col: p.col };
  return p;
}

/**
 * col_adjust() from mark_col_adjust(), used when line `from` is joined onto
 * line `to`: its marks move there, `colAmount` columns further, except those
 * inside the `spacesRemoved` leading blanks that the join dropped.
 */
export function joinPos(p: Pos, from: number, to: number, colAmount: number, spacesRemoved: number): Pos {
  if (p.row !== from) return p;
  let col: number;
  if (colAmount < 0 && p.col <= -colAmount) col = 0;
  else if (p.col < spacesRemoved) col = colAmount + spacesRemoved;
  else col = p.col + colAmount;
  return { row: to, col };
}

/** Marks that move to the first deleted line instead of disappearing with it. */
export function isNodelMark(name: string): boolean {
  return /^[A-Z<>]$/.test(name);
}

/**
 * cleanup_jumplist(): drop every entry that has a later one on the same line,
 * keeping the jump index on the entry it pointed at.
 */
export function cleanupJumps(list: readonly Pos[], idx: number): { list: Pos[]; idx: number } {
  const out: Pos[] = [];
  let at = idx;
  for (let from = 0; from < list.length; from++) {
    if (idx === from) at = out.length;
    const dup = list.findIndex((p, i) => i > from && p.row === list[from].row);
    if (dup < 0) out.push(list[from]);
  }
  if (idx === list.length) at = out.length;
  return { list: out, idx: at };
}
