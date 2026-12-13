import type { MusicName } from '../audio';
import { pick, shuffle } from '../core/util';
import { FAMILY_LEVEL, forgeChallenge, motionsOf, type Family } from '../forge';
import { parseKeys, Vim, type Pos } from '../vim';
import type { BugKind } from '../world/logic';

export interface Challenge {
  kind: 'reach' | 'edit';
  prompt: string;
  text: string;
  cursor: Pos;
  /** edit: the text to produce */
  target?: string;
  /** reach: the cell to put the cursor on */
  goal?: Pos;
  /** The teaching solution in Vim notation: what the lesson wants you to type. Par = its length. Verified by tests. */
  solution: string;
  /** The shortest known solution, when shorter than `solution` (Hard and Hardcore judge criticals against it). */
  best?: string;
  /** Skills the teaching solution exercises, e.g. ['x', 'dw', 'ciw', '.']. */
  skills?: string[];
  /** Stable id for generated or banked items (used by records and schedulers). */
  id?: string;
}

export type Tier = 'beetle' | 'wraith' | 'golem';

const at = (row: number, col: number): Pos => ({ row, col });

/** Bank metadata: a stable id, the skills the teaching solution drills, and a shorter replay-verified solution. */
interface Meta {
  id: string;
  skills: string[];
  best?: string;
}

function edit(meta: Meta, prompt: string, text: string, target: string, solution: string, cursor: Pos = at(0, 0)): Challenge {
  return { kind: 'edit', prompt, text, target, solution, cursor, ...meta };
}

/**
 * Hand-written corruption to repair, grouped by what the region taught. `best` comes from the par audit
 * (.plan/study-paraudit.json), re-proved by src/forge/prove.ts; tests replay every solution and best.
 */
export const EDITS: Record<Tier, Challenge[]> = {
  // x r ~ i a A I o O
  beetle: [
    edit({ id: 'beetle.brrown', skills: ['x', 'w', 'l'], best: 'frx' }, 'A letter got doubled. Delete it.', 'The quick brrown fox', 'The quick brown fox', 'wwlx'),
    edit({ id: 'beetle.letter-o', skills: ['r', '$', 'h'] }, 'That is a letter O, not a zero. Replace it.', 'let count = 1O;', 'let count = 10;', '$hr0'),
    edit({ id: 'beetle.helo', skills: ['i', 'e', 'count'] }, 'A letter is missing from "hello".', "console.log('helo')", "console.log('hello')", '5eil<Esc>'),
    edit({ id: 'beetle.comma', skills: ['a', 'E', 'count'] }, 'The arguments need a comma.', 'function add(a b) {', 'function add(a, b) {', '2Ea,<Esc>'),
    edit({ id: 'beetle.semicolon', skills: ['A'] }, 'Finish the line with a semicolon.', '  return x', '  return x;', 'A;<Esc>'),
    edit({ id: 'beetle.const', skills: ['I'] }, 'Declare it: put "const " at the start.', 'port = 8080', 'const port = 8080', 'Iconst <Esc>'),
    edit({ id: 'beetle.upside-down', skills: ['~', 'count'] }, 'The case is upside down.', 'tHE end', 'The end', '3~'),
    edit({ id: 'beetle.beta', skills: ['o'] }, 'A line went missing in the middle.', 'alpha\ngamma', 'alpha\nbeta\ngamma', 'obeta<Esc>'),
    edit({ id: 'beetle.comment', skills: ['O'] }, 'Add a comment line above.', 'x = 5\ny = 6', '# setup\nx = 5\ny = 6', 'O# setup<Esc>'),
    edit({ id: 'beetle.resdy', skills: ['r', 'w', 'l'], best: 'fsra' }, 'One wrong letter in "ready".', 'if (resdy) go()', 'if (ready) go()', 'wwllra'),
    edit({ id: 'beetle.space', skills: ['x', 'e', 'l'], best: 'wX' }, 'One space too many.', 'Hello  World', 'Hello World', 'elx'),
    edit({ id: 'beetle.stray', skills: ['x', '$'] }, 'The bug left a stray character at the end.', 'save(file)#', 'save(file)', '$x'),
    edit({ id: 'beetle.capital', skills: ['~', 'w'] }, 'Capitalise the name.', 'dear blink,', 'dear Blink,', 'w~'),
  ],
  // d c with motions, dd cc D C, counts, the dot
  wraith: [
    edit({ id: 'wraith.extra-extra', skills: ['dw', 'w', 'count'] }, 'A word is repeated. Delete one.', 'delete this extra extra word', 'delete this extra word', '3wdw'),
    edit({ id: 'wraith.ghost-line', skills: ['dd', 'j'], best: 'JD' }, 'The middle line is a ghost. Remove it.', 'keep\nremove me\nkeep too', 'keep\nkeep too', 'jdd'),
    edit({ id: 'wraith.todo', skills: ['D', 't'] }, 'Cut everything after "qty".', 'total = price * qty // TODO', 'total = price * qty', 't/D'),
    edit({ id: 'wraith.colour', skills: ['cw', 'W'] }, 'Wrong colour. Change the word.', 'color: red;', 'color: blue;', 'Wcwblue<Esc>'),
    edit({ id: 'wraith.two-lines', skills: ['dj', 'j'] }, 'Two haunted lines in the middle.', 'one\ntwo\nthree\nfour', 'one\nfour', 'jdj'),
    edit({ id: 'wraith.semicolons', skills: ['A', '.', 'j'] }, 'Every line needs a semicolon.', 'a\nb\nc', 'a;\nb;\nc;', 'A;<Esc>j.j.'),
    edit({ id: 'wraith.whole-line', skills: ['cc'], best: 'Sdone<Esc>' }, 'Replace the whole line.', 'TODO: everything', 'done', 'ccdone<Esc>'),
    edit({ id: 'wraith.after-equals', skills: ['C', 'w'] }, 'Change everything after the equals sign.', "greeting = 'hello world'", 'greeting = None', 'wwCNone<Esc>'),
    edit({ id: 'wraith.first-word', skills: ['dw'] }, 'Delete the first word.', 'first second third', 'second third', 'dw'),
    edit({ id: 'wraith.empty-lines', skills: ['dd', 'j', 'count'], best: '4J' }, 'Three empty lines are haunting this file.', 'header\n\n\n\nbody', 'header\nbody', 'j3dd'),
    edit({ id: 'wraith.two-words', skills: ['dw', 'w', 'count'], best: 'w8x' }, 'Delete the two words in the middle.', 'aaa bbb ccc ddd', 'aaa ddd', 'wd2w'),
    edit({ id: 'wraith.last-line', skills: ['dd', 'G'] }, 'The last line must go.', 'top\nmid\nmid\nbottom', 'top\nmid\nmid', 'Gdd'),
    edit({ id: 'wraith.middle-word', skills: ['cw', 'w'], best: 'wRFIXED<Esc>' }, 'Change the middle word.', 'word1 word2 word3', 'word1 FIXED word3', 'wcwFIXED<Esc>'),
    edit({ id: 'wraith.old', skills: ['dw', '.', 'j'] }, 'Delete "old " everywhere.', 'old cat\nold dog\nold owl', 'cat\ndog\nowl', 'dwj.j.'),
  ],
  // text objects, f/t, yank & put
  golem: [
    edit({ id: 'golem.message', skills: ['ci"'] }, 'The bug replaced the message. Rewrite the string.', 'print("ERROR: null")', 'print("hello world")', 'ci"hello world<Esc>'),
    edit({ id: 'golem.arguments', skills: ['di('] }, 'Empty the argument list.', 'call(alpha, beta, gamma)', 'call()', 'di(', at(0, 9)),
    edit({ id: 'golem.rename', skills: ['ciw'] }, 'Rename the variable under the cursor to "sum".', 'const total = tmpVar;', 'const total = sum;', 'ciwsum<Esc>', at(0, 17)),
    edit({ id: 'golem.block', skills: ['di{'] }, 'Empty the block.', 'if (a > b) { swap(a, b); }', 'if (a > b) {}', 'di{', at(0, 14)),
    edit({ id: 'golem.quotes', skills: ['da"'] }, 'Remove the string, quotes and all.', 'say("hi") // greet', 'say() // greet', 'da"', at(0, 5)),
    edit({ id: 'golem.copy', skills: ['yiw', 'P', '$', 'j'], best: 'jybjP' }, 'Copy the value into the second line, before the semicolon.', 'src = 0x7f3a9c\ndst = ;', 'src = 0x7f3a9c\ndst = 0x7f3a9c;', '$yiwjP'),
    edit({ id: 'golem.list', skills: ['di['] }, 'Empty the list.', 'items = [1, 2, 3]', 'items = []', 'di[', at(0, 10)),
    edit({ id: 'golem.offset', skills: ['dT', '$'], best: '$9X' }, 'Remove the " + offset" part.', 'result = compute(x) + offset;', 'result = compute(x);', '$dT)'),
    edit({ id: 'golem.margin', skills: ['ct', 'W'], best: 'WC0;<Esc>' }, 'Replace all four values with a single 0.', 'margin: 10px 20px 10px 20px;', 'margin: 0;', 'Wct;0<Esc>'),
    edit({ id: 'golem.outer-call', skills: ['di('] }, 'Empty the outer call.', 'foo(bar(baz))', 'foo()', 'di(', at(0, 5)),
    edit({ id: 'golem.the-the', skills: ['daw'], best: '4X' }, 'A word is doubled. Delete "a word" from inside it.', 'remove the the duplicate', 'remove the duplicate', 'daw', at(0, 12)),
    edit({ id: 'golem.index', skills: ['ci['], best: '<C-x>6X' }, 'Change what is inside the brackets to "0".', 'grid[row + 1][col]', 'grid[0][col]', 'ci[0<Esc>', at(0, 6)),
    edit({ id: 'golem.title', skills: ["ci'"] }, 'Swap in a new title.', "title = 'Untitled'", "title = 'Glyphwalker'", "ci'Glyphwalker<Esc>"),
    edit({ id: 'golem.prefix', skills: ['dt'] }, 'Delete up to (not including) the colon.', 'old stale prefix: value', ': value', 'dt:'),
    // xp waits for Paren, who teaches p
    edit({ id: 'golem.nmae', skills: ['xp', 'l'] }, 'Two letters swapped places in "name".', 'nmae: Blink', 'name: Blink', 'lxp'),
  ],
};

/* ---------- reach challenges are generated, with par found by search ---------- */

export const REACH_TEXTS = [
  'the quick brown fox\njumps over the lazy dog\nand runs back home',
  'let x = 10;\nlet total = x * 2;\nprint(total);',
  'Roses are red\nViolets are blue\nVim is a tool\nAnd so are you',
  'def greet(name):\n    print("hi", name)\n\ngreet("blink")',
  'one two three four\nfive six seven\neight nine ten eleven',
  'SELECT name, age\nFROM users\nWHERE age > 30\nORDER BY name;',
  'if (ready) {\n  launch(rocket);\n} else {\n  wait(1000);\n}',
  'north east south west\nup down left right\nfire water earth air',
  'pack the lamp\nfill the flask\nwake the owl',
  'const gate = open(key);\nif (!gate) retry();',
  'name = "Blink"\nhearts = 3\nboots = true',
  'The mill wheel turns\nwhile the river hums\nand the miller naps',
  'fn leap(n: u8) -> u8 {\n    n * 2\n}',
  '[rune]\nglyph = "w"\npower = 2',
  '- rope\n- lantern\n- bread\n- map',
  'while (torch > 0) {\n  torch--;\n  walk();\n}',
  'Seven owls on a wire,\none of them asleep.',
  'SELECT hero, gold\nFROM ledger\nWHERE gold > 100;',
  'git add map.txt\ngit commit -m "door"',
  '<li class="rune">w</li>\n<li class="rune">b</li>',
  'total = 0\nfor n in steps:\n    total += n',
  'mire: deep\nwood: dark\npeak: cold',
  'if gold >= price then\n  buy(item)\nend',
  'echo "north"\ncd caves/\nls -a',
  '{ "x": 4, "y": 9,\n  "z": 0 }',
  'Blink jumps the creek\nand lands on a mossy stone.',
  'map.set("door", open);\nmap.get("door");',
  'func main() {\n    go walk()\n}',
  '.lamp { glow: 3; }\n.door { creak: 1; }',
  'red, green, blue\ncyan, amber, plum',
  'case "w": leap(1); break;\ncase "b": back(1); break;',
  'The ferry bell rang twice;\nnobody came to the pier.',
];

export const KEYS_BASIC = ['h', 'j', 'k', 'l', 'w', 'b', 'e'];
export const KEYS_LINE = [...KEYS_BASIC, '0', '$', '^', 'gg', 'G'];
export const KEYS_ALL = [...KEYS_LINE, 'f', 't', 'F', 'T', 'W', 'B', 'E', '}', '{'];

/** Search, a motion the Searchlight teaches out here and Lumen in a buffer, both beside the Grep Eels. */
const SEARCH: ReadonlySet<string> = new Set(['/', '?', 'n', 'N', '*', '#']);
/** The motions the world teaches with runes (KEYS_ALL and search): a battle may only ask for the ones found. */
const RUNE_MOTIONS: ReadonlySet<string> = new Set([...KEYS_ALL, ...SEARCH]);

/**
 * The motions a teaching solution may type for a hero who knows `knows` (an adventure's runes): every rune motion
 * found so far, and every motion no rune gates (`ge`, `+`, `%`). `search` frees search too, for the eels' own
 * rounds, which Lumen teaches before the Searchlight may be found. Undefined without `knows`: the Arena and the
 * Gauntlet allow everything.
 */
export function runeMotions(knows?: (key: string) => boolean, search = false): ((motion: string) => boolean) | undefined {
  return knows && ((m) => !RUNE_MOTIONS.has(m) || (search && SEARCH.has(m)) || knows(m));
}

/** Can the challenge's teaching solution (its par, ghost demo and hints) be typed with only these motions? */
export function taught(c: Challenge, motions?: (motion: string) => boolean): boolean {
  if (!motions || c.kind !== 'edit') return true;
  return motionsOf(c.text, c.cursor, c.solution)?.every(motions) ?? true;
}

/**
 * Motions a count multiplies. A reach search tries each of them with a count too (`5j`, `3w`), because that is
 * how a fluent player moves and what the Elder teaches first: `3l` beats `l l l`. A par line or a ghost demo
 * built from bare steps would teach the very habit the game sets out to break.
 */
const COUNTABLE = new Set(['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E']);
/** Word motions are tried with counts up to this; a step is tried with every count that stays in the text. */
const WORD_COUNT_MAX = 9;

/** The largest count worth trying for a countable motion from `p`: a step never needs more than the room to the edge. */
function countRoom(k: string, p: Pos, lines: readonly string[]): number {
  switch (k) {
    case 'h':
      return p.col;
    case 'l':
      return lines[p.row].length - 1 - p.col;
    case 'k':
      return p.row;
    case 'j':
      return lines.length - 1 - p.row;
    default:
      return WORD_COUNT_MAX;
  }
}

/**
 * Cheapest route from one cell to another using only `keys` (each countable one with a count as well), found
 * by uniform-cost search over key counts. Returns the route as a list of commands (`['2k', '5l']`), or null.
 */
export function reachRoute(text: string, from: Pos, to: Pos, keys: readonly string[], maxCost = 9): string[] | null {
  const lines = text.split('\n');
  const id = (p: Pos) => p.row * 1000 + p.col;
  const best = new Map<number, { cost: number; seq: string[] }>();
  best.set(id(from), { cost: 0, seq: [] });
  // costs are tiny integers, so buckets beat a heap
  const buckets: Pos[][] = Array.from({ length: maxCost + 4 }, () => []);
  buckets[0].push(from);
  for (let cost = 0; cost <= maxCost; cost++) {
    for (const p of buckets[cost]) {
      const cur = best.get(id(p))!;
      if (cur.cost !== cost) continue;
      if (p.row === to.row && p.col === to.col) return cur.seq;
      const actions: string[] = [];
      for (const k of keys) {
        if ('ftFT'.includes(k) && k.length === 1) {
          const chars = new Set(lines[p.row].replace(/\s/g, ''));
          for (const c of chars) actions.push(k + (c === '<' ? '<lt>' : c));
        } else actions.push(k);
      }
      // bare motions first, so a tie keeps the plain key (`w`, not `1w`)
      for (const k of keys) if (COUNTABLE.has(k)) for (let n = 2; n <= countRoom(k, p, lines); n++) actions.push(`${n}${k}`);
      for (const a of actions) {
        const c2 = cost + parseKeys(a).length;
        if (c2 > maxCost) continue;
        const v = new Vim({ text, cursor: p, readonly: true });
        const r = v.feedKeys(a);
        if (r.bell || v.mode !== 'normal') continue;
        const q = { row: v.cursor.row, col: v.cursor.col };
        if (q.row === p.row && q.col === p.col) continue;
        const prev = best.get(id(q));
        if (!prev || prev.cost > c2) {
          best.set(id(q), { cost: c2, seq: [...cur.seq, a] });
          buckets[c2].push(q);
        }
      }
    }
  }
  return null;
}

/** `reachRoute` as one string of keys (`2k5l`), or null. */
export function shortestKeys(text: string, from: Pos, to: Pos, keys: readonly string[], maxCost = 9): string | null {
  return reachRoute(text, from, to, keys, maxCost)?.join('') ?? null;
}

/** A count of two digits or more: hard to read off the screen, so a generated weak point never asks for one. */
const LONG_COUNT = /^\d{2,}/;

export function makeReach(keys: readonly string[], r: () => number = Math.random): Challenge {
  for (let attempt = 0; attempt < 40; attempt++) {
    const text = pick(REACH_TEXTS, r);
    const lines = text.split('\n');
    const pickCell = (): Pos => {
      for (;;) {
        const row = Math.floor(r() * lines.length);
        if (!lines[row].length) continue;
        const col = Math.floor(r() * lines[row].length);
        if (lines[row][col] !== ' ') return { row, col };
      }
    };
    const from = pickCell();
    const goal = pickCell();
    if (Math.abs(from.row - goal.row) + Math.abs(from.col - goal.col) < 4) continue;
    const route = reachRoute(text, from, goal, keys, 7);
    if (!route || route.some((a) => LONG_COUNT.test(a))) continue;
    const seq = route.join('');
    const n = parseKeys(seq).length;
    if (n < 2) continue;
    // the search treats every cell as a fresh start; make sure the route really works when typed in one go
    const v = new Vim({ text, cursor: from, readonly: true });
    v.feedKeys(seq);
    if (v.cursor.row !== goal.row || v.cursor.col !== goal.col) continue;
    return { kind: 'reach', prompt: 'Strike the weak point! Move the cursor onto it.', text, cursor: from, goal, solution: seq };
  }
  // extremely unlikely fallback
  return { kind: 'reach', prompt: 'Strike the weak point!', text: 'one two three', cursor: at(0, 0), goal: at(0, 8), solution: 'ww' };
}

/* ---------- enemies ---------- */

export interface EnemyDef {
  kind: BugKind;
  name: string;
  wardenName: string;
  hp: number;
  wardenHp: number;
  /** seconds = base + perKey * par */
  timeBase: number;
  timePerKey: number;
  taunt: string;
  /** The fight's track; 'boss' also gives the fight the boss sky. */
  music: 'battle' | 'boss';
  /** A warden's own theme, played instead of `music` when the warden fights (the sky still follows `music`). */
  wardenMusic?: MusicName;
}

export const ENEMIES: Record<BugKind, EnemyDef> = {
  slime: { kind: 'slime', name: 'Glitch Slime', wardenName: 'Elder Glitch', hp: 3, wardenHp: 5, timeBase: 5, timePerKey: 1.5, taunt: 'It wobbles menacingly.', music: 'battle' },
  beetle: { kind: 'beetle', name: 'Typo Beetle', wardenName: 'Queen Typo', hp: 4, wardenHp: 6, timeBase: 7, timePerKey: 1.7, taunt: 'It chews on a vowel.', music: 'battle' },
  wraith: { kind: 'wraith', name: 'Line Wraith', wardenName: 'The Null Wraith', hp: 4, wardenHp: 7, timeBase: 7, timePerKey: 1.7, taunt: 'It hisses in trailing whitespace.', music: 'battle' },
  golem: { kind: 'golem', name: 'Bracket Golem', wardenName: 'Bracket Golem', hp: 5, wardenHp: 7, timeBase: 7, timePerKey: 1.6, taunt: 'Its brackets do not match.', music: 'battle' },
  klik: { kind: 'klik', name: 'King Klik', wardenName: 'King Klik', hp: 14, wardenHp: 14, timeBase: 6, timePerKey: 1.4, taunt: '"Just use the mouse like everybody else!"', music: 'boss' },
  // Act II families: each one is built around a skill (counts, the dot, search, macros, registers)
  crab: { kind: 'crab', name: 'Tally Crab', wardenName: 'Grand Tally', hp: 5, wardenHp: 8, timeBase: 7, timePerKey: 1.6, taunt: 'It clicks its claws, counting every key you press.', music: 'battle' },
  cricket: { kind: 'cricket', name: 'Echo Cricket', wardenName: 'The Chorus', hp: 5, wardenHp: 8, timeBase: 7, timePerKey: 1.6, taunt: 'It repeats itself. It repeats itself.', music: 'battle' },
  eel: { kind: 'eel', name: 'Grep Eel', wardenName: 'Deep Grep', hp: 5, wardenHp: 8, timeBase: 7, timePerKey: 1.6, taunt: 'It slips between the lines.', music: 'battle' },
  wasp: { kind: 'wasp', name: 'Loop Wasp', wardenName: 'Queen Recursa', hp: 5, wardenHp: 8, timeBase: 7, timePerKey: 1.6, taunt: 'It buzzes the same pattern, again and again.', music: 'battle' },
  owl: { kind: 'owl', name: 'Cipher Owl', wardenName: 'The Archivist', hp: 6, wardenHp: 10, timeBase: 7, timePerKey: 1.6, taunt: 'It hoards everything you yank.', music: 'boss', wardenMusic: 'archivist' },
  // Act III families: each one is built around a command-line or selection skill
  spider: { kind: 'spider', name: 'Lattice Spider', wardenName: 'The Weaver', hp: 6, wardenHp: 9, timeBase: 8, timePerKey: 1.5, taunt: 'It strings a web across three columns at once.', music: 'battle' },
  // the burrow and shift crafts run longest (median 18 and 19 keys a round): five rounds keep those fights the
  // length of the Undertext's later ones (about 90 keys on Medium) instead of peaking mid-act
  mole: { kind: 'mole', name: 'Range Mole', wardenName: 'Old Burrow', hp: 5, wardenHp: 9, timeBase: 8, timePerKey: 1.5, taunt: 'It tunnels from line to line without looking.', music: 'battle' },
  shifter: { kind: 'shifter', name: 'Glyph Shifter', wardenName: 'The Changeling', hp: 5, wardenHp: 9, timeBase: 8, timePerKey: 1.5, taunt: 'Every word it touches turns into another.', music: 'battle' },
  toad: { kind: 'toad', name: 'Glob Toad', wardenName: 'Great Glob', hp: 6, wardenHp: 9, timeBase: 8, timePerKey: 1.5, taunt: 'It swallows every line that matches.', music: 'battle' },
  automaton: { kind: 'automaton', name: 'Norm Automaton', wardenName: 'The Foreman', hp: 6, wardenHp: 10, timeBase: 8, timePerKey: 1.5, taunt: 'It repeats one motion forever, perfectly.', music: 'battle' },
  overwriter: { kind: 'overwriter', name: 'The Overwriter', wardenName: 'The Overwriter', hp: 16, wardenHp: 16, timeBase: 7, timePerKey: 1.3, taunt: '"Everything you wrote can be replaced. :%d"', music: 'boss', wardenMusic: 'overwriter' },
};

/** The forge level of each tier's generated rounds: what that region has taught (see ForgeRequest.level). */
export const FORGE_LEVEL: Record<Tier, 1 | 2 | 3> = { beetle: 1, wraith: 2, golem: 3 };

/** The skill each Act II and Act III enemy drills: most of its rounds are forged from that family. */
export const FAMILY_OF: Readonly<Partial<Record<BugKind, Family>>> = {
  crab: 'counts', cricket: 'dot', eel: 'search', wasp: 'macro', owl: 'register',
  spider: 'selection', mole: 'ranges', shifter: 'substitution', toad: 'global', automaton: 'normal',
};

/** Act III's families in the order the Undertext's regions teach them; The Overwriter deals them all, in turn. */
export const UNDERTEXT: readonly Family[] = ['selection', 'ranges', 'substitution', 'global', 'normal'];

/** Every third edit round is forged; the first two are always hand-written. */
const FORGE_EVERY = 3;

/**
 * An endless supply of challenges appropriate to one enemy. Act I enemies deal hand-written items first,
 * never repeating one until the tier's bank is used up, with forged challenges mixed in for variety. Act II
 * and Act III enemies forge most rounds from their own family and mix in a review of what came before (an
 * earlier family, a bank item, a reach); The Overwriter deals every Act III family in turn. A bank item stands
 * in whenever the forge has nothing to offer.
 * `knows` (an adventure's runes) keeps every round to the motions the hero has found: a weak point is never
 * reached, and a repair never demonstrated, hinted or judged against a par line, with a motion the road has not
 * taught yet. A bank item that needs one waits until its rune is found; the forge routes around it.
 */
export function challengeDeck(kind: BugKind, warden: boolean, r: () => number = Math.random, knows?: (key: string) => boolean): () => Challenge {
  const queues: Partial<Record<Tier, Challenge[]>> = {};
  const dealt: Record<Tier, number> = { beetle: 0, wraith: 0, golem: 0 };
  let n = 0;
  const seed = () => Math.floor(r() * 2 ** 32);
  const motions = runeMotions(knows);
  const memo = new Map<Challenge, boolean>();
  const fits = (c: Challenge): boolean => {
    let ok = memo.get(c);
    if (ok === undefined) memo.set(c, (ok = taught(c, motions)));
    return ok;
  };
  const reach = (keys: readonly string[]) => makeReach(knows ? keys.filter(knows) : keys, r);
  const bank = (tier: Tier): Challenge => {
    let q = queues[tier];
    // what the hero cannot type yet stays out; once only that is left, a fresh shuffle deals what fits again
    if (!q?.some(fits)) q = queues[tier] = shuffle(EDITS[tier], r);
    for (let i = q.length - 1; i >= 0; i--) if (fits(q[i])) return q.splice(i, 1)[0];
    // no item of the tier fits (no adventure gets here): deal one anyway rather than nothing
    return q.pop()!;
  };
  const edit = (tier: Tier): Challenge => {
    if (++dealt[tier] % FORGE_EVERY === 0) {
      const forged = forgeChallenge({ seed: seed(), level: FORGE_LEVEL[tier], motions });
      if (forged) return forged;
    }
    return bank(tier);
  };
  const searching = runeMotions(knows, true);
  const family = (f: Family, fallback: Tier): Challenge => {
    // A miss is rare (a seed whose every try failed): another seed nearly always fits before the bank must.
    for (let i = 0; i < 3; i++) {
      const forged = forgeChallenge({ seed: seed(), level: FAMILY_LEVEL[f], families: [f], motions: f === 'search' ? searching : motions });
      if (forged) return forged;
    }
    return bank(fallback);
  };
  return () => {
    n++;
    switch (kind) {
      case 'slime':
        // the very first weak point is reached with counted steps alone, as the Elder taught
        return reach(warden ? KEYS_BASIC : KEYS_BASIC.slice(0, n <= 1 ? 4 : 7));
      case 'beetle':
        return n % 4 === 0 ? reach(KEYS_BASIC) : edit('beetle');
      case 'wraith':
        return n % 5 === 0 ? reach(KEYS_LINE) : edit('wraith');
      case 'golem':
        return n % 5 === 0 ? reach(KEYS_ALL) : edit('golem');
      case 'klik': {
        // the king cycles through everything you have learned
        const phase = (n - 1) % 4;
        if (phase === 0) return reach(KEYS_ALL);
        return edit(phase === 1 ? 'beetle' : phase === 2 ? 'wraith' : 'golem');
      }
      // Act II: a warden deals only its own family; the others review now and then.
      case 'crab':
        if (warden) return family('counts', 'wraith');
        return n % 5 === 0 ? reach(KEYS_LINE) : n % 3 === 0 ? edit('wraith') : family('counts', 'wraith');
      case 'cricket':
        if (warden) return family('dot', 'wraith');
        return n % 5 === 0 ? reach(KEYS_ALL) : n % 4 === 0 ? family('counts', 'wraith') : family('dot', 'wraith');
      case 'eel':
        if (warden) return family('search', 'golem');
        return n % 4 === 0 ? family('dot', 'golem') : n % 7 === 0 ? edit('golem') : family('search', 'golem');
      case 'wasp':
        if (warden) return family('macro', 'golem');
        return n % 3 === 0 ? family(n % 2 ? 'dot' : 'search', 'golem') : family('macro', 'golem');
      case 'owl':
        if (warden) return family('register', 'golem');
        return n % 3 === 0 ? (n % 2 ? edit('golem') : family('macro', 'golem')) : family('register', 'golem');
      // Act III: every fourth round reviews what the road taught before (the last region, or an Act II skill).
      case 'spider':
        if (warden) return family('selection', 'golem');
        return n % 4 === 0 ? family(n % 8 ? 'dot' : 'macro', 'golem') : family('selection', 'golem');
      case 'mole':
        if (warden) return family('ranges', 'golem');
        return n % 4 === 0 ? family(n % 8 ? 'selection' : 'counts', 'golem') : family('ranges', 'golem');
      case 'shifter':
        if (warden) return family('substitution', 'golem');
        return n % 4 === 0 ? family(n % 8 ? 'ranges' : 'search', 'golem') : family('substitution', 'golem');
      case 'toad':
        if (warden) return family('global', 'golem');
        return n % 4 === 0 ? family(n % 8 ? 'substitution' : 'ranges', 'golem') : family('global', 'golem');
      case 'automaton':
        if (warden) return family('normal', 'golem');
        return n % 4 === 0 ? family(n % 8 ? 'global' : 'macro', 'golem') : family('normal', 'golem');
      case 'overwriter':
        // the final boss turns every page of the Undertext: one family after another
        return family(UNDERTEXT[(n - 1) % UNDERTEXT.length], 'golem');
    }
  };
}
