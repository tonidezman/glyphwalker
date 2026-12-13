/**
 * Example drills: a skill's recipe (see Skill.drills) typed on a practice snippet makes a puzzle whose
 * answer is known to work, because the engine just produced the target from it. When the text changes
 * the drill is an edit (reach the target text); when only the cursor moves it is a reach (land on the cell).
 * Deterministic: the same skill and seed always give the same drill.
 *
 * A primed recipe ('dd»u') has keys before the » that are typed for the player before the round starts, so
 * the buffer has a history to work with (a change to undo, an insert to resume). Its challenge starts from
 * the primed buffer; only a Vim primed the same way (primedVim) can replay its solution.
 */
import type { Challenge } from '../battle/challenges';
import { rng } from '../core/util';
import { parseKeys, Vim, type Pos } from '../vim';
import { skillsOf } from './parse';
import { skillById } from './skills';

/** Splits a primed recipe: the keys before it are typed before the round starts. */
export const PRIME = '»';

/** Keys typed on a buffer before a round starts. */
export interface Prime {
  text: string;
  cursor: Pos;
  keys: string;
}

/** A drill and, for a primed recipe, how to prime the buffer it starts from. */
export interface Drill {
  challenge: Challenge;
  prime?: Prime;
}

/** Skills whose drills ring the bell on purpose: a recursive macro runs until a motion fails. */
const RINGS = new Set(['mac.recursive']);

/** A Vim that has already typed some keys (so there is something to undo); its key count starts after them. */
class PrimedVim extends Vim {
  private offset = 0;

  constructor(p: Prime, readonly: boolean) {
    super({ text: p.text, cursor: p.cursor, readonly });
    for (const k of parseKeys(p.keys)) this.feed(k);
    this.offset = super.keyCount;
  }

  override get keyCount(): number {
    return super.keyCount - this.offset;
  }
}

/** The buffer a primed drill starts from, with the history its solution relies on. */
export function primedVim(p: Prime, readonly = false): Vim {
  return new PrimedVim(p, readonly);
}

/** Practice snippets, all original: brackets, quotes, tags, numbers, paragraphs, indents and repeats to aim at. */
const SNIPPETS: readonly string[] = [
  ['function bake(loaf, heat) {', '  const crust = loaf.crust ?? "plain";', "  let timer = [heat, 12, 'low'];", '  return crust;', '}'],
  ['The lantern swung in the wind.', 'Its light fell on the old door.', '', 'Nobody had opened it in years.', 'The hinges were red with rust.', '', 'A small key lay under the mat.'],
  ['apple pie', 'plum jam', 'pear tart', 'fig roll', 'lime curd'],
  ['width = 40', 'height = 25', 'depth = 8', 'speed = 120'],
  ['<ul>', '  <li>moss</li>', '  <li>fern</li>', '  <li>reed</li>', '</ul>'],
  ['id,name,score', '3,wren,41', '1,lark,17', '2,kite,29'],
  ['let mana = 10;', 'mana = mana + 2;', 'print(mana);', 'save("mana", mana);'],
  ['[warn] disk low on node 4', '[info] backup done in 12s', '[warn] fan speed at 90', '[info] wren logged in'],
  ['def brew(pot):', '    pot.fill(3)', '    pot.heat("high")', '    return pot'],
  ['say("hello there", \'friend\');', 'echo(`night` + "owl");', 'ask({ who: "you", when: [1, 2] });'],
  ['# Packing list', '- rope', '- lamp', '- bread', '- map'],
  ['{ "tiles": [1, 2, 3], "seed": 77 }', '{ "tiles": [4, 5], "seed": 12 }', '{ "tiles": [], "seed": 9 }'],
  ['TODO: sweep the hall', 'todo: feed the cat', 'Todo: mend the gate'],
  ['red green blue', 'green blue red', 'blue red green', 'red red red'],
  ['if (door.open) {', '  walk(north, 3);', '} else {', '  knock(door);', '}'],
].map((lines) => lines.join('\n'));

const TYPED = ['moss', 'ink', 'rune', 'glow', 'fern', 'wren', 'oak'];
const MARKS = ['x', '-', '_', '#', 'z'];
/** Skills whose drills may be reaches, where only the cursor moves. */
const MOVES = /^(mo\.|se\.|ct\.motion$|mk\.context$)/;

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Fill a recipe's placeholders from the buffer around the cursor; null when the buffer has nothing that fits. */
export function fillRecipe(recipe: string, lines: readonly string[], cur: Pos, r: () => number): string | null {
  const pick = <T>(a: readonly T[]): T | null => (a.length ? a[Math.floor(r() * a.length)] : null);
  const line = lines[cur.row] ?? '';
  const chars = (s: string) => [...s].filter((c) => c !== ' ');
  const words = (s: string, min: number) => (s.match(/[A-Za-z_]+/g) ?? []).filter((w) => w.length >= min);
  const flip = (w: string | null) => w && (w === w.toUpperCase() ? w.toLowerCase() : w.toUpperCase());
  const fills: [string, () => string | null][] = [
    ['‹c›', () => pick(chars(line.slice(cur.col + 2, cur.col + 14)))],
    ['‹b›', () => pick(chars(line.slice(Math.max(0, cur.col - 12), Math.max(0, cur.col - 1))))],
    ['‹lw›', () => pick(words(line, 2))],
    ['‹LW›', () => flip(pick(words(line, 3).filter((w) => /[A-Za-z]/.test(w))))],
    ['‹w›', () => pick(words(lines.filter((_, i) => i !== cur.row).join(' '), 3))],
    ['‹W›', () => flip(pick(words(lines.filter((_, i) => i !== cur.row).join(' '), 3)))],
    ['‹t›', () => pick(TYPED)],
    ['‹x›', () => pick(MARKS)],
  ];
  let out = recipe;
  for (const [hole, get] of fills) {
    if (!out.includes(hole)) continue;
    const v = get();
    if (v === null) return null;
    out = out.split(hole).join(v);
  }
  return out;
}

/** Mostly on a letter or digit: a drill that starts on punctuation teaches the odd corners of iw and w. */
function pickCursor(lines: readonly string[], r: () => number): Pos {
  const rows = lines.flatMap((l, i) => (l.trim() ? [i] : []));
  const row = rows[Math.floor(r() * rows.length)] ?? 0;
  const word = r() < 0.85;
  const cols = [...lines[row]].flatMap((c, i) => (word ? /\w/.test(c) : c !== ' ') ? [i] : []);
  return { row, col: cols[Math.floor(r() * cols.length)] ?? 0 };
}

/** A drill for one skill from its plain recipes, or null when it has none (or none fits within a few tries). */
export function exampleDrill(skillId: string, seed: number): Challenge | null {
  return makeDrill(skillId, seed, false)?.challenge ?? null;
}

/** A drill for one skill from any of its recipes, primed ones included. */
export function skillDrill(skillId: string, seed: number): Drill | null {
  return makeDrill(skillId, seed, true);
}

/** Does the skill have recipes that need no priming? */
export const hasPlainDrills = (skillId: string): boolean => !!skillById(skillId)?.drills?.some((d) => !d.includes(PRIME));

/** Type keys; null when one rings the bell (unless the skill's drills are meant to) or Insert mode is left open. */
function typeOn(v: Vim, keys: string, ring: boolean): Vim | null {
  for (const k of parseKeys(keys)) if (v.feed(k).bell && !ring) return null;
  return v.mode === 'normal' ? v : null;
}

const PROMPTS: Record<string, string> = {
  'un.undo': 'That last change was a mistake. Make the buffer match the target.',
  'un.redo': 'That undo was a mistake. Make the buffer match the target.',
  'un.chunks': 'The last few changes were mistakes. Make the buffer match the target.',
  'mk.last-insert': 'You were just typing somewhere. Make the buffer match the target.',
};

function makeDrill(skillId: string, seed: number, primed: boolean): Drill | null {
  const skill = skillById(skillId);
  const recipes = (skill?.drills ?? []).filter((d) => primed || !d.includes(PRIME));
  if (!recipes.length) return null;
  const r = rng((hash(skillId) ^ Math.imul(seed | 0, 0x9e3779b1)) >>> 0);
  for (let attempt = 0; attempt < 80; attempt++) {
    const recipe = recipes[Math.floor(r() * recipes.length)];
    const text = SNIPPETS[Math.floor(r() * SNIPPETS.length)];
    const lines = text.split('\n');
    const cursor = pickCursor(lines, r);
    const filled = fillRecipe(recipe, lines, cursor, r);
    if (filled === null) continue;
    const cut = filled.indexOf(PRIME);
    const setup = cut < 0 ? '' : filled.slice(0, cut);
    const keys = cut < 0 ? filled : filled.slice(cut + PRIME.length);
    if (!skillsOf(keys).includes(skillId)) continue;
    const prime: Prime | undefined = setup ? { text, cursor, keys: setup } : undefined;
    const ready = prime ? typeOn(new Vim({ text, cursor }), setup, false) : new Vim({ text, cursor });
    if (!ready) continue;
    const start = ready.getText();
    const from = ready.cursor;
    const v = typeOn(ready, keys, RINGS.has(skillId));
    if (!v) continue;
    const target = v.getText();
    const base = { prompt: '', text: start, cursor: from, solution: keys, skills: [skillId], id: `drill:${skillId}:${seed}` };
    if (target !== start)
      return { challenge: { ...base, kind: 'edit', target, prompt: PROMPTS[skillId] ?? 'Make the buffer match the target.' }, ...(prime ? { prime } : {}) };
    const goal = v.cursor;
    if (!prime && MOVES.test(skillId) && Math.abs(goal.row - from.row) + Math.abs(goal.col - from.col) >= 2)
      return { challenge: { ...base, kind: 'reach', goal, prompt: 'Put the cursor on the marked cell.' } };
  }
  return null;
}
