/**
 * What a new adventure starts with, by how well the player already knows Vim.
 * Separate from difficulty: an expert on Easy and a beginner on Hard are both fine.
 */
import { RUNE_FAMILY, RUNE_NAMES, SCROLLS } from '../world/content';

export type Familiarity = 'new' | 'basics' | 'home';
export const FAMILIARITIES: readonly Familiarity[] = ['new', 'basics', 'home'];

/** `blurb` is game text: `backticks` become keycaps. */
export const FAMILIARITY_INFO: Record<Familiarity, { label: string; blurb: string }> = {
  new: { label: 'New to Vim', blurb: 'Start with `h` `j` `k` `l` and find every other rune on the road.' },
  basics: { label: 'I know the basics', blurb: 'Start with `w` `b` `e` `x` `0` `$` and the pages that teach them.' },
  home: { label: 'Vim is my home', blurb: 'Start with every rune and every page. Go straight for the king, the Scriptorium, then the Undertext below it.' },
};

/** Optional second argument of `newSave`. */
export interface NewSaveOptions {
  familiarity?: Familiarity;
}

export interface StartKit {
  /** Rune ids as chests grant them (`w`, not `W`: a rune unlocks its whole family). */
  runes: string[];
  /** Grimoire chapters; every adventure knows `basics`. */
  scrolls: string[];
}

const BASICS: StartKit = {
  runes: ['w', 'b', 'e', 'x', '0', '$'],
  scrolls: ['basics', 'edits', 'words', 'fixes', 'blade', 'dash'],
};

/** The order runes are met on the road; any rune added later sorts after these. */
const ROAD_ORDER = ['w', 'b', 'e', 'x', '0', '$', 'gg', 'G', 'f', 't', '%', '}', 'm', '/'];

/** Every rune in the land: each key the world gates, minus those that come free with another rune's family. */
function everyRune(): string[] {
  const inFamily = (k: string) => Object.entries(RUNE_FAMILY).some(([head, fam]) => head !== k && fam.includes(k));
  const rank = (k: string) => (ROAD_ORDER.includes(k) ? ROAD_ORDER.indexOf(k) : ROAD_ORDER.length);
  // object keys list '0' first (integer-like keys always enumerate first), hence the sort
  return Object.keys(RUNE_NAMES)
    .filter((k) => !inFamily(k))
    .sort((a, b) => rank(a) - rank(b));
}

export function startKit(f: Familiarity = 'new'): StartKit {
  switch (f) {
    case 'new':
      return { runes: [], scrolls: ['basics'] };
    case 'basics':
      return { runes: [...BASICS.runes], scrolls: [...BASICS.scrolls] };
    case 'home':
      // a scroll with no keys (the heart container) is a find, not knowledge; bonus pages stay the
      // reward of the secret vaults they are hidden in
      return { runes: everyRune(), scrolls: SCROLLS.filter((s) => s.keys.length > 0 && !s.bonus).map((s) => s.id) };
  }
}
