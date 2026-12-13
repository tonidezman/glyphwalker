/** Seeded randomness for the forge. Never Math.random or Date: the same seed must forge the same challenge. */
import { rng } from '../core/util';

export type Rand = () => number;

/** FNV-1a over 32-bit integers: one stable seed from several numbers. */
export function mix(...parts: number[]): number {
  let h = 0x811c9dc5;
  for (const p of parts) {
    let x = p >>> 0;
    for (let i = 0; i < 4; i++) {
      h = Math.imul(h ^ (x & 0xff), 0x01000193);
      x >>>= 8;
    }
  }
  return h >>> 0;
}

export function strHash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Any number to a 32-bit seed (floats truncate, NaN and infinities become 0). */
export const normSeed = (seed: number): number => (Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 0);

export const seeded = (...parts: number[]): Rand => rng(mix(...parts));

export const below = (r: Rand, n: number): number => Math.floor(r() * n);

export const choose = <T>(r: Rand, xs: readonly T[]): T => xs[below(r, xs.length)];

/** A seeded permutation in which heavier items tend to come first. */
export function weightedOrder<T>(r: Rand, xs: readonly T[], weight: (x: T) => number): T[] {
  const left = xs.slice();
  const out: T[] = [];
  while (left.length) {
    const total = left.reduce((s, x) => s + weight(x), 0);
    let roll = r() * total;
    let i = 0;
    while (i < left.length - 1 && roll >= weight(left[i])) roll -= weight(left[i++]);
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}
