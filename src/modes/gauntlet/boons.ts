/**
 * Glosses and blots: what a Gauntlet run collects. A gloss is a buff; a blot is a handicap that adds to the score
 * multiplier: one for a blot whose numbers bite every round (a shorter clock, harder strikes, a tighter critical,
 * weaker criticals), a half for one that denies keys (decks are dealt around denied keys, so those cost less).
 * Both are plain BattleMods, combined into one set for every fight, and the puzzle runner honours the keys they
 * free or deny. An anvil (or an elite's spoils) tempers a gloss into a stronger form, written `<id>+`. A margin
 * holds six glosses and four blots at most; past six a gloss only comes as a swap for one already held.
 */
import type { BattleMods } from '../../battle/scene';
import { mix, pick, rng, salt, shuffle } from '../shared/seed';

export interface Boon {
  /** The gloss or blot id; a tempered gloss is `<id>+`. */
  id: string;
  kind: 'gloss' | 'blot';
  name: string;
  /** What it does, in a few words. */
  text: string;
  mods: BattleMods;
  /** How many of it a run may hold (default 1); a tempered copy counts as one. */
  stack?: number;
}

/** Every BattleMods field a boon may set, with its runtime shape. `satisfies` rejects any name BattleMods lacks. */
export const MOD_FIELDS = {
  clockScale: 'number',
  deny: 'keys',
  sealName: 'string',
  freeKeys: 'keys',
  critSlack: 'number',
  critDamage: 'number',
  hitDamage: 'number',
  damageScale: 'number',
  scoreScale: 'number',
} as const satisfies Partial<Record<keyof BattleMods, 'number' | 'string' | 'keys'>>;

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
const VISUAL = ['v', 'V', '<C-v>'];
const INSERT = ['i', 'a', 'I', 'A', 'o', 'O'];

/** A gloss and its tempered form. */
interface GlossDef extends Boon {
  up: { text: string; mods: BattleMods };
}

const g = (id: string, name: string, text: string, mods: BattleMods, up: GlossDef['up'], stack?: number): GlossDef => ({ id, kind: 'gloss', name, text, mods, up, ...(stack ? { stack } : {}) });

const GLOSS_DEFS: readonly GlossDef[] = [
  g('free-dot', 'Free Dot', 'The dot costs no key.', { freeKeys: ['.'] }, { text: 'The dot and undo cost no key.', mods: { freeKeys: ['.', 'u'] } }),
  g('long-fuse', 'Long Fuse', '+20% on every clock.', { clockScale: 1.2 }, { text: '+35% on every clock.', mods: { clockScale: 1.35 } }, 3),
  g('heavy-quill', 'Heavy Quill', 'Criticals deal 3.', { critDamage: 3 }, { text: 'Criticals deal 4.', mods: { critDamage: 4 } }),
  g('wide-margin', 'Wide Margin', 'One more key over par still counts as a critical.', { critSlack: 1 }, { text: 'Two more keys over par still count as a critical.', mods: { critSlack: 2 } }, 2),
  g('thick-vellum', 'Thick Vellum', 'Timeouts and strikes hurt half as much.', { damageScale: 0.5 }, { text: 'Timeouts and strikes hurt a quarter as much.', mods: { damageScale: 0.25 } }),
  g('second-thoughts', 'Second Thoughts', 'Undo and redo cost no keys.', { freeKeys: ['u', '<C-r>'] }, { text: 'Undo, redo and U cost no keys.', mods: { freeKeys: ['u', '<C-r>', 'U'] } }),
  g('tally-sticks', 'Tally Sticks', 'Counts cost no keys.', { freeKeys: DIGITS }, { text: 'Counts cost no keys, and criticals allow one more key.', mods: { freeKeys: DIGITS, critSlack: 1 } }),
  g('echo-stone', 'Tracing Paper', 'Repeating a find or a search (; , n N) costs no keys.', { freeKeys: [';', ',', 'n', 'N'] }, { text: 'Repeats and star searches (; , n N * #) cost no keys.', mods: { freeKeys: [';', ',', 'n', 'N', '*', '#'] } }),
  g('sharp-nib', 'Sharp Nib', 'Plain hits deal 2.', { hitDamage: 2 }, { text: 'Plain hits deal 2 and criticals 3.', mods: { hitDamage: 2, critDamage: 3 } }),
  g('clear-eye', 'Clear Eye', 'Entering Visual mode costs no keys.', { freeKeys: VISUAL }, { text: 'Visual mode costs no keys, and criticals allow one more key.', mods: { freeKeys: VISUAL, critSlack: 1 } }),
  g('word-wings', 'Word Wings', 'Word hops (w b e) cost no keys.', { freeKeys: ['w', 'b', 'e'] }, { text: 'Word hops (w b e W B E) cost no keys.', mods: { freeKeys: ['w', 'b', 'e', 'W', 'B', 'E'] } }),
  g('line-runner', 'Line Runner', 'Line ends (0 ^ $) cost no keys.', { freeKeys: ['0', '^', '$'] }, { text: 'Line ends and line steps (0 ^ $ + - _) cost no keys.', mods: { freeKeys: ['0', '^', '$', '+', '-', '_'] } }),
  g('seekers-lens', "Seeker's Lens", 'Finds (f t F T) cost no keys.', { freeKeys: ['f', 't', 'F', 'T'] }, { text: 'Finds and their repeats (f t F T ; ,) cost no keys.', mods: { freeKeys: ['f', 't', 'F', 'T', ';', ','] } }),
  g('lantern', 'Lantern', 'Starting a search (/ ? * #) costs no key.', { freeKeys: ['/', '?', '*', '#'] }, { text: 'Searches and their repeats (/ ? * # n N) cost no keys.', mods: { freeKeys: ['/', '?', '*', '#', 'n', 'N'] } }),
  g('paperweight', 'Paperweight', 'Paragraph jumps and G ({ } G) cost no keys.', { freeKeys: ['{', '}', 'G'] }, { text: 'Paragraph, file and bracket jumps ({ } G %) cost no keys.', mods: { freeKeys: ['{', '}', 'G', '%'] } }),
  g('inkwell', 'Deep Inkwell', 'Entering Insert mode (i a I A o O) costs no keys.', { freeKeys: INSERT }, { text: 'Entering Insert mode, s and S included, costs no keys.', mods: { freeKeys: [...INSERT, 's', 'S'] } }),
  g('light-blade', 'Light Blade', 'The delete operator d costs no key (its motion still does).', { freeKeys: ['d'] }, { text: 'd and c cost no key (their motions still do).', mods: { freeKeys: ['d', 'c'] } }),
  g('bookmark', 'Bookmark', "Setting and jumping to marks (m ' `) costs no key.", { freeKeys: ['m', "'", '`'] }, { text: "Marks and the jump list (m ' ` <C-o>) cost no key.", mods: { freeKeys: ['m', "'", '`', '<C-o>'] } }),
  g('red-ribbon', 'Red Ribbon', 'Naming a register (") costs no key.', { freeKeys: ['"'] }, { text: 'Naming a register, p and P cost no key.', mods: { freeKeys: ['"', 'p', 'P'] } }),
  g('loop-charm', 'Loop Charm', 'Recording and playing a macro (q @) costs no key.', { freeKeys: ['q', '@'] }, { text: 'q, @ and the command line (:) start free.', mods: { freeKeys: ['q', '@', ':'] } }),
  g('iron-binding', 'Padded Binding', '+10% on every clock, and strikes hurt ¾ as much.', { clockScale: 1.1, damageScale: 0.75 }, { text: '+20% on every clock, and strikes hurt half as much.', mods: { clockScale: 1.2, damageScale: 0.5 } }),
];

const strip = ({ up: _up, ...b }: GlossDef): Boon => b;

export const GLOSSES: readonly Boon[] = GLOSS_DEFS.map(strip);

export const TEMPER = '+';
export const isTempered = (id: string): boolean => id.endsWith(TEMPER);
export const baseId = (id: string): string => (isTempered(id) ? id.slice(0, -TEMPER.length) : id);

/** The tempered form of every gloss (`<id>+`). */
export const TEMPERED: readonly Boon[] = GLOSS_DEFS.map((d) => ({ ...strip(d), id: d.id + TEMPER, name: `${d.name}${TEMPER}`, text: d.up.text, mods: d.up.mods }));

/** What a blot adds to the score multiplier: a half for denied keys (a deck deals around them), one for numbers. */
export const DENY_SCORE = 0.5;
export const NUMBER_SCORE = 1;

const blot = (id: string, name: string, text: string, mods: BattleMods, stack?: number): Boon => ({
  id,
  kind: 'blot',
  name,
  text,
  mods: { ...mods, ...(mods.deny ? { sealName: name } : {}), scoreScale: 1 + (mods.deny ? DENY_SCORE : NUMBER_SCORE) },
  ...(stack ? { stack } : {}),
});

export const BLOTS: readonly Boon[] = [
  blot('lame-step', 'Lame Step', 'No h or l.', { deny: ['h', 'l'] }),
  blot('short-fuse', 'Short Fuse', 'Every clock ×0.8.', { clockScale: 0.8 }, 2),
  blot('glass-ink', 'Glass Ink', 'Timeouts and strikes hurt half again as much.', { damageScale: 1.5 }),
  blot('tight-margin', 'Tight Margin', 'Criticals are judged one key tighter.', { critSlack: -1 }),
  blot('mute-dot', 'Mute Dot', 'No dot.', { deny: ['.'] }),
  blot('indelible', 'Indelible', 'No undo or redo.', { deny: ['u', 'U', '<C-r>'] }),
  blot('blind-eye', 'Blind Eye', 'No Visual mode.', { deny: VISUAL }),
  blot('stone-thumbs', 'Stone Thumbs', 'No x or X.', { deny: ['x', 'X'] }),
  blot('numb-fingers', 'Numb Fingers', 'No counts (1 to 9).', { deny: DIGITS }),
  blot('hobbled', 'Hobbled', 'No w, b or e.', { deny: ['w', 'b', 'e'] }),
  blot('blurred-lens', 'Blurred Lens', 'No f, t, F or T.', { deny: ['f', 't', 'F', 'T'] }),
  blot('dark-lantern', 'Dark Lantern', 'No searching (/ ? * # n N).', { deny: ['/', '?', '*', '#', 'n', 'N'] }),
  blot('short-leash', 'Short Leash', 'No 0, ^ or $.', { deny: ['0', '^', '$'] }),
  blot('sealed-lips', 'Sealed Lips', 'No macros (q @).', { deny: ['q', '@'] }),
  blot('empty-hands', 'Empty Hands', 'No p or P.', { deny: ['p', 'P'] }),
  blot('dull-nib', 'Dull Nib', 'Criticals deal only 1.', { critDamage: 1 }),
];

/** A margin holds this many blots at most (stacked copies count). */
export const MAX_BLOTS = 4;
/** And this many glosses (stacked and tempered copies count): past it a gloss only comes as a swap. */
export const MAX_GLOSSES = 6;

/** Keys no blot ever denies: the frozen pools' last fallbacks lean on these alone. */
export const SAFE_KEYS: readonly string[] = ['j', 'k', 'g', 'G', 'd'];

export const BOONS: ReadonlyMap<string, Boon> = new Map([...GLOSSES, ...TEMPERED, ...BLOTS].map((b) => [b.id, b]));

/** Base ids in offer order (what a pool version lists when it is generated). */
export const GLOSS_IDS: readonly string[] = GLOSSES.map((b) => b.id);
export const BLOT_IDS: readonly string[] = BLOTS.map((b) => b.id);

const boonsOf = (ids: readonly string[]): Boon[] => ids.flatMap((id) => BOONS.get(id) ?? []);

/** Numbers a gloss and a blot may both set: held together they would pull the same number both ways. */
const OPPOSED = ['critDamage', 'hitDamage', 'clockScale', 'damageScale', 'critSlack'] as const;

/**
 * Two boons that would cancel out are never held together: a gloss that frees a key a blot denies, or a gloss
 * and a blot that set the same number (damage, a clock, the critical margin), so a blot always costs what its
 * card says.
 */
function conflicts(a: Boon, b: Boon): boolean {
  const clash = (x: Boon, y: Boon) => (x.mods.freeKeys ?? []).some((k) => (y.mods.deny ?? []).includes(k));
  const opposed = a.kind !== b.kind && OPPOSED.some((f) => a.mods[f] !== undefined && b.mods[f] !== undefined);
  return clash(a, b) || clash(b, a) || opposed;
}

export const blotCount = (held: readonly string[]): number => boonsOf(held).filter((b) => b.kind === 'blot').length;
export const glossCount = (held: readonly string[]): number => boonsOf(held).filter((b) => b.kind === 'gloss').length;

/** Can the run take this boon? `swap`: a gloss that would replace one held, so the margin's cap is no bar. */
export function canHold(b: Boon, held: readonly string[], swap = false): boolean {
  const count = held.filter((id) => baseId(id) === baseId(b.id)).length;
  if (count >= (b.stack ?? 1)) return false;
  if (b.kind === 'blot' && blotCount(held) >= MAX_BLOTS) return false;
  if (b.kind === 'gloss' && !swap && glossCount(held) >= MAX_GLOSSES) return false;
  return !boonsOf(held).some((h) => conflicts(b, h));
}

/** Can the anvil temper this held gloss? Not twice, and not into a form that clashes with a held blot. */
export function canTemper(id: string, held: readonly string[]): boolean {
  const up = BOONS.get(id + TEMPER);
  if (isTempered(id) || !up || !held.includes(id)) return false;
  const rest = [...held];
  rest.splice(rest.indexOf(id), 1);
  return !boonsOf(rest).some((h) => conflicts(up, h));
}

/** The held list with one copy of `id` tempered in place. */
export function temper(held: readonly string[], id: string): string[] {
  if (!canTemper(id, held)) throw new Error(`${id} cannot be tempered`);
  const out = [...held];
  out[out.indexOf(id)] = id + TEMPER;
  return out;
}

/** Held glosses the anvil could temper, in the order taken (one entry per id). */
export const temperable = (held: readonly string[]): string[] => [...new Set(held)].filter((id) => canTemper(id, held));

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * Everything a run holds as one set of BattleMods: scales multiply, slack adds, damage takes the best, keys unite.
 * Clocks, damage and slack are capped, so a long run of buffs stays a game.
 */
export function combineMods(ids: readonly string[]): BattleMods {
  const held = boonsOf(ids);
  const out: BattleMods = {};
  const product = (f: (m: BattleMods) => number | undefined) => held.reduce((a, b) => a * (f(b.mods) ?? 1), 1);
  const union = (f: (m: BattleMods) => readonly string[] | undefined) => [...new Set(held.flatMap((b) => f(b.mods) ?? []))];
  const clock = round3(clamp(product((m) => m.clockScale), 0.5, 2));
  if (clock !== 1) out.clockScale = clock;
  const deny = union((m) => m.deny);
  if (deny.length) {
    out.deny = deny;
    const names = held.filter((b) => b.mods.deny?.length).map((b) => b.name);
    out.sealName = [...new Set(names)].join(' + ');
  }
  const free = union((m) => m.freeKeys);
  if (free.length) out.freeKeys = free;
  const slack = clamp(
    held.reduce((a, b) => a + (b.mods.critSlack ?? 0), 0),
    -2,
    2,
  );
  if (slack) out.critSlack = slack;
  const crit = Math.max(0, ...held.map((b) => b.mods.critDamage ?? 0));
  if (crit) out.critDamage = crit;
  const hit = Math.max(0, ...held.map((b) => b.mods.hitDamage ?? 0));
  if (hit) out.hitDamage = hit;
  const damage = round3(clamp(product((m) => m.damageScale), 0.25, 2));
  if (damage !== 1) out.damageScale = damage;
  // additive, so stacking blots stays sane: a blot of numbers adds one, a blot of denied keys a half
  const score = 1 + held.reduce((a, b) => a + ((b.mods.scoreScale ?? 1) - 1), 0);
  if (score !== 1) out.scoreScale = score;
  return out;
}

export const scoreMultiplier = (ids: readonly string[]): number => combineMods(ids).scoreScale ?? 1;

const GLOSS_SALT = salt('gauntlet-gloss');
const BLOT_SALT = salt('gauntlet-blot');

/**
 * Glosses to choose from (fewer once the run holds most of them); `step` numbers the offers in a run and `ids`
 * are the glosses the run's pool version offers. Tempered offers (an elite's spoils, the stationer's best
 * shelf) come already tempered where the gloss allows it. `swap`: the margin is full, so these would replace a
 * held gloss.
 */
export function glossOffer(seed: number, step: number, held: readonly string[], ids: readonly string[] = GLOSS_IDS, n = 3, tempered = false, swap = false): string[] {
  const pool = boonsOf(ids).filter((b) => b.kind === 'gloss' && canHold(b, held, swap));
  return shuffle(pool, rng(mix(seed, GLOSS_SALT, step)))
    .slice(0, n)
    .map((b) => {
      const up = BOONS.get(b.id + TEMPER);
      return tempered && up && canHold(up, held, swap) ? up.id : b.id;
    });
}

/**
 * The blot offered beside the glosses, or null when none can be held. `viable` turns away a blot the rest of the
 * run could not stand (one that would empty the deck of a family still to come).
 */
export function blotOffer(seed: number, step: number, held: readonly string[], ids: readonly string[] = BLOT_IDS, viable: (id: string) => boolean = () => true): string | null {
  const pool = boonsOf(ids).filter((b) => b.kind === 'blot' && canHold(b, held) && viable(b.id));
  return pool.length ? pick(pool, rng(mix(seed, BLOT_SALT, step))).id : null;
}
