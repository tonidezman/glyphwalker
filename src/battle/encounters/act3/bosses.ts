/**
 * Act III's warden files. Each warden wounds a whole file the way its family teaches: The Weaver with columns a
 * block repairs, Old Burrow with lines buried far from home, The Changeling with rewrites only `:s` makes in one
 * go, Great Glob with lines a `:g` finds, and The Foreman with chores `:normal` and counted macros run. Every
 * wound sits in a section of its own, so its heal run appears only when it is closed; every warden's last phase
 * is a race against its ghost. All text is original; tests replay every solution and every wound's fix.
 */
import type { BossFile } from '../types';
import { at, lines } from './craft';
import { THE_OVERWRITER } from './overwriter';

/* ---------- The Weaver: a pattern book (Visual blocks) ---------- */

const RINGS = (c: string) => [1, 2, 3, 4].map((n) => `ring ${n}: o-o-o${c}o-o-o`);
const FRAME = ['spin north anchor', 'spin east anchor', 'spin south anchor', 'spin west anchor'];
const RADII = ['r1 = hub to rim', 'r2 = hub to the high corner', 'r3 = hub to rim, doubled', 'r4 = hub to the gutter'];

const book = (frame: string[], radii: string[], rings: string[]) =>
  lines('THE GREAT WEB - PATTERN BOOK', '============================', 'frame threads:', ...frame, 'radial threads:', ...radii, 'spiral threads:', ...rings, '============================', 'signed: The Weaver');

const WEAVERS = [
  ['weft', 'spins the frame'],
  ['warp', 'lays the radii'],
  ['loom', 'winds the spiral'],
  ['reed', 'beats it tight'],
];
const STEPS = ['find the tear', 'tie a bridge thread', 'spin across the gap', 'glue the knots'];
const KNOTS = [
  ['knot 1', 'tight'],
  ['knot 2', 'firm'],
  ['knot 3', 'slack'],
  ['knot 4', 'snug'],
];

const repairs = (upper: boolean, indent: string, bar: string) =>
  lines(
    'THE GREAT WEB - REPAIRS',
    '=======================',
    'weavers:',
    ...WEAVERS.map(([w, d]) => `${upper ? w.toUpperCase() : w} - ${d}`),
    'steps:',
    ...STEPS.map((s) => indent + s),
    'knots:',
    ...KNOTS.map(([k, s]) => `${k} ${bar} ${s}`),
    '=======================',
  );

export const THE_WEAVER: BossFile = {
  id: 'boss-the-weaver',
  file: 'great-web.txt',
  skills: ['<C-v>', 'vis.block', 'vis.reselect', 'vis.line', 'vis.other-end'],
  phases: [
    {
      kind: 'edit',
      prompt: 'The Weaver unpicks three columns of its pattern book. Each wants one block.',
      text: book(FRAME, RADII, RINGS('~')),
      target: book(
        FRAME.map((l) => `| ${l}`),
        RADII.map((l) => `${l};`),
        RINGS('-'),
      ),
      cursor: at(0, 0),
      wounds: [
        { name: 'four unthreaded frame lines', at: FRAME[0], fix: '<C-v>3jI| <Esc>', heal: FRAME.map((l) => `| ${l}`) },
        { name: 'four radii without an end', at: RADII[0], fix: '<C-v>3j$A;<Esc>', heal: RADII.map((l) => `${l};`) },
        { name: 'a column of tears in the rings', at: RINGS('~')[0], fix: 'f~<C-v>3jr-', heal: RINGS('-') },
      ],
      solution: '3j<C-v>3jI| <Esc>5j<C-v>3j$A;<Esc>5+f~<C-v>3jr-',
    },
    {
      kind: 'edit',
      prompt: 'The Weaver races you with its ghost: shout the weavers, push the steps in twice, and bar the knots.',
      ghost: true,
      text: repairs(false, '', ':'),
      target: repairs(true, '    ', '|'),
      cursor: at(0, 0),
      wounds: [
        { name: 'four whispered weavers', at: 'weft - spins the frame', fix: '<C-v>3j3lU', heal: WEAVERS.map(([w, d]) => `${w.toUpperCase()} - ${d}`) },
        { name: 'four steps flat against the wall', at: STEPS[0], fix: 'V3j>gv>', heal: STEPS.map((s) => `    ${s}`) },
        // the hint sends a knight to the slack knot, in the middle of the column: from there `o` grows the block both ways
        { name: 'a column of loose knots', at: 'knot 3 : slack', fix: 'f:<C-v>jo2kr|', heal: KNOTS.map(([k, s]) => `${k} | ${s}`) },
      ],
      solution: '3j<C-v>3j3lU5jV3j>gv>5+f:<C-v>3jr|',
      best: '3j<C-v>3j3lU5jV3j>.5+f:<C-v>3jr|',
    },
  ],
};

/* ---------- Old Burrow: a map of the warren (line ranges, :m and :t) ---------- */

const MOTTO = 'dig deep, dig quiet';
const RULE = '==============================';
const TITLE_FLOOD = 'OLD BURROW - THE WARREN AFTER THE FLOOD';
const EAST = ['  the drying room', '  the sleeping hall', '  the nest of moss'];
const NORTH = ['north wing:', '  the larder', '  the worm pit'];
const TUNNELS_TITLE = 'OLD BURROW - THE DEEP TUNNELS';
const TUNNEL_RULE = '------------------------------';

export const OLD_BURROW: BossFile = {
  id: 'boss-old-burrow',
  file: 'warren.txt',
  skills: [':m', ':t', ':d', 'ex.range', 'ex.address', 'ex.move-copy', 'ex.lines'],
  phases: [
    {
      kind: 'edit',
      prompt: 'Old Burrow caved in its own map. Read the line numbers: a range deletes, `:m` moves, `:t` copies.',
      text: lines(
        'OLD BURROW - MAP OF THE WARREN',
        MOTTO,
        RULE,
        'north wing:',
        '  the larder',
        '  the worm pit',
        '### rubble ###',
        '## stones and roots ##',
        '### more rubble ###',
        'south wing:',
        '  the nursery',
        '  the long gallery',
        'east wing:',
        '  the drying room',
        RULE,
        'under the floor:',
        '  the sleeping hall',
        'signed: Old Burrow',
      ),
      target: lines(
        'OLD BURROW - MAP OF THE WARREN',
        MOTTO,
        RULE,
        'north wing:',
        '  the larder',
        '  the worm pit',
        'south wing:',
        '  the nursery',
        '  the long gallery',
        'east wing:',
        '  the sleeping hall',
        '  the drying room',
        RULE,
        'under the floor:',
        'signed: Old Burrow',
        MOTTO,
      ),
      cursor: at(0, 0),
      wounds: [
        { name: 'a hall buried under the floor', at: 'east wing:', fix: ':17m.<CR>', heal: ['east wing:', '  the sleeping hall', '  the drying room'] },
        { name: 'a cave-in of three lines', at: '### rubble ###', fix: ':.,+2d<CR>', heal: ['  the worm pit', 'south wing:'] },
        { name: 'a motto rubbed off the end', at: 'signed: Old Burrow', fix: ':2t$<CR>', heal: ['signed: Old Burrow', MOTTO] },
      ],
      solution: ':2t$<CR>:17m13<CR>:7,9d<CR>',
      best: ':2t$|17m13|7,9d<CR>',
    },
    {
      kind: 'edit',
      prompt: 'Count from where you stand: `:.,+1d` clears two lines, `:m+1` sends one down, `:4t.` copies line 4 here.',
      text: lines(
        TUNNELS_TITLE,
        TUNNEL_RULE,
        'first tunnel:',
        '  roots overhead',
        '  a dry floor',
        'second tunnel:',
        '  a cold draught',
        '~~ fallen earth ~~',
        '~~ loose stones ~~',
        '  a side burrow',
        'third tunnel:',
        '  a dead end',
        '  the old way out',
        'deep end:',
        TUNNEL_RULE,
      ),
      target: lines(
        TUNNELS_TITLE,
        TUNNEL_RULE,
        'first tunnel:',
        '  roots overhead',
        '  a dry floor',
        'second tunnel:',
        '  a cold draught',
        '  a side burrow',
        'third tunnel:',
        '  the old way out',
        '  a dead end',
        'deep end:',
        '  roots overhead',
        TUNNEL_RULE,
      ),
      cursor: at(0, 0),
      wounds: [
        { name: 'a tunnel choked with earth', at: '~~ fallen earth ~~', fix: ':.,+1d<CR>', heal: ['  a cold draught', '  a side burrow'] },
        { name: 'a dead end dug before the way out', at: '  a dead end', fix: ':m+1<CR>', heal: ['third tunnel:', '  the old way out', '  a dead end'] },
        { name: 'a deep end with no roots', at: 'deep end:', fix: ':4t.<CR>', heal: ['deep end:', '  roots overhead', TUNNEL_RULE] },
      ],
      // from the bottom up, so no line number shifts under the next command
      solution: ':4t14<CR>:12m13<CR>:8,9d<CR>',
      best: ':4t14|12m13|8,9d<CR>',
    },
    {
      kind: 'edit',
      prompt: 'Old Burrow races you with its ghost through the flooded warren: send, sink and copy by line number.',
      ghost: true,
      text: lines(RULE, 'east wing:', ...EAST, ...NORTH, 'west wing:', 'south wing:', '  the nursery', TITLE_FLOOD, '  the long gallery'),
      target: lines(TITLE_FLOOD, RULE, 'east wing:', ...EAST, 'west wing:', ...EAST, 'south wing:', '  the nursery', '  the long gallery', ...NORTH),
      cursor: at(0, 0),
      wounds: [
        { name: 'a sunken title', at: TITLE_FLOOD, fix: ':m0<CR>', heal: [TITLE_FLOOD, RULE] },
        { name: 'a wing dug in the wrong place', at: 'north wing:', fix: ':.,+2m$<CR>', heal: ['  the long gallery', ...NORTH] },
        { name: 'an empty wing', at: 'west wing:', fix: ':3,5t.<CR>', heal: ['west wing:', ...EAST, 'south wing:'] },
      ],
      solution: ':3,5t9<CR>:6,8m$<CR>:12m0<CR>',
      best: ':3,5t9|6,8m$|12m0<CR>',
    },
  ],
};

/* ---------- The Changeling: a book of forms (substitution) ---------- */

const PAIRS = [
  ['mouse', 'owl'],
  ['newt', 'hare'],
  ['moth', 'crow'],
  ['toad', 'fox'],
];
const COSTS: [string, number][] = [
  ['a mouse costs', 3],
  ['an owl costs', 12],
  ['a fox costs', 40],
];
const BECAME = ['it is a mouse at noon', 'it is an owl in the barn', 'it is a fox in the snow', 'it is a moth by the lamp'];
const SHADOWS = 'the long shadows';

export const THE_CHANGELING: BossFile = {
  id: 'boss-the-changeling',
  file: 'book-of-forms.txt',
  skills: [':s', ':%s', 'ex.sub', 'ex.sub-special', 'ex.sub-repeat'],
  phases: [
    {
      kind: 'edit',
      prompt: 'The Changeling shifts its book of forms. One `:%s` per wound: whole words, swapped groups, `&`.',
      text: lines(
        'THE CHANGELING - BOOK OF FORMS',
        '==============================',
        'spell:',
        "let form = 'mouse'",
        "form = turn(form, 'owl')",
        'keep(former, form)',
        'pairs:',
        ...PAIRS.map(([a, b]) => `${a}-${b}`),
        'costs:',
        ...COSTS.map(([w, n]) => `${w} ${n} crumbs`),
        '==============================',
      ),
      target: lines(
        'THE CHANGELING - BOOK OF FORMS',
        '==============================',
        'spell:',
        "let shape = 'mouse'",
        "shape = turn(shape, 'owl')",
        'keep(former, shape)',
        'pairs:',
        ...PAIRS.map(([a, b]) => `${b}-${a}`),
        'costs:',
        ...COSTS.map(([w, n]) => `${w} [${n}] crumbs`),
        '==============================',
      ),
      cursor: at(0, 0),
      wounds: [
        {
          name: 'a spell whose form must be a shape',
          at: "let form = 'mouse'",
          fix: ':%s/\\<form\\>/shape/g<CR>',
          heal: ["let shape = 'mouse'", "shape = turn(shape, 'owl')", 'keep(former, shape)'],
        },
        { name: 'four pairs turned back to front', at: 'mouse-owl', fix: ':%s/\\(\\w\\+\\)-\\(\\w\\+\\)/\\2-\\1/<CR>', heal: PAIRS.map(([a, b]) => `${b}-${a}`) },
        { name: 'three costs out of their brackets', at: 'a mouse costs 3 crumbs', fix: ':%s/\\d\\+/[&]/<CR>', heal: COSTS.map(([w, n]) => `${w} [${n}] crumbs`) },
      ],
      solution: ':%s/\\<form\\>/shape/g<CR>:%s/\\(\\w\\+\\)-\\(\\w\\+\\)/\\2-\\1/<CR>:%s/\\d\\+/[&]/<CR>',
    },
    {
      kind: 'edit',
      prompt: 'Its ghost races you: `g&` repeats a `:s` everywhere, `:&&` on one more line, `~` reuses the replacement.',
      ghost: true,
      text: lines(
        'THE CHANGELING - WHAT IT BECAME',
        '===============================',
        ...BECAME,
        'lists:',
        'ears; whiskers; tail',
        'let mask = shift(); wear(mask);',
        'wings; feathers; beak',
        'times:',
        'it hunts at dusk',
        'it sleeps at dawn',
        '===============================',
      ),
      target: lines(
        'THE CHANGELING - WHAT IT BECAME',
        '===============================',
        ...BECAME.map((l) => l.replace(' is ', ' was ')),
        'lists:',
        'ears, whiskers, tail',
        'let mask = shift(); wear(mask);',
        'wings, feathers, beak',
        'times:',
        `it hunts at ${SHADOWS}`,
        `it sleeps at ${SHADOWS}`,
        '===============================',
      ),
      cursor: at(0, 0),
      wounds: [
        { name: 'four lines in the wrong tense', at: BECAME[0], fix: ':s/ is / was /<CR>g&', heal: BECAME.map((l) => l.replace(' is ', ' was ')) },
        { name: 'two lists that lost their commas', at: 'ears; whiskers; tail', fix: ':s/;/,/g<CR>:+2&&<CR>', heal: ['ears, whiskers, tail', 'let mask = shift(); wear(mask);', 'wings, feathers, beak'] },
        { name: 'dusk and dawn, which are one hour now', at: 'it hunts at dusk', fix: `:s/dusk/${SHADOWS}/<CR>:+1s/dawn/~/<CR>`, heal: [`it hunts at ${SHADOWS}`, `it sleeps at ${SHADOWS}`] },
      ],
      solution: `2j:s/ is / was /<CR>g&2j:s/;/,/g<CR>:+2&&<CR>2j:s/dusk/${SHADOWS}/<CR>:+1s/dawn/~/<CR>`,
      best: `:%s/ is / was /<CR>:8s/;/,/g|10&&<CR>:12s/dusk/${SHADOWS}/|13s/dawn/~/<CR>`,
    },
  ],
};

/* ---------- Great Glob: the pond ledger (:global) ---------- */

const PADS = ['pad 1: wide and flat', 'pad 2: cracked down the middle', 'pad 3: home of the old toad'];
const CAUGHT = ['fly, bluebottle', 'pebble, smooth', 'fly, mayfly', 'leaf, soggy', 'twig, small', 'fly, crane fly'];
const RULES = ['no splashing', 'no croaking after dark', 'no eating the newts'];
const ORDER = ['the peepers', 'the bullfrogs', 'the leopard frogs', 'the tree frogs', 'the spadefoots', 'the old toad'].map((s, i) => `${i + 1}. ${s}`);
const BANK = ['newts sit on the left bank', 'toads sit on the left bank', 'newts sing from the left bank'];
const CHORES = ['TODO sweep the lily pads', 'rake the mud', 'TODO feed the tadpoles'];

export const GREAT_GLOB: BossFile = {
  id: 'boss-great-glob',
  file: 'pond-ledger.txt',
  skills: [':g', ':v', ':s', 'ex.global', 'ex.global-cmd'],
  phases: [
    {
      kind: 'edit',
      prompt: 'Great Glob muddies its ledger. One `:g` (or `:v`) per wound finds every line that needs it.',
      text: lines(
        'GREAT GLOB - THE POND LEDGER',
        '============================',
        'lily pads:',
        PADS[0],
        '(splash)',
        PADS[1],
        '(ripple)',
        PADS[2],
        '(bubbles)',
        'catch:',
        ...CAUGHT,
        'rules:',
        ...RULES,
      ),
      target: lines('GREAT GLOB - THE POND LEDGER', '============================', 'lily pads:', ...PADS, 'catch:', ...CAUGHT.filter((l) => l.startsWith('fly')), 'rules:', ...RULES.map((l) => `${l}!`)),
      cursor: at(0, 0),
      wounds: [
        { name: 'three splashes among the lily pads', at: '(splash)', fix: ':g/^(/d<CR>', heal: ['lily pads:', ...PADS, 'catch:'] },
        { name: 'a catch full of litter', at: CAUGHT[0], fix: ':.,+5v/fly/d<CR>', heal: ['catch:', ...CAUGHT.filter((l) => l.startsWith('fly')), 'rules:'] },
        // the bang goes on with a substitution the sweep carries: `:normal` is the Foundry's, not found yet down here
        { name: 'three rules without their bang', at: RULES[0], fix: ':g/^no /s/$/!/<CR>', heal: RULES.map((l) => `${l}!`) },
      ],
      solution: ':g/^(/d<CR>:8,13v/fly/d<CR>:g/^no /s/$/!/<CR>',
    },
    {
      kind: 'edit',
      prompt: 'Great Glob races you with its ghost: turn the running order round, move the newts, copy the chores.',
      ghost: true,
      text: lines('GREAT GLOB - SPRING CHORUS', '==========================', 'running order:', ...[...ORDER].reverse(), 'stage notes:', ...BANK, 'chores:', ...CHORES, 'tomorrow:'),
      target: lines(
        'GREAT GLOB - SPRING CHORUS',
        '==========================',
        'running order:',
        ...ORDER,
        'stage notes:',
        ...BANK.map((l) => (l.includes('newt') ? l.replace('left', 'right') : l)),
        'chores:',
        ...CHORES,
        'tomorrow:',
        ...CHORES.filter((l) => l.startsWith('TODO')),
      ),
      cursor: at(0, 0),
      wounds: [
        { name: 'a running order sung backwards', at: ORDER[5], fix: ':.,+5g/^/m3<CR>', heal: ['running order:', ...ORDER, 'stage notes:'] },
        { name: 'newts on the wrong bank', at: BANK[0], fix: ':g/newt/s/left/right/<CR>', heal: BANK.map((l) => (l.includes('newt') ? l.replace('left', 'right') : l)) },
        { name: 'chores left behind for tomorrow', at: CHORES[0], fix: ':g/TODO/t$<CR>', heal: ['tomorrow:', ...CHORES.filter((l) => l.startsWith('TODO'))] },
      ],
      solution: ':4,9g/^/m3<CR>:g/newt/s/left/right/<CR>:g/TODO/t$<CR>',
    },
  ],
};

/* ---------- The Foreman: foundry orders (:normal and counted macros, under the Foreman's seal) ---------- */

const CALLS = ['light(furnace)', 'melt(iron)', 'pour(mould)', 'cool(casting)', 'stack(gears)'];
const BAYS = (n: number) => Array.from({ length: n }, (_, i) => `bay ${i + 1}: idle`);
const GEARS = ['rusted', 'bent', 'seized', 'cracked', 'dusty'].map((w, i) => [w, `gear-${i + 1}`]);
const NIGHT: [string, string][] = [
  ['weld', 'seams'],
  ['', '(break at midnight)'],
  ['grind', 'edges'],
  ['polish', 'gears'],
  ['', '(the bell is broken)'],
  ['pack', 'crates'],
];
const GAUGES: [string, number][] = [
  ['heat', 400],
  ['steam', 120],
  ['oil', 30],
  ['coal', 75],
];
const MACHINES = ['press(1)', 'lathe(2)', 'drill(3)'];

const night = (fixed: boolean) =>
  lines(
    'THE FOREMAN - NIGHT SHIFT',
    '=========================',
    'tasks:',
    ...NIGHT.map(([t, w]) => (t ? `${t}: ${fixed ? w.toUpperCase() : w}` : w)),
    'gauges:',
    ...GAUGES.map(([g, n]) => `${g} ${fixed ? n + 50 : n}`),
    'machines:',
    ...MACHINES.map((m) => (fixed ? `// ${m}` : m)),
    '=========================',
  );

export const THE_FOREMAN: BossFile = {
  id: 'boss-the-foreman',
  file: 'foundry.txt',
  skills: [':norm', 'ex.normal', 'q', '@', 'mac.repeat', 'mac.robust', 'vis.ex'],
  phases: [
    {
      kind: 'edit',
      prompt: "The Foreman's seal holds in its own file: type only through `:normal`, or with a macro that never types.",
      text: lines('THE FOREMAN - FOUNDRY ORDERS', '============================', 'morning:', ...CALLS, 'bays:', ...BAYS(1), 'gears:', ...GEARS.map((g) => g.join(' ')), '============================'),
      target: lines(
        'THE FOREMAN - FOUNDRY ORDERS',
        '============================',
        'morning:',
        ...CALLS.map((c) => `${c};`),
        'bays:',
        ...BAYS(5),
        'gears:',
        ...GEARS.map(([, g]) => `oiled ${g}`),
        '============================',
      ),
      cursor: at(0, 0),
      wounds: [
        { name: 'five orders without their stop', at: CALLS[0], fix: ':.,+4norm A;<CR>', heal: ['morning:', ...CALLS.map((c) => `${c};`), 'bays:'] },
        { name: 'one bay where five should stand', at: 'bay 1: idle', fix: 'qqyyp<C-a>q3@q', heal: ['bays:', ...BAYS(5), 'gears:'] },
        { name: 'five gears gone stiff', at: 'rusted gear-1', fix: ':norm ciwoiled<CR>:+1,+4norm .<CR>', heal: ['gears:', ...GEARS.map(([, g]) => `oiled ${g}`), '============================'] },
      ],
      solution: ':4,8norm A;<CR>2+qqyyp<C-a>q3@q2+:norm ciwoiled<CR>:+1,+4norm .<CR>',
    },
    {
      kind: 'edit',
      prompt: 'Its ghost races you: shout the tasks with one macro and `:norm @q`, raise every gauge by 50, comment out the machines.',
      ghost: true,
      text: night(false),
      target: night(true),
      cursor: at(0, 0),
      wounds: [
        {
          name: 'four tasks whispered, not shouted',
          at: 'weld: seams',
          fix: 'qq0f:wgUiwq:+1,+5norm @q<CR>',
          heal: NIGHT.map(([t, w]) => (t ? `${t}: ${w.toUpperCase()}` : w)),
        },
        { name: 'four gauges reading low', at: 'heat 400', fix: ':.,+3norm 50<C-v><C-a><CR>', heal: ['gauges:', ...GAUGES.map(([g, n]) => `${g} ${n + 50}`), 'machines:'] },
        { name: 'three broken machines still running', at: MACHINES[0], fix: 'V2j:norm I// <CR>', heal: ['machines:', ...MACHINES.map((m) => `// ${m}`)] },
      ],
      solution: '3jqq0f:wgUiwq:+1,+5norm @q<CR>2+:.,+3norm 50<C-v><C-a><CR>2+V2j:norm I// <CR>',
      best: '3jqq0f:wgUiwq:5,9norm @q<CR>:11,14norm 50<C-v><C-a><CR>:16,18norm I// <CR>',
    },
  ],
};

/** Act III's boss files: the five wardens and the Overwriter. */
export const ACT3_BOSS_FILES = {
  spider: THE_WEAVER,
  mole: OLD_BURROW,
  shifter: THE_CHANGELING,
  toad: GREAT_GLOB,
  automaton: THE_FOREMAN,
  overwriter: THE_OVERWRITER,
} as const satisfies Record<string, BossFile>;
