/**
 * Act II boss files. Each warden wounds a whole file the way its family teaches: the Grand Tally with counts
 * (its tally rule holds in the fight), the Chorus with the dot, Deep Grep in a long file only search crosses
 * quickly, Queen Recursa with blocks a macro repairs, and the Archivist, Act II's final boss, in three phases
 * under the owl's heist rule (`p` needs a named register). Every warden's last phase is a race against its ghost.
 * All text is original; tests replay every solution and every wound's fix under the family's rules.
 */
import type { BossFile } from '../types';

const at = (row: number, col: number) => ({ row, col });
const lines = (...l: string[]) => l.join('\n');

/* ---------- Grand Tally: a tide table (counts) ---------- */

const TIDES = [
  'TIDE TABLE - THE SHOALS',
  '=======================',
  'mon: high 06:10, low 12:20',
  'tue: high 06:50, low 13:05',
  'wed: high 07:30, low 13:45',
  'note: crabs walk sideways at low tide',
  'note: never count claws in the fog',
  '--------',
  'sightings:',
  '  crab crab',
  '  clam',
  '  gull gull gull',
  'signed: Grand Tally',
];

const GRAND_TALLY: BossFile = {
  id: 'boss-grand-tally',
  file: 'tide-table.txt',
  skills: ['count'],
  phases: [
    {
      kind: 'edit',
      prompt: 'The Grand Tally scrambles the tide table. Close every wound, and count, do not repeat.',
      text: lines(
        'TIDE TABLE - THE SHOALS',
        '=======================',
        'mon: high 06:10, low 12:20',
        '~~~~~~~~~~~~',
        '~ ~ ~ ~ ~ ~',
        '~~ ~~ ~~ ~~',
        'tue: high 06:50, low 13:05',
        'wed: high 07:30,',
        'low',
        '13:45',
        'note: crabs walk walk walk walk sideways at low tide',
        'note: never count claws in the fog',
        '--------',
        'sightings:',
        '  crab crab',
        '  clam',
        '  gull gull gull',
        'signed: Grand Tally',
      ),
      target: lines(...TIDES),
      cursor: at(0, 0),
      wounds: [
        { name: 'three junk lines', at: '~~~~~~~~~~~~', fix: '3dd', heal: ['mon: high 06:10, low 12:20', 'tue: high 06:50, low 13:05'] },
        { name: 'a line broken in three', at: 'wed: high 07:30,', fix: '3J', heal: ['wed: high 07:30, low 13:45'] },
        { name: 'a stuck word', at: 'note: crabs walk walk walk walk sideways at low tide', fix: '4wd3w', heal: ['note: crabs walk sideways at low tide'] },
      ],
      solution: '3j3dd+3J+4wd3w',
    },
    {
      kind: 'edit',
      prompt: 'The Grand Tally races you with its ghost. Count your way through.',
      ghost: true,
      text: lines(
        'TIDE TABLE - THE SHOALS',
        '=======================',
        'mon: high 06:10, low 12:20',
        'tue: high 06:50, low 13:05',
        'wed: high 07:30, low 13:45',
        'note: crabs walk sideways at low tide',
        'note: never count claws in the fog',
        '----------------------------',
        'sightings:',
        'crab crab',
        'clam',
        'gull gull gull',
        'signed: GRAND TALLY',
      ),
      target: lines(...TIDES),
      cursor: at(0, 0),
      wounds: [
        { name: 'a rope too long', at: '----------------------------', fix: '20x', heal: ['--------'] },
        { name: 'sightings out of line', at: 'crab crab', fix: '3>>', heal: ['  crab crab', '  clam', '  gull gull gull'] },
        { name: 'a shouting signature', at: 'signed: GRAND TALLY', fix: '2wl4~wl.', heal: ['signed: Grand Tally'] },
      ],
      // the second `4~` is a repeat: the dot, as the coach would say
      solution: '7j20x2j3>>3j02wl4~wl.',
      best: '7j8lD2j3>>3jfR4~fA.',
    },
  ],
};

/* ---------- The Chorus: a night song (the dot) ---------- */

const CHORUS = [
  'THE NIGHT CHORUS',
  '================',
  'the pond is dark,',
  'the reeds are still,',
  'the moon is low,',
  'and we begin',
  '',
  'a frog sings!',
  'a cricket answers!',
  'the whole bank hums!',
  '',
  'cricket chorus',
  'sung by: the chorus',
];

const THE_CHORUS: BossFile = {
  id: 'boss-the-chorus',
  file: 'night-chorus.txt',
  skills: ['.'],
  phases: [
    {
      kind: 'edit',
      prompt: 'The Chorus sings over the night song. Close every wound: fix once, then repeat with the dot.',
      text: lines(
        'THE NIGHT CHORUS',
        '================',
        'the pond is dark',
        'the reeds are still',
        'the moon is low',
        'and we begin',
        '',
        'la la a frog sings!',
        'la la a cricket answers!',
        'la la the whole bank hums!',
        '',
        'cricket cricket cricket cricket chorus',
        'sung by: the chorus',
      ),
      target: lines(...CHORUS),
      cursor: at(0, 0),
      wounds: [
        { name: 'missing commas', at: 'the pond is dark', fix: 'A,<Esc>j.j.', heal: ['the pond is dark,', 'the reeds are still,', 'the moon is low,'] },
        { name: 'humming la las', at: 'la la a frog sings!', fix: 'd2wj.j.', heal: ['a frog sings!', 'a cricket answers!', 'the whole bank hums!'] },
        { name: 'a stuck chirp', at: 'cricket cricket cricket cricket chorus', fix: 'wd3w', heal: ['cricket chorus'] },
      ],
      solution: '2jA,<Esc>j.j.3+d2wj.j.2jwd3w',
      best: '2jA,<Esc>j.j.3+d2wj.j.2jd3w',
    },
    {
      kind: 'edit',
      prompt: 'The Chorus sends its ghost to sing you down. Close the last wounds first!',
      ghost: true,
      text: lines(
        'the night chorus',
        '================',
        'the pond is dark,',
        'the reeds are still,',
        'the moon is low,',
        'and we begin',
        '',
        'a frog sings',
        'a cricket answers',
        'the whole bank hums',
        '',
        'cricket chorus',
        'sung by: the chorus the chorus the chorus',
      ),
      target: lines(...CHORUS),
      cursor: at(0, 0),
      wounds: [
        { name: 'a whispered title', at: 'the night chorus', fix: 'gUU', heal: ['THE NIGHT CHORUS'] },
        { name: 'missing cheers', at: 'a frog sings', fix: 'A!<Esc>j.j.', heal: ['a frog sings!', 'a cricket answers!', 'the whole bank hums!'] },
        { name: 'an echoing signature', at: 'sung by: the chorus the chorus the chorus', fix: '5whD', heal: ['sung by: the chorus'] },
      ],
      solution: 'gUU7jA!<Esc>j.j.3j05whD',
      best: 'gUU7jA!<Esc>j.j.3jD',
    },
  ],
};

/* ---------- Deep Grep: a long salvage ledger (search) ---------- */

const DEEP = [
  'THE DEEP LEDGER',
  '===============',
  'entry 01: a rowboat, sunk in the shallows',
  'entry 02: a bell, cracked, green with age',
  'entry 03: a kettle, still sealed',
  'entry 04: a chest of nails, rusted shut',
  'entry 05: a lantern, glass unbroken',
  'entry 06: a boot, left foot only',
  'entry 07: a spyglass, missing its lens',
  'entry 08: a map of the canal, unreadable',
  'entry 09: a coin purse, empty',
  'entry 10: an anchor, far too small',
  'entry 11: a teapot, full of sand',
  'entry 12: a fiddle, all strings gone',
  'entry 13: a crate of plates, all whole',
  'entry 14: a ladder, three rungs left',
  'entry 15: a weathervane shaped like a fish',
  'entry 16: a pair of spectacles',
  'entry 17: a lock with no key',
  'entry 18: a key with no lock',
  'entry 19: a bucket with a hole',
  'entry 20: a hat, still dry somehow',
  'entry 21: a bottle with a note inside',
  'entry 22: a mirror that shows the sky',
  'entry 23: a clock that runs backwards',
  'entry 24: a cradle carved from driftwood',
  'entry 25: a compass pointing down',
  '---',
  'kept by: the Deep Grep',
  'seen by: nobody, until now',
];

const deep = (rows: Record<number, string>) => lines(...DEEP.map((l, i) => rows[i] ?? l));

const DEEP_GREP: BossFile = {
  id: 'boss-deep-grep',
  file: 'deep-ledger.txt',
  skills: ['/', 'n'],
  phases: [
    {
      kind: 'edit',
      prompt: 'Deep Grep twists words far down its ledger. Search them out: "emtpy", "EEL" and a doubled "down".',
      text: deep({ 10: 'entry 09: a coin purse, emtpy', 19: 'entry 18: a key with no EEL', 26: 'entry 25: a compass pointing down down' }),
      target: lines(...DEEP),
      cursor: at(0, 0),
      wounds: [
        { name: 'two swapped letters', at: 'entry 09: a coin purse, emtpy', fix: '$2hxp', heal: ['entry 09: a coin purse, empty'] },
        { name: 'an eel in the lock', at: 'entry 18: a key with no EEL', fix: '$ciwlock<Esc>', heal: ['entry 18: a key with no lock'] },
        { name: 'a doubled word', at: 'entry 25: a compass pointing down down', fix: '$daw', heal: ['entry 25: a compass pointing down'] },
      ],
      solution: '/emtpy<CR>2lxp/EEL<CR>ciwlock<Esc>/down<CR>wdaw',
      best: '/emtpy<CR>2lxp/EEL<CR>ciwlock<Esc>/down<CR>daw',
    },
    {
      kind: 'edit',
      prompt: 'Its ghost dives after you. Find "smashed", "outside" and "ever" before it does.',
      ghost: true,
      text: deep({ 14: 'entry 13: a crate of plates, all smashed', 22: 'entry 21: a bottle with a note outside', 29: 'seen by: nobody, ever' }),
      target: lines(...DEEP),
      cursor: at(0, 0),
      wounds: [
        { name: 'a smashed crate', at: 'entry 13: a crate of plates, all smashed', fix: '$ciwwhole<Esc>', heal: ['entry 13: a crate of plates, all whole'] },
        { name: 'a note turned out', at: 'entry 21: a bottle with a note outside', fix: '$b3sin<Esc>', heal: ['entry 21: a bottle with a note inside'] },
        { name: 'a hopeless ending', at: 'seen by: nobody, ever', fix: '$ciwuntil now<Esc>', heal: ['seen by: nobody, until now'] },
      ],
      solution: '/smashed<CR>ciwwhole<Esc>/outside<CR>3sin<Esc>/ever<CR>ciwuntil now<Esc>',
      best: '/smashed<CR>cwwhole<Esc>/out<CR>3sin<Esc>/ever<CR>Cuntil now<Esc>',
    },
  ],
};

/* ---------- Queen Recursa: a hive ledger (macros) ---------- */

const HIVE = [
  'HIVE LEDGER',
  '===========',
  'cell 1: honey, full',
  'cell 2: honey, full',
  'cell 3: pollen, half',
  'cell 4: pollen, half',
  'cell 5: wax, sealed',
  'cell 6: wax, sealed',
  'cell 7: brood, warm',
  'cell 8: brood, warm',
  '---',
  'queen: Recursa',
  'status: buzzing',
];

const QUEEN_RECURSA: BossFile = {
  id: 'boss-queen-recursa',
  file: 'hive-ledger.txt',
  skills: ['q', '@'],
  phases: [
    {
      kind: 'edit',
      prompt: 'Queen Recursa scrambles every cell the same way. One macro mends them all.',
      text: lines(
        'HIVE LEDGER',
        '===========',
        '1: honey full',
        '2: honey full',
        '3: pollen half',
        '4: pollen half',
        '5: wax sealed',
        '6: wax sealed',
        '7: brood warm',
        '8: brood warm',
        '---',
        'queen: recursa',
        'status: sleeping',
      ),
      target: lines(...HIVE),
      cursor: at(0, 0),
      wounds: [
        {
          name: 'eight scrambled cells',
          at: '1: honey full',
          fix: 'qqIcell <Esc>2f i,<Esc>jq7@q',
          heal: ['cell 1: honey, full', 'cell 2: honey, full', 'cell 3: pollen, half', 'cell 4: pollen, half', 'cell 5: wax, sealed', 'cell 6: wax, sealed', 'cell 7: brood, warm', 'cell 8: brood, warm'],
        },
        { name: 'a lowercase queen', at: 'queen: recursa', fix: 'W~', heal: ['queen: Recursa'] },
        { name: 'a sleeping hive', at: 'status: sleeping', fix: 'Wcwbuzzing<Esc>', heal: ['status: buzzing'] },
      ],
      solution: '2jqqIcell <Esc>2f i,<Esc>jq7@qj0W~j0Wcwbuzzing<Esc>',
      best: '2jqqIcell <Esc>2f i,<Esc>jq7@qj0W~jcwbuzzing<Esc>',
    },
    {
      kind: 'edit',
      prompt: 'The Queen sends her ghost to race you. Record, replay, and beat it.',
      ghost: true,
      text: lines(
        'HIVE  LEDGER',
        '===========',
        'cell 1 honey, full ~',
        'cell 2 honey, full ~',
        'cell 3 pollen, half ~',
        'cell 4 pollen, half ~',
        'cell 5 wax, sealed ~',
        'cell 6 wax, sealed ~',
        'cell 7 brood, warm ~',
        'cell 8 brood, warm ~',
        '---',
        'queen: Recursa Recursa Recursa',
        'status: buzzing',
      ),
      target: lines(...HIVE),
      cursor: at(0, 0),
      wounds: [
        { name: 'a doubled space', at: 'HIVE  LEDGER', fix: 'f x', heal: ['HIVE LEDGER'] },
        {
          name: 'eight smudged cells',
          at: 'cell 1 honey, full ~',
          fix: 'qq$hD0Wa:<Esc>jq7@q',
          heal: ['cell 1: honey, full', 'cell 2: honey, full', 'cell 3: pollen, half', 'cell 4: pollen, half', 'cell 5: wax, sealed', 'cell 6: wax, sealed', 'cell 7: brood, warm', 'cell 8: brood, warm'],
        },
        { name: 'an echoing name', at: 'queen: Recursa Recursa Recursa', fix: '2WhD', heal: ['queen: Recursa'] },
      ],
      solution: 'f x2jqq$hD0Wa:<Esc>jq7@qj02WhD',
      best: 'f x2jqq$hD0Wa:<Esc>jq7@qjWelD',
    },
  ],
};

/* ---------- The Archivist: the archive of all keys, in three phases (registers, then everything) ---------- */

const ARCHIVE = [
  'THE ARCHIVE OF ALL KEYS',
  '=======================',
  'shelf 1: the motions',
  'shelf 2: the operators',
  'shelf 3: the text objects',
  'shelf 4: the counts',
  'shelf 5: the dot',
  'shelf 6: the searches',
  'shelf 7: the macros',
  'shelf 8: the registers',
  '=======================',
  'rule: nothing is ever lost',
  'rule: every yank is kept',
  'keeper: The Archivist',
];

const INDEX = [
  ...ARCHIVE.slice(0, 11),
  'index:',
  '  h j k l - shelf 1',
  '  w b e - shelf 1',
  '  d c y - shelf 2',
  '  iw i( i" - shelf 3',
  '  3w 5j 2dd - shelf 4',
  '  . - shelf 5',
  '  / ? n N * # - shelf 6',
  '  q @ @@ - shelf 7',
  '  "a "A "0 - shelf 8',
  '=======================',
  ...ARCHIVE.slice(11),
];

const index = (rows: Record<number, string>) => lines(...INDEX.map((l, i) => rows[i] ?? l));

const THE_ARCHIVIST: BossFile = {
  id: 'boss-the-archivist',
  file: 'archive.txt',
  skills: ['"a', '"0', '/', '.', 'q', 'count'],
  phases: [
    {
      kind: 'edit',
      prompt: 'The Archivist has filed things away. It snatches the unnamed register: every put must name another, like `"a` or `"0`.',
      text: lines(
        '=======================',
        'shelf 1: the motions',
        'shelf 2: the operators',
        'shelf 3: the text objects',
        'shelf 4: the counts',
        'shelf 5: the dot',
        'shelf 6: the searches',
        'shelf 8: the registers',
        'shelf 7: the macros',
        '=~=~=~=~=~=~=~=~=~=~=~=',
        'rule: nothing is ever lost',
        'rule: every yank is kept',
        'keeper: The Archivist',
        'THE ARCHIVE OF ALL KEYS',
      ),
      target: lines(...ARCHIVE),
      cursor: at(0, 0),
      wounds: [
        { name: 'a smudged rule', at: '=~=~=~=~=~=~=~=~=~=~=~=', fix: 'ggyy9jdd"0P', heal: ['=======================', 'rule: nothing is ever lost'] },
        { name: 'two swapped shelves', at: 'shelf 8: the registers', fix: '"add"ap', heal: ['shelf 7: the macros', 'shelf 8: the registers'] },
        { name: 'a stolen title', at: 'THE ARCHIVE OF ALL KEYS', fix: '"tddgg"tP', heal: ['THE ARCHIVE OF ALL KEYS', '=======================', 'shelf 1: the motions'] },
      ],
      solution: 'yy9jdd"0P2k"add"apG"tddgg"tP',
      best: 'yy9jV"0p2k"add"apG"tddgg"tP',
    },
    {
      kind: 'edit',
      prompt: 'It stamps ARCHIVED across its index, three times over. Unstamp every one.',
      text: index({ 4: 'shelf 3: the text objects ARCHIVED', 15: '  iw i( i" - shelf 3 ARCHIVED', 23: 'rule: every yank is kept ARCHIVED' }),
      target: lines(...INDEX),
      cursor: at(0, 0),
      wounds: [
        { name: 'a stamped shelf', at: 'shelf 3: the text objects ARCHIVED', fix: '$bhD', heal: ['shelf 3: the text objects'] },
        { name: 'a stamped entry', at: '  iw i( i" - shelf 3 ARCHIVED', fix: '$bhD', heal: ['  iw i( i" - shelf 3'] },
        { name: 'a stamped rule', at: 'rule: every yank is kept ARCHIVED', fix: '$bhD', heal: ['rule: every yank is kept'] },
      ],
      solution: '/ ARCHIVED<CR>Dn.n.',
    },
    {
      kind: 'edit',
      prompt: 'The Archivist races you with its ghost through everything you have learned.',
      ghost: true,
      text: lines(
        'the archive of all keys',
        '=======================',
        '1 the motions',
        '2 the operators',
        '3 the text objects',
        '4 the counts',
        '5 the dot',
        '6 the searches',
        '7 the macros',
        '8 the registers',
        '=======================',
        'rule: nothing nothing nothing is ever lost',
        'rule: every yank is kept',
        'keeper: The Archivist',
      ),
      target: lines(...ARCHIVE),
      cursor: at(0, 0),
      wounds: [
        { name: 'a whispered title', at: 'the archive of all keys', fix: 'gUU', heal: ['THE ARCHIVE OF ALL KEYS'] },
        {
          name: 'eight unlabelled shelves',
          at: '1 the motions',
          fix: 'qqIshelf <Esc>ea:<Esc>jq7@q',
          heal: ARCHIVE.slice(2, 10),
        },
        { name: 'a stuttering rule', at: 'rule: nothing nothing nothing is ever lost', fix: '3wd2w', heal: ['rule: nothing is ever lost'] },
      ],
      solution: 'gUU2jqqIshelf <Esc>ea:<Esc>jq7@qj03wd2w',
      best: 'gUU2jqqIshelf <Esc>ea:<Esc>jq7@qjwd2w',
    },
  ],
};

export const ACT2_BOSS_FILES = {
  crab: GRAND_TALLY,
  cricket: THE_CHORUS,
  eel: DEEP_GREP,
  wasp: QUEEN_RECURSA,
  owl: THE_ARCHIVIST,
} as const;
