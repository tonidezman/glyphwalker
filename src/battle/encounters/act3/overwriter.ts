/**
 * THE OVERWRITER, Act III's final boss: the text of the world itself, unwritten in four phases. The Unweaving
 * (blocks and ranges), The Purge (`:s` and `:g`), The Assembly Line (`:normal` and a counted macro, with a
 * text object from Act I and a search-and-dot from Act II) and Its Best Line, a race against its ghost typing
 * the shortest line known. Four wounds a phase: sixteen in all. All text is original.
 */
import type { BossFile } from '../types';
import { at, lines } from './craft';

const RULE = '======================';

/* ---------- phase 1: the unweaving (blocks and line ranges) ---------- */

const MEADOW = ['grass and clover', 'clover and grass', 'grass and thistle', 'thistle and grass'];
const RIVER = ['reeds', 'cold water', 'a heron, waiting', 'stones'];
const STATIC = ['#%&@ OVERWRITTEN @&%#', '##%%&&@@ OVERWRITTEN', 'OVERWRITTEN @@&&%%##'];
const HAMLET = 'three houses and a mill';

/* ---------- phase 2: the purge (substitution and :global) ---------- */

const SIGNS: [string, string][] = [
  ['meadow', 'hamlet'],
  ['hamlet', 'river'],
  ['river', 'wood'],
  ['wood', 'hill'],
];
const WOOD = (tree: string) => [`${tree} by the path`, 'ashes of an old fire', `an ${tree} and an ${tree} sapling`];
const HILL = ['the hill is high', 'sheep on the slope', 'a cairn at the top'];

/* ---------- phase 3: the assembly line (:normal, a counted macro, and two old tricks) ---------- */

const LAWS = ['keep the well clean', 'share the bread', 'mind the lantern', 'greet the stranger'];
const MILES = (n: number) => Array.from({ length: n }, (_, i) => `milestone ${i + 1}`);
const BELL = (w: string) => [`the bell is ${w}`, `the rope is ${w}`, `the ringer is ${w}`];

/* ---------- phase 4: its best line (everything, against its ghost) ---------- */

const TITLE = 'THE WORLD - THE LAST PAGE';
const GATES = (s: string) => [`north gate: ${s}`, `south gate: ${s}`, `east gate:  ${s}`, `west gate:  ${s}`];
const PEOPLE = ['blink the cursor-knight', 'quill the scribe', 'wren the gardener'];
const PROMISES = ['- keep the text whole', '- write it down', '- never :%d the world'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export const THE_OVERWRITER: BossFile = {
  id: 'boss-the-overwriter',
  file: 'world.txt',
  skills: ['<C-v>', ':m', ':d', ':s', ':%s', ':g', ':norm', 'vis.block', 'ex.range', 'ex.sub', 'ex.global', 'ex.normal'],
  phases: [
    {
      kind: 'edit',
      intro: { title: 'The Unweaving', line: '"Columns first. Then whole lines. Then you."' },
      prompt: 'The Overwriter unweaves the world: two columns a block repairs, a buried hamlet, three lines of static.',
      text: lines(
        'THE WORLD - AS WRITTEN',
        RULE,
        'the meadow:',
        ...MEADOW,
        'the river:',
        ...RIVER,
        'the ruins:',
        ...STATIC,
        'the hamlet:',
        RULE,
        'under the world:',
        HAMLET,
      ),
      target: lines(
        'THE WORLD - AS WRITTEN',
        RULE,
        'the meadow:',
        ...MEADOW.map((l) => `| ${l}`),
        'the river:',
        ...RIVER.map((l) => `${l} ~~`),
        'the ruins:',
        'the hamlet:',
        HAMLET,
        RULE,
        'under the world:',
      ),
      cursor: at(0, 0),
      wounds: [
        { name: 'a meadow without its fence', at: MEADOW[0], fix: '<C-v>3jI| <Esc>', heal: MEADOW.map((l) => `| ${l}`) },
        { name: 'a river without its banks', at: RIVER[0], fix: '<C-v>3j$A ~~<Esc>', heal: RIVER.map((l) => `${l} ~~`) },
        { name: 'three lines of static', at: STATIC[0], fix: ':.,+2d<CR>', heal: ['the ruins:', 'the hamlet:'] },
        { name: 'a hamlet buried under the world', at: 'the hamlet:', fix: ':20m.<CR>', heal: ['the hamlet:', HAMLET, RULE] },
      ],
      solution: '3j<C-v>3jI| <Esc>5j<C-v>3j$A ~~<Esc>:20m17<CR>:14,16d<CR>',
    },
    {
      kind: 'edit',
      intro: { title: 'The Purge', line: '"Every name you gave this land, I rename. Every line that matches, I swallow."' },
      prompt: 'It purges the names: turned signs, renamed oaks, an erased road, a hill marked for deletion.',
      text: lines(
        'THE WORLD - SIGNS AND NAMES',
        '===========================',
        'signposts:',
        ...SIGNS.map(([a, b]) => `${b} <- ${a}`),
        'the wood:',
        ...WOOD('ash'),
        'the old road:',
        'XXXX ERASED XXXX',
        'cobbles, worn smooth',
        'XXXX ERASED AGAIN XXXX',
        'a milestone: 3 leagues',
        'the hill:',
        ...HILL.map((l) => `${l} (deleted)`),
      ),
      target: lines(
        'THE WORLD - SIGNS AND NAMES',
        '===========================',
        'signposts:',
        ...SIGNS.map(([a, b]) => `${a} -> ${b}`),
        'the wood:',
        ...WOOD('oak'),
        'the old road:',
        'cobbles, worn smooth',
        'a milestone: 3 leagues',
        'the hill:',
        ...HILL,
      ),
      cursor: at(0, 0),
      wounds: [
        { name: 'four signposts pointing the wrong way', at: 'hamlet <- meadow', fix: ':%s/\\(\\w\\+\\) <- \\(\\w\\+\\)/\\2 -> \\1/<CR>', heal: SIGNS.map(([a, b]) => `${a} -> ${b}`) },
        { name: 'oaks renamed ash', at: 'ash by the path', fix: ':%s/\\<ash\\>/oak/g<CR>', heal: WOOD('oak') },
        { name: 'an old road erased', at: 'XXXX ERASED XXXX', fix: ':g/XXXX/d<CR>', heal: ['the old road:', 'cobbles, worn smooth', 'a milestone: 3 leagues', 'the hill:'] },
        { name: 'a hill marked for deletion', at: 'the hill is high (deleted)', fix: ':s/ (deleted)//<CR>g&', heal: ['the hill:', ...HILL] },
      ],
      solution: ':%s/\\(\\w\\+\\) <- \\(\\w\\+\\)/\\2 -> \\1/<CR>:%s/\\<ash\\>/oak/g<CR>:g/XXXX/d<CR>:16s/ (deleted)//<CR>g&',
    },
    {
      kind: 'edit',
      intro: { title: 'The Assembly Line', line: '"I learned your oldest tricks. Watch me run them on every line."' },
      prompt: 'It runs your old tricks on the hamlet: `:normal` the laws, count the milestones, then a text object and the dot.',
      text: lines('THE WORLD - THE HAMLET', RULE, 'laws:', ...LAWS, 'milestones:', ...MILES(1), 'the gate:', 'name = "????"', 'motto = "keys, not clicks"', 'the bell tower:', ...BELL('lost'), RULE),
      target: lines(
        'THE WORLD - THE HAMLET',
        RULE,
        'laws:',
        ...LAWS.map((l) => `${l}.`),
        'milestones:',
        ...MILES(4),
        'the gate:',
        'name = "Blink"',
        'motto = "keys, not clicks"',
        'the bell tower:',
        ...BELL('found'),
        RULE,
      ),
      cursor: at(0, 0),
      wounds: [
        { name: 'four laws left unfinished', at: LAWS[0], fix: ':.,+3norm A.<CR>', heal: ['laws:', ...LAWS.map((l) => `${l}.`), 'milestones:'] },
        { name: 'one milestone where four should stand', at: 'milestone 1', fix: 'qqyyp<C-a>q2@q', heal: ['milestones:', ...MILES(4), 'the gate:'] },
        { name: 'a name scratched out of the gate', at: 'name = "????"', fix: 'ci"Blink<Esc>', heal: ['the gate:', 'name = "Blink"'] },
        { name: 'a bell tower where everything is lost', at: 'the bell is lost', fix: '/lost<CR>cwfound<Esc>n.n.', heal: BELL('found') },
      ],
      solution: ':4,7norm A.<CR>2+qqyyp<C-a>q2@q2+ci"Blink<Esc>/lost<CR>cwfound<Esc>n.n.',
    },
    {
      kind: 'edit',
      intro: { title: 'Its Best Line', line: '":%d is three keys and a return. Can you write faster than I erase?"' },
      prompt: 'Its ghost types its best line. Raise the title, open the gates, name the people, keep the promises.',
      ghost: true,
      text: lines(RULE, 'the gates:', ...GATES('XX'), TITLE, 'the people:', ...PEOPLE, 'the promises:', ...PROMISES, RULE),
      target: lines(TITLE, RULE, 'the gates:', ...GATES('ok'), 'the people:', ...PEOPLE.map(cap), 'the promises:', ...PROMISES.map((p) => `${p}!`), RULE),
      cursor: at(0, 0),
      wounds: [
        { name: 'a title sunk into the page', at: TITLE, fix: ':m0<CR>', heal: [TITLE, RULE] },
        { name: 'four gates crossed shut', at: GATES('XX')[0], fix: '$h<C-v>3jlcok<Esc>', heal: ['the gates:', ...GATES('ok')] },
        { name: 'three names without their capitals', at: PEOPLE[0], fix: ':.,+2s/^./\\u&/<CR>', heal: PEOPLE.map(cap) },
        { name: 'three promises spoken too softly', at: PROMISES[0], fix: ':g/^- /norm A!<CR>', heal: PROMISES.map((p) => `${p}!`) },
      ],
      solution: ':7m0<CR>4G$h<C-v>3jlcok<Esc>:9,11s/^./\\u&/<CR>:g/^- /norm A!<CR>',
      best: ':7m0<CR>4G$h<C-v>3jlcok<Esc>9G<C-v>2j~13G<C-v>2j$A!<Esc>',
    },
  ],
};
