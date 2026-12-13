/**
 * Glob Toad globs: every line that matches a pattern needs the same thing done to it. `:g/pat/d` deletes them,
 * `:v/pat/d` keeps only them, `:g/pat/normal A;` types keys on each, `:g/pat/m0` stacks them in reverse, and
 * `:g/pat/t$` copies them to the end. Finding and fixing them one by one blows the key budget. All text is
 * original.
 */
import type { Craft } from '../types';
import { craft, lines } from './craft';

const HUNT = [
  'function hunt(fly) {',
  "  log('DEBUG start')",
  '  let tongue = ready()',
  "  log('DEBUG tongue')",
  '  let eyes = open()',
  '  aim(tongue, eyes, fly)',
  "  log('DEBUG aim')",
  '  wait(3)',
  '  if (near(fly)) {',
  "    log('DEBUG near')",
  '    flick(tongue)',
  '    swallow(fly)',
  "    log('DEBUG swallow')",
  '  }',
  "  log('DEBUG end')",
  '  return fly',
  '}',
];

const CATCH = [
  'fly: bluebottle, three caught',
  'moth: too dusty',
  'fly: housefly, five caught',
  'beetle: one, spat out',
  'wasp: no, never again',
  'fly: crane fly, one caught',
  'snail: too slow to bother',
  'fly: mayfly, nine caught',
  'worm: saved for later',
  'dragonfly: far too quick',
  'fly: horsefly, two caught',
  'pebble: swallowed by mistake',
  'butterfly: too pretty to eat',
];

const POND = [
  'let lilies = 12',
  'let reeds = count(bank)',
  'if (lilies > reeds) {',
  '  let shade = lilies - reeds',
  '  rest(shade)',
  '}',
  'let flies = swarm()',
  'for (const fly of flies) {',
  '  let tongue = aim(fly)',
  '  let crumbs = snap(tongue)',
  '  burp(crumbs)',
  '}',
  'let night = dusk()',
  'let done = true',
];

const CHORUS = ['chorus at dusk:', 'the peepers', 'the bullfrogs', 'the leopard frogs', 'the tree frogs', 'the spadefoots', 'the old toad'];

const LOG = [
  'POND LOG',
  'mon: lily pads opened',
  'tue: TODO count the tadpoles',
  'wed: heron came, hid under a leaf',
  'thu: TODO mend the reed shelter',
  'fri: rain, perfect',
  'sat: TODO ask the newt about the drain',
  'sun: slept on the warm stone',
  '-- todo --',
];

const FROGS = [
  'the frog sits by the pond',
  'the heron wades in the pond',
  'a frog sings across the pond',
  'two frogs leap into the pond',
  'the newt swims under the pond',
  'the dragonfly skims the pond',
  'the frog king rules the pond',
  'a frog prince fell in the pond',
  'the moon floats on the pond',
  'the last frog leaves the pond',
];

export const GLOBS: Craft[] = [
  craft({
    id: 'glob-debug',
    file: 'hunt.js',
    prompt: 'Swallow every DEBUG line in one go: `:g/DEBUG/d` deletes each line that matches.',
    text: lines(...HUNT),
    target: lines(...HUNT.filter((l) => !l.includes('DEBUG'))),
    solution: ':g/DEBUG/d<CR>',
    byHand: 'jdd' + 'jdd' + '2jdd' + '2jdd' + '2jdd' + 'jdd',
    rivals: ['jddj.2j.2j.2j.j.', '/DEBUG<CR>ddn.n.n.n.n.'],
    skills: [':g', 'ex.global'],
  }),
  craft({
    id: 'glob-flies',
    file: 'catch.txt',
    prompt: 'Keep only the flies. `:v/pat/d` deletes every line that does not match.',
    text: lines(...CATCH),
    target: lines(...CATCH.filter((l) => l.startsWith('fly'))),
    solution: ':v/^fly/d<CR>',
    byHand: 'jdd' + 'jdddd' + 'jdd' + 'jdddd' + 'jdddd',
    rivals: ['jddj..j.j..j..'],
    skills: [':v', 'ex.global'],
  }),
  craft({
    id: 'glob-semicolons',
    file: 'pond.js',
    prompt: 'Every `let` line needs a `;` at its end. `:g/let/normal A;` types `A;` on each one.',
    text: lines(...POND),
    target: lines(...POND.map((l) => (l.includes('let') ? `${l};` : l))),
    solution: ':g/let/norm A;<CR>',
    byHand: 'A;<Esc>jA;<Esc>2jA;<Esc>3jA;<Esc>2jA;<Esc>jA;<Esc>3jA;<Esc>jA;<Esc>',
    rivals: ['A;<Esc>j.2j.3j.2j.j.3j.j.'],
    skills: [':g', ':norm', 'ex.global-cmd'],
  }),
  craft({
    id: 'glob-reverse',
    file: 'chorus.txt',
    prompt: 'The toad swallowed the running order backwards. `:2,7g/^/m1` moves each line in turn to the top of the list.',
    text: lines(CHORUS[0], ...CHORUS.slice(1).reverse()),
    target: lines(...CHORUS),
    solution: ':2,7g/^/m1<CR>',
    byHand: 'Gdd2GPGdd3GPGdd4GPGdd5GPGdd6GP',
    skills: [':g', 'ex.global-cmd', 'ex.range'],
  }),
  craft({
    id: 'glob-todo',
    file: 'pond.log',
    prompt: 'Copy every TODO line to the end of the log, under the todo heading: `:g/TODO/t$`.',
    text: lines(...LOG),
    target: lines(...LOG, ...LOG.filter((l) => l.includes('TODO'))),
    solution: ':g/TODO/t$<CR>',
    byHand: "2jyyGp''2jyyGp''2jyyGp",
    skills: [':g', ':t', 'ex.global-cmd'],
  }),
  craft({
    id: 'glob-frogs',
    file: 'frogs.txt',
    prompt: 'On the frog lines only, the pond is a marsh. `:g/frog/s/pond/marsh/` runs the `:s` on each line that matches.',
    text: lines(...FROGS),
    target: lines(...FROGS.map((l) => (l.includes('frog') ? l.replace('pond', 'marsh') : l))),
    solution: ':g/frog/s/pond/marsh/<CR>',
    byHand: '$ciwmarsh<Esc>2j$ciwmarsh<Esc>j$ciwmarsh<Esc>3j$ciwmarsh<Esc>j$ciwmarsh<Esc>2j$ciwmarsh<Esc>',
    rivals: ['$ciwmarsh<Esc>2j$.j$.3j$.j$.2j$.'],
    skills: [':g', ':s', 'ex.global-cmd'],
  }),
];
