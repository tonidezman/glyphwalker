/**
 * Fingerprints of what each frozen pool deals, pinned when the pool was baked. The tests recompute them, once
 * with the forge, the decks and the golf holes made unusable, so a change to what an old day or an old run code
 * deals fails the build: new content belongs in a new pool version, never in an old one.
 */
import { dailyKata } from '../daily/kata';
import { BOONS, blotOffer, glossOffer } from '../gauntlet/boons';
import { fightDeck, fightSpec, nodePuzzles, trialFor } from '../gauntlet/content';
import { buildMap } from '../gauntlet/map';
import { rules } from '../../rules';
import { fingerprint, mix } from '../shared/seed';
import type { DailyPool, RunPool } from './types';

/** Pinned fingerprints, one per baked pool file. */
export const PRINTS: Readonly<Record<string, string>> = {
  'daily-v1': 'b41d8c58',
  'daily-v2': '88c66a44',
  'run-v2': '13247b00',
};

/** Every day the pool holds, as the Daily deals it. */
export function dailyPrint(pool: DailyPool): string {
  return fingerprint(JSON.stringify(pool.days.map((_, i) => dailyKata(pool.from + i, pool))));
}

/** Seeds sampled for a run pool's fingerprint. */
const SEEDS = Array.from({ length: 12 }, (_, i) => mix(i, 0x5eed) % 2 ** 30);

/**
 * What runs on sampled seeds deal: maps, the first cards of every fight's deck, every puzzle node and trial,
 * and the first offers, with no blots and under the blots that leave the fewest ways to move.
 */
export function runPrint(pool: RunPool): string {
  const lame = [...new Set(['lame-step', 'hobbled', 'short-leash', 'blurred-lens'].flatMap((id) => BOONS.get(id)?.mods.deny ?? []))];
  const b = rules('medium').battle;
  const out = SEEDS.map((seed) => {
    const map = buildMap(seed, pool);
    const nodes = map.acts.flatMap((a) => a.rows.flat());
    const dealt = [[], lame].map((deny) =>
      nodes.map((n) => {
        if (n.enemy) {
          const { rounds: _r, ...spec } = fightSpec(seed, n, b);
          const deck = fightDeck(spec, deny, pool);
          return Array.from({ length: 8 }, () => deck());
        }
        if (n.kind === 'puzzle') return nodePuzzles(seed, n, deny, pool);
        if (n.kind === 'trial') return trialFor(seed, n, deny, pool);
        return n.kind;
      }),
    );
    const offers = Array.from({ length: 6 }, (_, step) => [glossOffer(seed, step, [], pool.glosses), glossOffer(seed, step, [], pool.glosses, 3, true), blotOffer(seed, step, [], pool.blots)]);
    return { map, dealt, offers };
  });
  return fingerprint(JSON.stringify(out));
}
