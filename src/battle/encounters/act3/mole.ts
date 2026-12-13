/**
 * Range Mole burrows: lines that belong far away. A line address does the walking: `:2m.` brings line 2 under the
 * cursor, `:3t.` copies it there, `:2,3t.` copies a range, and the cursor never has to make the trip. Walking
 * there and back with counted `j` and `k` blows the key budget. The files run past 15 lines, so the trips are
 * long; the solutions step between places with `+` (the mole's seal jams `j` and `k`). All text is original.
 */
import type { Craft } from '../types';
import { at, craft, lines } from './craft';

const PANTRY = [
  'MOLE PANTRY - WINTER',
  '====================',
  'shelf: roots',
  '  carrot ends',
  '  beet tails',
  '  turnip skins',
  'shelf: grubs',
  '  june beetle grub',
  '  click beetle grub',
  '  cockchafer grub',
  'shelf: slugs',
  '  leopard slug',
  '  field slug',
  'shelf: worms',
  '  red wiggler',
  '  night crawler',
  '  brandling',
  '====================',
];

const STEW = [
  'WORM STEW - serves one mole',
  '===========================',
  'pour: rainwater, two cups',
  'stir: a pinch of grit',
  'wait: under a warm stone',
  '===========================',
  'dig up six fat worms',
  'rinse off the loam',
  'chop them small',
  'find a deep bowl',
  'line it with moss',
  'tip the worms in',
  'crumble in some leaf mould',
  'add three beetle wings',
  'cover the bowl with bark',
  'eat it before the badger does',
];

const DAYS = [
  'day 1: dug north ten paces',
  'day 2: hit a root, went round it',
  'day 3: found a dry chamber',
  'day 4: rain, the tunnel flooded',
  'day 5: bailed out the water',
  'day 6: lined the chamber with grass',
  'day 7: dug east toward the hedge',
  'day 8: met a worm, let it pass',
  'day 9: the hedge roots are thick',
  'day 10: chewed through two of them',
  'day 11: a fox sniffed at the hill',
  'day 12: stayed very still',
  'day 13: dug a back door',
  'day 14: moved the larder down',
  'day 15: slept for most of it',
  'day 16: the first frost came',
];

const CHORUS = ['  dig, dig, under the hill,', '  the dark is warm and the worms lie still.'];
const VERSES = [
  ['the badger walks on top at night,', 'his claws are long, his stripes are white,', 'he sniffs the grass and grumbles low,', 'but never finds the way below.'],
  ['the farmer stamps his heavy boot,', 'he swears at every bitten root,', 'he plants a trap beside the gate,', 'and we go round it, and we wait.'],
  ['the frost comes down and bites the field,', 'the pond is hard, the mud is sealed,', 'but forty inches under ground', 'the larder keeps us warm and round.'],
];
const SONG = (withChorus: boolean) => [
  'THE DIGGING SONG',
  ...CHORUS,
  '================',
  ...VERSES.flatMap((v) => [...v, ...(withChorus ? CHORUS : []), '']).slice(0, -1),
];

const ROSTER = [
  'BURROW ROSTER',
  '=============',
  'day shift:',
  '  Clover',
  '  Bramble',
  '  Teasel',
  '  Wort',
  'dusk shift:',
  '  Sorrel',
  '  Nettle',
  '  Dock',
  '  Yarrow',
  '  Burnet',
  '  Tansy',
  '  Vetch',
  '  Madder',
  'night shift:',
  '  Fennel',
  '  Soot',
  '  Barley',
  '=============',
  'lookout: Hob',
];

export const BURROWS: Craft[] = [
  craft({
    id: 'burrow-pantry',
    file: 'pantry.txt',
    prompt: 'Three jars were shelved under the title. Each goes under the last jar of its shelf: `:2m.` brings line 2 here.',
    text: lines(PANTRY[0], '  rose chafer grub', '  garden slug', '  tiger worm', ...PANTRY.slice(1)),
    target: lines(...PANTRY.slice(0, 10), '  rose chafer grub', ...PANTRY.slice(10, 13), '  garden slug', ...PANTRY.slice(13, 17), '  tiger worm', PANTRY[17]),
    cursor: at(12, 2),
    solution: ':2m.<CR>3+:2m.<CR>4+:2m.<CR>',
    // every address is on screen at the start, or counted from the end: line 20 is not
    best: ':2m13|2m16|2m$-1<CR>',
    byHand: '11kdd10jp3j14kdd13jp4j18kdd17jp',
    rivals: ["2Gdd''p3j2Gdd''p4j2Gdd''p"],
    skills: [':m', 'ex.move-copy', 'ex.address'],
  }),
  craft({
    id: 'burrow-stew',
    file: 'stew.txt',
    prompt: 'Copy the three lines at the top under their steps: `:3t.` copies line 3 under the cursor.',
    text: lines(...STEW),
    target: lines(...STEW.slice(0, 12), STEW[2], STEW[12], STEW[13], STEW[3], STEW[14], STEW[4], STEW[15]),
    cursor: at(11, 0),
    solution: ':3t.<CR>2+:4t.<CR>+:5t.<CR>',
    byHand: '9kyy9jp2j11kyy11jpj12kyy12jp',
    rivals: ["3Gyy''p2j4Gyy''pj5Gyy''p"],
    skills: [':t', 'ex.move-copy', 'ex.address'],
  }),
  craft({
    id: 'burrow-log',
    file: 'tunnel.log',
    prompt: 'Two days of the log ended up in the spoil heap at the bottom. Bring each back after the day before it.',
    text: lines('TUNNEL LOG', ...DAYS.slice(0, 4), ...DAYS.slice(5, 8), ...DAYS.slice(9), '===========', 'found in the spoil heap:', DAYS[4], DAYS[8]),
    target: lines('TUNNEL LOG', ...DAYS, '===========', 'found in the spoil heap:'),
    cursor: at(4, 0),
    solution: ':18m.<CR>3+:19m.<CR>',
    byHand: '13jdd13kp3j10jdd9kp',
    rivals: ["18Gdd''p3j19Gdd''p"],
    skills: [':m', 'ex.move-copy', 'ex.address'],
  }),
  craft({
    id: 'burrow-song',
    file: 'song.txt',
    prompt: 'Sing the chorus after every verse: copy lines 2 and 3 under each one with `:2,3t.`.',
    text: lines(...SONG(false)),
    target: lines(...SONG(true)),
    cursor: at(7, 0),
    solution: ':2,3t.<CR>5+:2,3t.<CR>5+:2,3t.<CR>',
    byHand: '6k2yy6jp6j13k2yy13jp6j20k2yy20jp',
    rivals: ["2G2yy''p6j2G2yy''p6j2G2yy''p"],
    skills: [':t', 'ex.range', 'ex.move-copy'],
  }),
  craft({
    id: 'burrow-roster',
    file: 'roster.txt',
    prompt: 'The lookout belongs at the top, under the rule, and the dusk shift has swapped places with the night shift.',
    text: lines(...ROSTER),
    target: lines(ROSTER[0], ROSTER[1], ROSTER[21], ...ROSTER.slice(2, 7), ...ROSTER.slice(16, 20), ...ROSTER.slice(7, 16), ROSTER[20]),
    cursor: at(1, 0),
    solution: ':22m.<CR>:18,21m8<CR>',
    byHand: '20jdd19kp15j4dd10kp',
    skills: [':m', 'ex.range', 'ex.move-copy'],
  }),
];
