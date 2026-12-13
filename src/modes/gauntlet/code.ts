/**
 * Run codes: a pool version and a Gauntlet seed, e.g. "1-K7Q2MX": one Crockford base-32 character naming the
 * frozen pool, then six for the seed (30 bits). A code always replays the pool it names. Reading is forgiving:
 * case, dashes, spaces and a leading # are ignored, I L O read as 1 1 0, and a bare six-character code is read
 * as pool 1 (codes from before pools were versioned).
 */
import { mix, salt } from '../shared/seed';

export { weekOf, weekStart } from '../shared/day';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** Characters of the seed part. */
export const CODE_LENGTH = 6;
/** Characters a full code is typed with: the pool's, then the seed's. */
export const FULL_LENGTH = CODE_LENGTH + 1;
export const SEED_SPACE = 2 ** 30;
/**
 * The pool new runs are dealt from. Pool 2 was baked when the Gauntlet's blots began refusing exactly what a
 * fight's seal refuses and Act III's families joined the quires; pool 1 dealt under the old rule and was retired
 * before release, so its codes no longer play.
 */
export const CURRENT_POOL = 2;
/** The oldest pool this build carries: every pool from here to CURRENT_POOL stays so their codes still play. */
export const OLDEST_POOL = 2;

export interface RunCode {
  seed: number;
  pool: number;
}

function seedPart(seed: number): string {
  let n = Math.floor(seed) % SEED_SPACE;
  if (n < 0) n += SEED_SPACE;
  let s = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    s = ALPHABET[n % 32] + s;
    n = Math.floor(n / 32);
  }
  return s;
}

export function runCode(seed: number, pool: number): string {
  if (!Number.isInteger(pool) || pool < 1 || pool >= ALPHABET.length) throw new Error(`pool ${pool} cannot be written in a code`);
  return `${ALPHABET[pool]}-${seedPart(seed)}`;
}

export function parseRunCode(text: string): RunCode | null {
  const s = text
    .toUpperCase()
    .replace(/[\s#-]/g, '')
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0');
  if (s.length !== CODE_LENGTH && s.length !== FULL_LENGTH) return null;
  const pool = s.length === FULL_LENGTH ? ALPHABET.indexOf(s[0]) : 1;
  if (pool < 1) return null;
  let n = 0;
  for (const c of s.slice(s.length - CODE_LENGTH)) {
    const v = ALPHABET.indexOf(c);
    if (v < 0) return null;
    n = n * 32 + v;
  }
  return { seed: n, pool };
}

/** Characters a code may be typed with (before normalising). */
export const isCodeChar = (c: string): boolean => c.length === 1 && /[0-9A-Za-z]/.test(c) && !/[Uu]/.test(c);

/** A fresh seed for a new run (the only randomness in the Gauntlet: the run itself is fixed by it). */
export const randomSeed = (random: () => number = Math.random): number => Math.floor(random() * SEED_SPACE);

/** Today's run: one seed per UTC day, the same for everyone. */
export const daySeed = (day: number): number => mix(day, salt('gauntlet-day')) % SEED_SPACE;

/** The Gauntlet of the week: one seed per week, the same for everyone, with a best of its own. */
export const weekSeed = (week: number): number => mix(week, salt('gauntlet-week')) % SEED_SPACE;
